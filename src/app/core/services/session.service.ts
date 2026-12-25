import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API, AUTH_MESSAGES } from '@core/constants';
import type { ApiResponse } from '@core/models';

interface SessionInfo {
  usuarioId: string;
  empresaId: number;
  expiraEn: string;
  modulos: string[];
}

interface ActiveSession {
  token: string;
  username: string;
  companyId: number;
  expiresAt: number;
}

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly current = signal<ActiveSession | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  readonly username = computed(() => this.current()?.username ?? '');
  readonly initials = computed(() => this.username().slice(0, 2).toUpperCase());
  readonly companyId = computed(() => this.current()?.companyId);
  readonly notice = signal('');
  readonly closing = signal(false);

  active(): ActiveSession | null {
    const session = this.current();
    return session && session.expiresAt > Date.now() ? session : null;
  }

  async login(username: string, password: string): Promise<boolean> {
    this.notice.set('');
    let token: string | undefined;
    try {
      const result = await firstValueFrom(this.http.post<ApiResponse<{ token: string }>>(
        `${API.ACCESS}/login`, { usuario: username.trim(), clave: password },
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
      if (!info.modulos.includes('inventario')) {
        this.notice.set(AUTH_MESSAGES.DENIED);
        await this.revoke(token);
        return false;
      }
      this.clear();
      this.current.set({ username: username.trim(), token, companyId: info.empresaId, expiresAt });
      this.timer = setTimeout(() => this.expire(result.datos.token), expiresAt - Date.now());
      return true;
    } catch (error) {
      if (token) await this.revoke(token);
      const invalid = !token && (error as { status?: number })?.status === 401;
      this.notice.set(invalid ? AUTH_MESSAGES.INVALID : AUTH_MESSAGES.UNAVAILABLE);
      return false;
    }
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
