import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import {
  ApiResponse, EstadoFila, FilaImportacion, FormatoPlantilla, Importacion, ImportacionPagina, ImportacionesFiltros,
  LoteImportacion, OpcionesImportacion, TipoImportacion, TipoImportacionInfo,
} from '@core/models';
import { BaseApiService } from './base-api.service';

export const IMPORTACION_LOTE = 100;

@Injectable({ providedIn: 'root' })
export class ImportacionService extends BaseApiService {

  tipos(): Observable<TipoImportacionInfo[]> {
    return this.get<TipoImportacionInfo[]>(`${API.IMPORTACIONES}/tipos`);
  }

  plantilla(tipo: TipoImportacion, formato: FormatoPlantilla): Observable<Blob> {
    return this.getBlob(`${API.IMPORTACIONES}/tipos/${tipo}/plantilla`, { formato });
  }

  listar(filtros: ImportacionesFiltros = {}): Observable<ImportacionPagina<Importacion>> {
    return this.get<ImportacionPagina<Importacion>>(API.IMPORTACIONES, {
      estado: filtros.estado ?? undefined,
      tipo: filtros.tipo ?? undefined,
      pagina: filtros.pagina ?? 0,
      tamano: filtros.tamano ?? 20,
    });
  }

  obtener(id: number): Observable<Importacion> {
    return this.get<Importacion>(`${API.IMPORTACIONES}/${id}`);
  }

  filas(id: number, estado: EstadoFila | null, pagina: number, tamano: number): Observable<ImportacionPagina<FilaImportacion>> {
    return this.get<ImportacionPagina<FilaImportacion>>(`${API.IMPORTACIONES}/${id}/filas`, {
      estado: estado ?? undefined, pagina, tamano,
    });
  }

  informeErrores(id: number): Observable<Blob> {
    return this.getBlob(`${API.IMPORTACIONES}/${id}/errores.csv`);
  }

  // The key is optional on the API: the same key with the same file returns the same import.
  crear(
    archivo: File, tipo: TipoImportacion, opciones: OpcionesImportacion, idempotencyKey: string,
  ): Observable<Importacion> {
    const form = new FormData();
    form.append('archivo', archivo, archivo.name);
    form.append('tipo', tipo);
    if (Object.keys(opciones).length > 0) { form.append('opciones', JSON.stringify(opciones)); }
    return this.http
      .post<ApiResponse<Importacion>>(this.url(API.IMPORTACIONES), form, { headers: { 'Idempotency-Key': idempotencyKey } })
      .pipe(map(r => r.datos));
  }

  procesar(id: number, lote: number = IMPORTACION_LOTE): Observable<LoteImportacion> {
    return this.http
      .post<ApiResponse<LoteImportacion>>(`${this.url(API.IMPORTACIONES)}/${id}/procesar`, {}, { params: { lote } })
      .pipe(map(r => r.datos));
  }

  reintentar(id: number): Observable<Importacion> {
    return this.post<Importacion>(`${API.IMPORTACIONES}/${id}/reintentar`, {});
  }

  cancelar(id: number): Observable<Importacion> {
    return this.post<Importacion>(`${API.IMPORTACIONES}/${id}/cancelar`, {});
  }
}
