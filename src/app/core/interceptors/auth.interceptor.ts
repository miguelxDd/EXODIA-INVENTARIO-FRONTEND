import { HttpInterceptorFn, HttpResponse, type HttpHeaders } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { catchError, from, switchMap, tap, throwError } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { SessionService } from '@core/services/session.service';
import { readApiError } from '@core/utils/api-error';

const PUBLIC_ACCESS_PATHS: readonly string[] = [
  '/api/v1/accesos/login',
  '/api/v1/accesos/registro',
];
const BRANCH_MISMATCH = 'ACC-109';
const PERMISSIONS_HEADER = 'X-Permisos-Version';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(SessionService);
  const document = inject(DOCUMENT);
  const session = auth.active();
  if (!session || req.headers.has('Authorization') || !req.url.startsWith(`${API.BASE_URL}/api/v1/`)) return next(req);
  const api = new URL(API.BASE_URL || '/', document.baseURI);
  const url = new URL(req.url, api);
  if (url.origin !== api.origin
    || !url.pathname.startsWith('/api/v1/') || PUBLIC_ACCESS_PATHS.includes(url.pathname)) {
    return next(req);
  }

  const access = url.pathname.startsWith('/api/v1/accesos/');
  const send = () => {
    const current = auth.active() ?? session;
    const headers: Record<string, string> = { Authorization: `Bearer ${current.token}` };
    if (!access) {
      headers['X-Empresa-Id'] = String(current.companyId);
      if (current.branchId !== null) headers['X-Sucursal-Id'] = String(current.branchId);
    }
    return next(req.clone({ setHeaders: headers, redirect: 'error', transferCache: false })).pipe(tap({
      next: event => {
        if (event instanceof HttpResponse) {
          auth.notePermissionsVersion(current.token, event.headers.get(PERMISSIONS_HEADER));
        }
      },
      error: (error: { status?: number; headers?: HttpHeaders }) => {
        if (error.status === 401) auth.expire(current.token);
        else auth.notePermissionsVersion(current.token, error.headers?.get(PERMISSIONS_HEADER) ?? null);
      },
    }));
  };

  // The server rejects the stale branch before doing anything, so one repetition is safe.
  return send().pipe(catchError(error => access || readApiError(error).codigo !== BRANCH_MISMATCH
    ? throwError(() => error)
    : from(auth.refresh()).pipe(switchMap(refreshed => refreshed ? send() : throwError(() => error)))));
};
