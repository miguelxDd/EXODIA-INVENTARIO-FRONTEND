import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { AUTH_MESSAGES } from '@core/constants/ui.constants';
import { type AppModule, type AppNavigationItem } from '@core/constants/navigation.constants';
import type { Alcance } from '@core/models/alcance.model';
import type { ApiResponse } from '@core/models';
import { readApiError } from '@core/utils/api-error';

const DEFAULT_RETRY_SECONDS = 60;
// Password verification is saturated: nothing to do with the caller's attempts.
const BUSY_CODE = 'ACC-011';
const CATALOG_READ_MODULES: readonly AppModule[] = ['catalogo', 'inventario', 'compras', 'ventas', 'facturacion'];

interface SessionInfo {
  usuarioId: string;
  empresaId: number;
  administrador: boolean;
  expiraEn: string;
  modulos: string[];
  codigoEmpresa: string | null;
  nombreEmpresa: string | null;
  sucursalId?: number;
  alcance?: Alcance;
}

export interface CompanyMembership {
  id: number;
  codigo?: string;
  nombre?: string;
}

interface ActiveSession {
  token: string;
  username: string;
  companyId: number;
  companyName: string;
  companyCode?: string;
  admin: boolean;
  modules: readonly string[];
  expiresAt: number;
  branchId: number | null;
  scope: Alcance | null;
}

type LoginError = { status?: number; headers?: HttpHeaders };

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly current = signal<ActiveSession | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private refreshing?: Promise<boolean>;
  readonly username = computed(() => this.current()?.username ?? '');
  readonly initials = computed(() => this.username().slice(0, 2).toUpperCase());
  readonly companyId = computed(() => this.current()?.companyId);
  /** Changes on every login and logout; long-lived connections restart with it. */
  readonly sessionKey = computed(() => this.current()?.token ?? null);
  readonly companyName = computed(() => this.current()?.companyName ?? '');
  readonly isAdmin = computed(() => this.current()?.admin ?? false);
  readonly modules = computed(() => this.current()?.modules ?? []);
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

  async login(username: string, password: string, companyId?: number): Promise<boolean> {
    this.notice.set('');
    this.deniedNotice.set('');
    const previous = this.current()?.token;
    let token: string | undefined;
    try {
      const result = await firstValueFrom(this.http.post<ApiResponse<{ token: string }>>(
        `${API.ACCESS}/login`,
        { usuario: username.trim(), clave: password, ...(companyId === undefined ? {} : { empresaId: companyId }) },
        { timeout: 15000, redirect: 'error' },
      ));
      if (!result.exito || !/^[\w-]{43}$/.test(result.datos?.token ?? '')) {
        throw new Error();
      }
      token = result.datos.token;
      const response = await firstValueFrom(this.http.get<ApiResponse<SessionInfo>>(
        `${API.ACCESS}/sesion`, this.options(token),
      ));
      const info = response.datos;
      const expiresAt = Date.parse(info?.expiraEn);
      if (!response.exito || !info?.usuarioId || !Number.isSafeInteger(info.empresaId) || info.empresaId <= 0
        || !Number.isFinite(expiresAt) || expiresAt <= Date.now() || !Array.isArray(info.modulos)) {
        throw new Error();
      }
      if (!info.administrador && info.modulos.length === 0) {
        this.notice.set(AUTH_MESSAGES.DENIED);
        await this.revoke(token);
        return false;
      }
      this.clear();
      this.current.set({
        username: username.trim(), token, companyId: info.empresaId, expiresAt,
        companyName: info.nombreEmpresa ?? '', companyCode: info.codigoEmpresa ?? undefined,
        admin: info.administrador === true, modules: [...info.modulos],
        branchId: info.sucursalId ?? null, scope: info.alcance ?? null,
      });
      this.timer = setTimeout(() => this.expire(result.datos.token), expiresAt - Date.now());
      if (previous && previous !== token) void this.revoke(previous);
      return true;
    } catch (error) {
      if (token) await this.revoke(token);
      this.notice.set(this.loginFailure(error as LoginError, !token));
      return false;
    }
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

  private adoptContext(token: string | undefined, info: SessionInfo): void {
    this.current.update(session => session && session.token === token
      ? { ...session, branchId: info.sucursalId ?? null, scope: info.alcance ?? null }
      : session);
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

  can(module: AppModule): boolean {
    return module === 'administracion' ? this.isAdmin() : this.modules().includes(module);
  }

  canOpen(item: Pick<AppNavigationItem, 'module' | 'adminOnly'>): boolean {
    return this.can(item.module) && (!item.adminOnly || this.isAdmin());
  }

  canReadCatalog(): boolean {
    return CATALOG_READ_MODULES.some(module => this.modules().includes(module));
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
