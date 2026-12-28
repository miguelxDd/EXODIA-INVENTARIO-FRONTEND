import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { RecepcionResponse, CrearRecepcionRequest, MovimientoBloqueResponse, PaginaResponse, DocumentFilters } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class RecepcionService extends BaseApiService {

  listar(pagina = 0, tamanio = 20, filtros: DocumentFilters = {}): Observable<PaginaResponse<RecepcionResponse>> {
    return this.getPaginated<RecepcionResponse>(API.RECEPCIONES, { ...filtros, pagina, tamanio });
  }

  obtenerPorId(id: number): Observable<RecepcionResponse> {
    return this.get<RecepcionResponse>(`${API.RECEPCIONES}/${id}`);
  }

  mermaSugerida(productoId: number, bodegaId: number, cantidad: number): Observable<number> {
    return this.get<number>(`${API.RECEPCIONES}/merma-sugerida`, { productoId, bodegaId, cantidad });
  }

  crear(request: CrearRecepcionRequest, idempotencyKey: string = crypto.randomUUID()): Observable<RecepcionResponse> {
    return this.postCommand<RecepcionResponse>(API.RECEPCIONES, request, idempotencyKey);
  }

  /** Moves every container of the receipt that is still in the warehouse of the destination. */
  ubicarTodo(recepcionId: number, ubicacionDestinoId: number, idempotencyKey: string): Observable<MovimientoBloqueResponse> {
    return this.postCommand<MovimientoBloqueResponse>(API.MOVIMIENTOS_BLOQUE, { recepcionId, ubicacionDestinoId }, idempotencyKey);
  }
}
