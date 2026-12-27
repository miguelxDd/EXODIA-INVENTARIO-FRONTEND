import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, of, switchMap, throwError } from 'rxjs';
import { SessionService } from '@core/services/session.service';
import { SupportNoticeService } from '@core/services/support-notice.service';
import { CORRELATION_HEADER, errorBody, readApiError } from '@core/utils/api-error';
import { BACKGROUND_REQUEST } from '@core/utils/http-context';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionService);
  const support = inject(SupportNoticeService);
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => parsedBody(error.error).pipe(switchMap(body => {
      const apiError = readApiError(
        { status: error.status, headers: error.headers, error: body },
        { sentCorrelation: req.headers.get(CORRELATION_HEADER), companyName: session.companyName() },
      );

      console.error(`[HTTP ${error.status}] ${req.method} ${req.url}`, apiError.correlacion, error.message);
      if (!req.context.get(BACKGROUND_REQUEST)) support.report(apiError);

      return throwError(() => ({
        ...error,
        error: body,
        apiError,
        userMessage: apiError.mensaje,
        codigoError: apiError.codigo,
      }));
    }))),
  );
};

// Blob and text requests receive the error body unparsed.
function parsedBody(raw: unknown) {
  const unchanged = (body: unknown) => Object.keys(errorBody(body)).length ? errorBody(body) : raw;
  return raw instanceof Blob
    ? from(raw.text().then(unchanged, () => raw))
    : of(typeof raw === 'string' ? unchanged(raw) : raw);
}
