import { RangoEtiquetasRequest, RangoEtiquetasResponse } from '@core/models';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import {
  EtiquetaLoteRequest, EtiquetaReemplazo, EtiquetasBodega, LabelOwner, LabelSource, LabelSymbology, LabelTemplate, LabelTemplateChoice,
  ReemplazarEtiquetaRequest,
} from '@core/models';
import { BaseApiService } from './base-api.service';

type LabelKind = 'bodegas' | 'contenedores' | 'lotes' | 'ubicaciones' | 'nodos';
type LabelFormat = 'svg' | 'png' | 'zpl';

const BASIC: readonly LabelSymbology[] = ['CODE_128', 'QR'];
const ARTICLE: readonly LabelSymbology[] = [...BASIC, 'GS1_128', 'ITF_14', 'GS1_DATA_MATRIX'];
const LOT_GS1: LabelTemplateChoice = { value: 'lote-gs1', symbologies: ['GS1_128', 'GS1_DATA_MATRIX'] };
const LOGISTIC_GS1: LabelTemplateChoice = { value: 'logistica-gs1', symbologies: ['GS1_128'] };

@Injectable({ providedIn: 'root' })
export class EtiquetaService extends BaseApiService {
  /** New codes to print before the goods arrive; the same key returns the same ones. */
  reservarRango(request: RangoEtiquetasRequest, idempotencyKey: string): Observable<RangoEtiquetasResponse> {
    return this.postCommand<RangoEtiquetasResponse>(`${API.ETIQUETAS}/rangos`, request, idempotencyKey);
  }

  contenedor(id: number, fileName: string, productId?: number | null): LabelSource {
    return { ...this.source('contenedores', id, fileName, ARTICLE), templates: [LOT_GS1, LOGISTIC_GS1], productId };
  }

  lote(id: number, fileName: string, productId?: number | null): LabelSource {
    return { ...this.source('lotes', id, fileName, ARTICLE), templates: [LOT_GS1], productId };
  }

  bodega(id: number, fileName: string): LabelSource { return this.source('bodegas', id, fileName, BASIC); }

  ubicacion(id: number, fileName: string): LabelSource { return this.source('ubicaciones', id, fileName, BASIC); }

  nodo(id: number, fileName: string): LabelSource { return this.source('nodos', id, fileName, BASIC); }

  batchZpl(request: EtiquetaLoteRequest): Observable<Blob> {
    return this.http
      .post(this.url(`${API.ETIQUETAS}/lotes/zpl`), request, { responseType: 'text' })
      .pipe(map(zpl => new Blob([zpl], { type: 'text/plain' })));
  }

  warehouseCount(bodegaId: number): Observable<EtiquetasBodega> {
    return this.get<EtiquetasBodega>(`${API.ETIQUETAS}/bodegas/${bodegaId}/todas`);
  }

  warehouseZpl(bodegaId: number, simbologia: LabelSymbology, incluirNodos: boolean, incluirUbicaciones: boolean): Observable<Blob> {
    return this.getBlob(`${API.ETIQUETAS}/bodegas/${bodegaId}/todas/zpl`, { simbologia, incluirNodos, incluirUbicaciones });
  }

  replace(owner: LabelOwner, id: number, request: ReemplazarEtiquetaRequest, idempotencyKey: string): Observable<EtiquetaReemplazo> {
    return this.postCommand<EtiquetaReemplazo>(`${API.ETIQUETAS}/${owner}/${id}/reemplazar`, request, idempotencyKey);
  }

  history(owner: LabelOwner, id: number): Observable<EtiquetaReemplazo[]> {
    return this.get<EtiquetaReemplazo[]>(`${API.ETIQUETAS}/${owner}/${id}/historial`);
  }

  private source(kind: LabelKind, id: number, fileName: string, symbologies: readonly LabelSymbology[]): LabelSource {
    const render = (format: LabelFormat) => (symbology?: LabelSymbology, template?: LabelTemplate | null): Observable<Blob> =>
      this.getBlob(`${API.ETIQUETAS}/${kind}/${id}/${format}`, { simbologia: symbology, plantilla: template ?? undefined });
    return { fileName, symbologies, preview: render('svg'), png: render('png'), zpl: render('zpl') };
  }
}
