import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { LabelSource } from '@core/models';
import { BaseApiService } from './base-api.service';

type LabelKind = 'contenedores' | 'ubicaciones';
type LabelFormat = 'svg' | 'png' | 'zpl';

@Injectable({ providedIn: 'root' })
export class EtiquetaService extends BaseApiService {
  contenedor(id: number, fileName: string): LabelSource { return this.source('contenedores', id, fileName); }

  ubicacion(id: number, fileName: string): LabelSource { return this.source('ubicaciones', id, fileName); }

  private source(kind: LabelKind, id: number, fileName: string): LabelSource {
    return {
      fileName,
      preview: () => this.blob(kind, id, 'svg'),
      png: () => this.blob(kind, id, 'png'),
      zpl: () => this.blob(kind, id, 'zpl'),
    };
  }

  private blob(kind: LabelKind, id: number, format: LabelFormat): Observable<Blob> {
    return this.getBlob(`${API.ETIQUETAS}/${kind}/${id}/${format}`);
  }
}
