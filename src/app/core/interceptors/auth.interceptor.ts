import { HttpInterceptorFn } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { API } from '@core/constants';
import { SessionService } from '@core/services/session.service';

const PUBLIC_ACCESS_PATHS: readonly string[] = [
  '/api/v1/accesos/login',
  '/api/v1/accesos/registro',
  '/api/v1/accesos/invitaciones/aceptar',
];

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

  return next(req.clone({
    setHeaders: url.pathname.startsWith('/api/v1/accesos/')
      ? { Authorization: `Bearer ${session.token}` }
      : { Authorization: `Bearer ${session.token}`, 'X-Empresa-Id': String(session.companyId) },
    redirect: 'error',
    transferCache: false,
  })).pipe(tap({
    error: (error: { status?: number }) => {
      if (error.status === 401) auth.expire(session.token);
    },
  }));
};
