import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ExistenciasService } from '@core/services';

export type LotReading =
  | { readonly kind: 'lot'; readonly loteId: number; readonly numeroLote: string }
  | { readonly kind: 'no-lot' }
  | { readonly kind: 'other' };

@Injectable({ providedIn: 'root' })
export class LotScanService {
  private readonly existencias = inject(ExistenciasService);

  read(code: string): Observable<LotReading> {
    return this.existencias.scope({ codigo: code.trim() }, { page: 0, size: 1, productPage: 0, productSize: 1 }).pipe(
      map((sheet): LotReading => {
        const { tipo, id, nombre } = sheet.alcance;
        if (tipo === 'LOTE') return { kind: 'lot', loteId: id, numeroLote: nombre.replace(/^Lote /, '') };
        if (tipo !== 'CONTENEDOR') return { kind: 'other' };
        const container = sheet.contenedores.contenido[0];
        return container?.loteId
          ? { kind: 'lot', loteId: container.loteId, numeroLote: container.numeroLote ?? '' }
          : { kind: 'no-lot' };
      }),
    );
  }
}
