import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ACCIONES, type AccionCodigo, type AccionDefinicion } from '@core/constants/acciones.generated';
import { API } from '@core/constants/api.constants';
import { AUTH_MESSAGES, SIGN_IN_UI } from '@core/constants/ui.constants';
import { type AppModule, type AppNavigationItem } from '@core/constants/navigation.constants';
import type { Alcance } from '@core/models/alcance.model';
import type { FactorMfa } from '@core/models/cuenta.model';
import type { ApiResponse } from '@core/models';
import { readApiError } from '@core/utils/api-error';

const DEFAULT_RETRY_SECONDS = 60;
// Password verification is saturated: nothing to do with the caller's attempts.
const BUSY_CODE = 'ACC-011';
const WRONG_CODE = 'ACC-053';
const CHALLENGE_GONE = 'ACC-054';
const MFA_PENDING = 'MFA_PENDIENTE';
export const RESTRICTED_PATH = '/verificacion-obligatoria';
export const ACCOUNT_PATH = '/cuenta';
// Several responses carry the new version at once; one reading of the session serves them all.
const PERMISSIONS_GROUPING_MS = 1000;

/** A module, or an action of the catalog (`servicio.recurso.accion`). */
export type Permiso = AppModule | AccionCodigo;

interface SessionInfo {
  usuarioId: string;
  empresaId: number;
  administrador: boolean;
  expiraEn: string;
  modulos: string[];
  /** Absent in an Accesos without permissions by action. */
  acciones?: string[];
  permisosVersion?: number;
  codigoEmpresa: string | null;
  nombreEmpresa: string | null;
  sucursalId?: number;
  alcance?: Alcance;
  restriccion?: string;
  mfa?: MfaRequirement;
}

/** Present while the company requires two-step verification and the account lacks it. */
export interface MfaRequirement {
  exigido: boolean;
  graciaHasta: string | null;
}

type LoginData = { token?: string; mfaRequerido?: boolean; desafio?: string };

interface MfaChallenge {
  token: string;
  username: string;
}

export interface CompanyMembership {
  id: number;
  codigo?: string;
  nombre?: string;
}

interface ActiveSession {
  token: string;
  username: string;
  userId: number;
  companyId: number;
  companyName: string;
  companyCode?: string;
  admin: boolean;
  modules: readonly string[];
  actions: readonly string[];
  permissionsVersion: number;
  expiresAt: number;
  branchId: number | null;
  scope: Alcance | null;
  restricted: boolean;
  mfa: MfaRequirement | null;
}

type LoginError = { status?: number; headers?: HttpHeaders };

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly current = signal<ActiveSession | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private refreshing?: Promise<boolean>;
  private refreshTimer?: ReturnType<typeof setTimeout>;
  private announcedVersion = 0;
  private readonly permissionsChanges = signal(0);
  private readonly challenge = signal<MfaChallenge | null>(null);
  /** The password was accepted and the second factor is still missing. */
  readonly mfaPending = computed(() => this.challenge() !== null);
  /** Only two-step verification and signing out are allowed. */
  readonly restricted = computed(() => this.current()?.restricted ?? false);
  readonly mfaRequirement = computed(() => this.current()?.mfa ?? null);
  readonly username = computed(() => this.current()?.username ?? '');
  readonly userId = computed(() => this.current()?.userId ?? null);
  readonly initials = computed(() => this.username().slice(0, 2).toUpperCase());
  readonly companyId = computed(() => this.current()?.companyId);
  /** Changes on every login and logout; long-lived connections restart with it. */
  readonly sessionKey = computed(() => this.current()?.token ?? null);
  readonly companyName = computed(() => this.current()?.companyName ?? '');
  readonly isAdmin = computed(() => this.current()?.admin ?? false);
  readonly modules = computed(() => this.current()?.modules ?? []);
  readonly actions = computed<ReadonlySet<string>>(() => new Set(this.current()?.actions));
  /** A session without any permission in the company only reaches `ACCOUNT_PATH`. */
  readonly accountOnly = computed(() => {
    const session = this.current();
    return !!session && !session.restricted && !session.admin && !session.modules.length && !session.actions.length;
  });
  /** Grows each time the permissions of the open session change. */
  readonly permissionsRevision = this.permissionsChanges.asReadonly();
  /** null means every branch the member reaches. */
  readonly branchId = computed(() => this.current()?.branchId ?? null);
  readonly scope = computed(() => this.current()?.scope ?? null);
  /** Changes with the company or the active branch; caches of what the server lists start over with it. */
  readonly contextKey = computed(() => `${this.companyId() ?? ''}:${this.branchId() ?? ''}`);
  readonly notice = signal('');
  readonly deniedNotice = signal('');
  readonly closing = signal(false);
  readonly retryAt = signal(0);

  active(): ActiveSession | null {
    const session = this.current();
    return session && session.expiresAt > Date.now() ? session : null;
  }

  /** false with `mfaPending` means the second factor comes next. */
  async login(username: string, password: string, companyId?: number): Promise<boolean> {
    this.notice.set('');
    this.deniedNotice.set('');
    this.challenge.set(null);
    let token: string | undefined;
    try {
      const data = await this.requestToken(`${API.ACCESS}/login`, {
        usuario: username.trim(), clave: password, ...(companyId === undefined ? {} : { empresaId: companyId }),
      });
      if (data.mfaRequerido && data.desafio) {
        this.challenge.set({ token: data.desafio, username: username.trim() });
        return false;
      }
      token = validToken(data);
      return await this.open(token, username.trim());
    } catch (error) {
      if (token) await this.revoke(token);
      this.notice.set(this.loginFailure(error as LoginError, !token));
      return false;
    }
  }

  async completeMfa(factor: FactorMfa): Promise<boolean> {
    const challenge = this.challenge();
    if (!challenge) return false;
    this.notice.set('');
    let token: string | undefined;
    try {
      token = validToken(await this.requestToken(`${API.ACCESS}/login/mfa`, { desafio: challenge.token, ...factor }));
      // The person may have gone back while the code was being checked.
      if (this.challenge() !== challenge) {
        await this.revoke(token);
        return false;
      }
      this.challenge.set(null);
      return await this.open(token, challenge.username);
    } catch (error) {
      if (token) await this.revoke(token);
      this.notice.set(this.mfaFailure(error as LoginError));
      return false;
    }
  }

  cancelMfa(): void {
    this.challenge.set(null);
    this.notice.set('');
  }

  private async requestToken(url: string, body: unknown): Promise<LoginData> {
    const result = await firstValueFrom(this.http.post<ApiResponse<LoginData>>(
      url, body, { timeout: 15000, redirect: 'error' },
    ));
    if (!result.exito || !result.datos) throw new Error();
    return result.datos;
  }

  private async open(token: string, username: string): Promise<boolean> {
    const previous = this.current()?.token;
    const response = await firstValueFrom(this.http.get<ApiResponse<SessionInfo>>(
      `${API.ACCESS}/sesion`, this.options(token),
    ));
    const info = response.datos;
    const expiresAt = Date.parse(info?.expiraEn);
    if (!response.exito || !info?.usuarioId || !Number.isSafeInteger(info.empresaId) || info.empresaId <= 0
      || !Number.isFinite(expiresAt) || expiresAt <= Date.now() || !Array.isArray(info.modulos)) {
      throw new Error();
    }
    const restricted = info.restriccion === MFA_PENDING;
    this.clear();
    this.current.set({
      username, token, userId: Number(info.usuarioId), companyId: info.empresaId, expiresAt,
      companyName: info.nombreEmpresa ?? '', companyCode: info.codigoEmpresa ?? undefined,
      admin: info.administrador === true, modules: [...info.modulos],
      actions: [...info.acciones ?? []], permissionsVersion: info.permisosVersion ?? 0,
      branchId: info.sucursalId ?? null, scope: info.alcance ?? null,
      restricted, mfa: info.mfa ?? null,
    });
    this.timer = setTimeout(() => this.expire(token), expiresAt - Date.now());
    if (previous && previous !== token) void this.revoke(previous);
    return true;
  }

  private mfaFailure(error: LoginError | undefined): string {
    const code = readApiError(error).codigo;
    if (code === WRONG_CODE) return SIGN_IN_UI.MFA_WRONG;
    if (code === CHALLENGE_GONE) {
      this.challenge.set(null);
      return SIGN_IN_UI.MFA_EXPIRED;
    }
    if (error?.status === 503) return SIGN_IN_UI.MFA_UNAVAILABLE;
    return this.loginFailure(error, false);
  }

  /** An API answered that the session only admits two-step verification. */
  restrict(token: string): void {
    const session = this.current();
    if (!session || session.token !== token || session.restricted) return;
    this.current.set({ ...session, restricted: true, admin: false, modules: [], actions: [] });
    void this.router.navigateByUrl(RESTRICTED_PATH, { replaceUrl: true });
  }

  private loginFailure(error: LoginError | undefined, credentialsStep: boolean): string {
    if (error?.status === 429) {
      if (readApiError(error).codigo === BUSY_CODE) return AUTH_MESSAGES.BUSY;
      const header = Number(error.headers?.get('Retry-After'));
      const seconds = header > 0 ? header : DEFAULT_RETRY_SECONDS;
      this.retryAt.set(Date.now() + seconds * 1000);
      return AUTH_MESSAGES.RATE_LIMITED(Math.ceil(seconds / 60));
    }
    if (error?.status === 503) return AUTH_MESSAGES.SERVICE_DOWN;
    return credentialsStep && error?.status === 401 ? AUTH_MESSAGES.INVALID : AUTH_MESSAGES.UNAVAILABLE;
  }

  async selectBranch(branchId: number | null): Promise<void> {
    const token = this.current()?.token;
    const response = await firstValueFrom(this.http.put<ApiResponse<SessionInfo>>(
      `${API.ACCESS}/sesion/sucursal`, { sucursalId: branchId },
    ));
    this.adoptContext(token, response.datos);
  }

  /** Reads the session again; several callers share the request. */
  refresh(): Promise<boolean> {
    const token = this.current()?.token;
    if (!token) return Promise.resolve(false);
    this.refreshing ??= firstValueFrom(this.http.get<ApiResponse<SessionInfo>>(`${API.ACCESS}/sesion`))
      .then(response => {
        this.adoptContext(token, response.datos);
        return true;
      }, () => false)
      .finally(() => this.refreshing = undefined);
    return this.refreshing;
  }

  /** Reads again when an API reports a newer version of the permissions. */
  notePermissionsVersion(token: string, header: string | null): void {
    const session = this.current();
    const version = Number(header);
    if (!session || session.token !== token || !Number.isSafeInteger(version)
      || version <= Math.max(session.permissionsVersion, this.announcedVersion)) return;
    this.announcedVersion = version;
    this.refreshTimer ??= setTimeout(() => {
      this.refreshTimer = undefined;
      // A reading already under way may predate the change.
      void Promise.resolve(this.refreshing).then(() => this.refresh()).then(read => {
        if (!read) this.announcedVersion = 0;
      });
    }, PERMISSIONS_GROUPING_MS);
  }

  private adoptContext(token: string | undefined, info: SessionInfo): void {
    const session = this.current();
    if (!session || session.token !== token) return;
    const next: ActiveSession = {
      ...session,
      admin: info.administrador ?? session.admin,
      modules: info.modulos ?? session.modules,
      actions: info.acciones ?? session.actions,
      permissionsVersion: info.permisosVersion ?? session.permissionsVersion,
      branchId: info.sucursalId ?? null,
      scope: info.alcance ?? null,
      restricted: info.restriccion === MFA_PENDING,
      mfa: info.mfa ?? null,
    };
    this.current.set(next);
    if (permissionKey(next) !== permissionKey(session)) this.permissionsChanges.update(n => n + 1);
  }

  // Older Accesos ignores `detalle` and answers bare ids.
  companies(): Promise<CompanyMembership[]> {
    return firstValueFrom(this.http.get<ApiResponse<(number | CompanyMembership)[]>>(
      `${API.ACCESS}/empresas`, { params: { detalle: true } },
    )).then(response => (response.datos ?? []).map(item => typeof item === 'number' ? { id: item } : item));
  }

  // Whether a label link names a company other than the active one.
  isForeignCompany(code: string | null): boolean {
    const own = this.current()?.companyCode;
    return !!code && !!own && code.toLowerCase() !== own.toLowerCase();
  }

  // The API closes every session of the account, so the user signs in again.
  async changePassword(current: string, next: string): Promise<void> {
    await firstValueFrom(this.http.put<void>(`${API.ACCESS}/clave`, { actual: current, nueva: next }));
    this.clear();
    this.notice.set(AUTH_MESSAGES.PASSWORD_CHANGED);
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  /** An action is granted by the session or by the module rule it replaces, as the APIs do in `MIXTO` mode. */
  can(permission: Permiso): boolean {
    if (permission.includes('.')) {
      return this.actions().has(permission) || this.grantedByModule(permission as AccionCodigo);
    }
    if (permission === 'administracion') return this.isAdmin() || this.hasActionOf('accesos');
    return this.modules().includes(permission) || this.hasActionOf(permission);
  }

  canAny(...permissions: readonly Permiso[]): boolean {
    return permissions.some(permission => this.can(permission));
  }

  canOpen(item: Pick<AppNavigationItem, 'module' | 'adminOnly' | 'requires'>): boolean {
    if (item.requires) return this.canAny(...[item.requires].flat());
    return this.can(item.module) && (!item.adminOnly || this.isAdmin());
  }

  private grantedByModule(action: AccionCodigo): boolean {
    const rule: AccionDefinicion | undefined = ACCIONES[action];
    if (!rule || (rule.administrador && !this.isAdmin())) return false;
    return rule.modulos.length
      ? rule.modulos.some(module => this.modules().includes(module))
      : rule.administrador;
  }

  private hasActionOf(service: string): boolean {
    const prefix = `${service}.`;
    return [...this.actions()].some(action => action.startsWith(prefix));
  }

  expire(token: string): void {
    // A late response from a previous account must not end a new session.
    if (this.current()?.token !== token) return;
    this.clear();
    this.notice.set(AUTH_MESSAGES.EXPIRED);
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  async logout(): Promise<void> {
    if (this.closing()) return;
    this.closing.set(true);
    const token = this.current()?.token;
    this.clear();
    this.notice.set('');
    void this.router.navigateByUrl('/login', { replaceUrl: true });
    if (token && !(await this.revoke(token))) this.notice.set(AUTH_MESSAGES.LOGOUT_OFFLINE);
    this.closing.set(false);
  }

  private clear(): void {
    clearTimeout(this.timer);
    clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
    this.announcedVersion = 0;
    this.permissionsChanges.set(0);
    this.challenge.set(null);
    this.deniedNotice.set('');
    this.current.set(null);
  }

  private async revoke(token: string): Promise<boolean> {
    try {
      await firstValueFrom(this.http.post<void>(`${API.ACCESS}/logout`, null, this.options(token)));
      return true;
    } catch (error) {
      return (error as { status?: number })?.status === 401;
    }
  }

  private options(token: string) {
    return {
      headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
      timeout: 6000, redirect: 'error' as const, transferCache: false,
    };
  }
}

export function isAccountUrl(url: string): boolean {
  return new RegExp(`^${ACCOUNT_PATH}(?=$|[/?#])`).test(url);
}

function validToken(data: LoginData): string {
  if (!/^[\w-]{43}$/.test(data.token ?? '')) throw new Error();
  return data.token!;
}

function permissionKey(session: ActiveSession): string {
  return JSON.stringify([session.admin, [...session.modules].sort(), [...session.actions].sort()]);
}
