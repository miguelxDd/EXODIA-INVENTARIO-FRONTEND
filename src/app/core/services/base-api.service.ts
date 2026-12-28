import { HttpClient, HttpParams } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { ApiResponse, PaginaResponse } from '@core/models';

type QueryValue = string | number | boolean;
export type QueryParams = Record<string, QueryValue | readonly QueryValue[] | undefined>;

export abstract class BaseApiService {
  protected readonly http = inject(HttpClient);
  protected readonly baseUrl = API.BASE_URL;

  protected get<T>(path: string, params?: QueryParams): Observable<T> {
    return this.http
      .get<ApiResponse<T>>(this.url(path), { params: this.buildParams(params) })
      .pipe(map(r => r.datos));
  }

  protected getPaginated<T>(path: string, params?: QueryParams): Observable<PaginaResponse<T>> {
    return this.http
      .get<ApiResponse<PaginaResponse<T>>>(this.url(path), { params: this.buildParams(params) })
      .pipe(map(r => r.datos));
  }

  protected post<T>(path: string, body: unknown): Observable<T> {
    return this.http
      .post<ApiResponse<T>>(this.url(path), body)
      .pipe(map(r => r.datos));
  }

  // Reuse the key when retrying the same submission; a new key creates another command.
  protected postCommand<T>(
    path: string,
    body: unknown,
    idempotencyKey: string,
    headers: Record<string, string> = {},
  ): Observable<T> {
    return this.http
      .post<ApiResponse<T>>(this.url(path), body, { headers: { ...headers, 'Idempotency-Key': idempotencyKey } })
      .pipe(map(r => r.datos));
  }

  protected postForm<T>(path: string, form: FormData, params?: QueryParams): Observable<T> {
    return this.http
      .post<ApiResponse<T>>(this.url(path), form, { params: this.buildParams(params) })
      .pipe(map(r => r.datos));
  }

  protected put<T>(path: string, body: unknown, params?: QueryParams): Observable<T> {
    return this.http
      .put<ApiResponse<T>>(this.url(path), body, { params: this.buildParams(params) })
      .pipe(map(r => r.datos));
  }

  protected patch<T>(path: string, body?: unknown, params?: QueryParams): Observable<T> {
    return this.http
      .patch<ApiResponse<T>>(this.url(path), body ?? {}, { params: this.buildParams(params) })
      .pipe(map(r => r.datos));
  }

  protected getBlob(path: string, params?: QueryParams): Observable<Blob> {
    return this.http.get(this.url(path), { params: this.buildParams(params), responseType: 'blob' });
  }

  protected delete(path: string): Observable<void> {
    return this.http.delete<void>(this.url(path));
  }

  protected url(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  private buildParams(params?: QueryParams): HttpParams {
    let httpParams = new HttpParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === null) continue;
        // A list repeats the parameter: `estado=A&estado=B`.
        for (const item of Array.isArray(value) ? value : [value]) {
          httpParams = httpParams.append(key, String(item));
        }
      }
    }
    return httpParams;
  }
}
