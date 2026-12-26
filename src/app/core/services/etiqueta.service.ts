import { Injectable } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { API } from '@core/constants';
import { EtiquetaLoteRequest, LabelSource, LabelSymbology } from '@core/models';
import { BaseApiService } from './base-api.service';

type LabelKind = 'contenedores' | 'ubicaciones' | 'nodos';
type LabelFormat = 'svg' | 'png' | 'zpl';

const SYMBOLOGIES: readonly LabelSymbology[] = ['CODE_128', 'QR'];

@Injectable({ providedIn: 'root' })
export class EtiquetaService extends BaseApiService {
  contenedor(id: number, fileName: string): LabelSource { return this.source('contenedores', id, fileName); }

  ubicacion(id: number, fileName: string): LabelSource { return this.source('ubicaciones', id, fileName); }

  nodo(id: number, fileName: string): LabelSource { return this.source('nodos', id, fileName); }

  batchZpl(request: EtiquetaLoteRequest): Observable<Blob> {
    return this.http
      .post(this.url(`${API.ETIQUETAS}/lotes/zpl`), request, { responseType: 'text' })
      .pipe(
        map(zpl => new Blob([zpl], { type: 'text/plain' })),
        catchError(error => throwError(() => withBodyMessage(error))),
      );
  }

  private source(kind: LabelKind, id: number, fileName: string): LabelSource {
    return {
      fileName,
      symbologies: SYMBOLOGIES,
      preview: symbology => this.blob(kind, id, 'svg', symbology),
      png: symbology => this.blob(kind, id, 'png', symbology),
      zpl: symbology => this.blob(kind, id, 'zpl', symbology),
    };
  }

  private blob(kind: LabelKind, id: number, format: LabelFormat, symbology?: LabelSymbology): Observable<Blob> {
    return this.getBlob(`${API.ETIQUETAS}/${kind}/${id}/${format}`, { simbologia: symbology });
  }
}

// A text response keeps the JSON error as a string, which the shared interceptor cannot read.
function withBodyMessage(error: { error?: unknown; userMessage?: string }): unknown {
  if (typeof error.error !== 'string') return error;
  try {
    const body = JSON.parse(error.error) as { mensaje?: string };
    return body.mensaje ? { ...error, userMessage: body.mensaje } : error;
  } catch {
    return error;
  }
}
