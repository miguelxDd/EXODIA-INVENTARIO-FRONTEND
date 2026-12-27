import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { API } from '@core/constants';
import type { ApiResponse, LogoSubidoResponse, LogoType, MarcaRequest, MarcaResponse, PerfilDocumentoResponse } from '@core/models';
import { AppearanceService } from './appearance.service';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class BrandingService extends BaseApiService {
  // The effective interface colors and logo come from the brand, so they reload when it changes.
  private readonly appearance = inject(AppearanceService);

  current(): Observable<MarcaResponse> {
    return this.get<MarcaResponse>(API.BRANDING);
  }

  documentProfile(): Observable<PerfilDocumentoResponse> {
    return this.get<PerfilDocumentoResponse>(`${API.BRANDING}/perfil-documento`);
  }

  update(request: MarcaRequest): Observable<MarcaResponse> {
    return this.put<MarcaResponse>(API.BRANDING, request).pipe(tap(() => this.appearance.load()));
  }

  uploadLogo(type: LogoType, file: File): Observable<LogoSubidoResponse> {
    const form = new FormData();
    form.append('archivo', file, file.name);
    return this.postForm<LogoSubidoResponse>(`${API.BRANDING}/logo`, form, { tipo: type })
      .pipe(tap(() => this.appearance.load()));
  }

  removeLogo(type: LogoType): Observable<MarcaResponse> {
    return this.http.delete<ApiResponse<MarcaResponse>>(this.url(`${API.BRANDING}/logo`), { params: { tipo: type } })
      .pipe(map(response => response.datos), tap(() => this.appearance.load()));
  }

  // The URL does not change when the logo is replaced, so the 5 minute cache must be revalidated.
  logo(type: LogoType, version?: number): Observable<Blob> {
    const params: Record<string, string> = version ? { tipo: type, v: String(version) } : { tipo: type };
    return this.http.get(this.url(`${API.BRANDING}/logo`), { params, responseType: 'blob', cache: 'no-cache' });
  }
}
