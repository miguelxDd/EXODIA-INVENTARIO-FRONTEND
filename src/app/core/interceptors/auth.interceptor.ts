import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { API } from '@core/constants';
import { SessionService } from '@core/services/session.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(SessionService);
  const session = auth.active();
  if (!session || !req.url.startsWith(`${API.BASE_URL}/api/v1/`)) return next(req);
  const api = new URL(API.BASE_URL);
  const url = new URL(req.url, api);
  if (url.origin !== api.origin
    || !url.pathname.startsWith('/api/v1/') || url.pathname.startsWith('/api/v1/accesos/')) {
    return next(req);
  }

  return next(req.clone({
    setHeaders: {
      Authorization: `Bearer ${session.token}`,
      'X-Empresa-Id': String(session.companyId),
    },
    redirect: 'error',
    transferCache: false,
  })).pipe(tap({
    error: (error: { status?: number }) => {
      if (error.status === 401) auth.expire(session.token);
    },
  }));
};
