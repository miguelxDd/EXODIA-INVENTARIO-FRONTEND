import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  AjusteImpresion, AjustesImpresion, ImpresionConfig, PlantillaDocumento, PlantillasDocumento, PrintFormat,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ImpresionService extends BaseApiService {
  private readonly templates = API.DOCUMENT_TEMPLATES;
  private readonly settings = `${API.DOCUMENT_TEMPLATES}/ajustes`;

  config(generationCode: string): Observable<ImpresionConfig> {
    return this.get<ImpresionConfig>(`${API.DTE}/${encodeURIComponent(generationCode)}/impresion`);
  }

  pdf(generationCode: string, format: PrintFormat, copies = 1): Observable<Blob> {
    return this.getBlob(`${API.DTE}/${encodeURIComponent(generationCode)}/pdf`, { formato: format, copias: copies });
  }

  plantillas(): Observable<PlantillasDocumento> {
    return this.get<PlantillasDocumento>(this.templates);
  }

  guardarPlantilla(body: PlantillaDocumento): Observable<PlantillaDocumento> {
    return this.put<PlantillaDocumento>(this.templates, body);
  }

  eliminarPlantilla(tipoDte: string | null, version: number): Observable<void> {
    const type = tipoDte ? `tipoDte=${tipoDte}&` : '';
    return this.delete(`${this.templates}?${type}version=${version}`);
  }

  ajustes(): Observable<AjustesImpresion> {
    return this.get<AjustesImpresion>(this.settings);
  }

  guardarAjuste(body: AjusteImpresion): Observable<AjusteImpresion> {
    return this.put<AjusteImpresion>(this.settings, body);
  }

  eliminarAjuste(ajuste: AjusteImpresion): Observable<void> {
    const query = new URLSearchParams({ version: String(ajuste.version) });
    if (ajuste.codEstablecimiento) query.set('codEstablecimiento', ajuste.codEstablecimiento);
    if (ajuste.codPuntoVenta) query.set('codPuntoVenta', ajuste.codPuntoVenta);
    return this.delete(`${this.settings}?${query}`);
  }

  previewTemplate(body: PlantillaDocumento, format: PrintFormat): Observable<Blob> {
    return this.postBlob(`${this.templates}/vista-previa`, { ...body, formato: format });
  }

  previewSettings(body: AjusteImpresion, tipoDte: string, format: PrintFormat): Observable<Blob> {
    return this.postBlob(`${this.settings}/vista-previa?tipoDte=${tipoDte}&formato=${format}`, body);
  }

  private postBlob(path: string, body: unknown): Observable<Blob> {
    return this.http.post(this.url(path), body, { responseType: 'blob' });
  }
}
