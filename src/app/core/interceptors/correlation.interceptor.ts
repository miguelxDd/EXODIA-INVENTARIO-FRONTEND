import { HttpInterceptorFn } from '@angular/common/http';
import { API } from '@core/constants/api.constants';
import { CORRELATION_HEADER } from '@core/utils/api-error';

// One id per request: it points support to exactly the call that failed, without threading context through the app.
export const correlationInterceptor: HttpInterceptorFn = (req, next) =>
  req.url.startsWith(`${API.BASE_URL}/api/`) && !req.headers.has(CORRELATION_HEADER)
    ? next(req.clone({ setHeaders: { [CORRELATION_HEADER]: newId() } }))
    : next(req);

// randomUUID only exists in secure contexts, and every request depends on this.
function newId(): string {
  return crypto.randomUUID?.()
    ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}
