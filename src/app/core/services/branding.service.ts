import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type { LogoType, MarcaRequest, MarcaResponse, PerfilDocumentoResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class BrandingService extends BaseApiService {
  current(): Observable<MarcaResponse> {
    return this.get<MarcaResponse>(API.BRANDING);
  }

  documentProfile(): Observable<PerfilDocumentoResponse> {
    return this.get<PerfilDocumentoResponse>(`${API.BRANDING}/perfil-documento`);
  }

  update(request: MarcaRequest): Observable<MarcaResponse> {
    return this.put<MarcaResponse>(API.BRANDING, request);
  }

  uploadLogo(type: LogoType, file: File): Observable<MarcaResponse> {
    const form = new FormData();
    form.append('archivo', file, file.name);
    return this.postForm<MarcaResponse>(`${API.BRANDING}/logo`, form, { tipo: type });
  }

  logo(type: LogoType): Observable<Blob> {
    return this.getBlob(`${API.BRANDING}/logo`, { tipo: type });
  }
}
