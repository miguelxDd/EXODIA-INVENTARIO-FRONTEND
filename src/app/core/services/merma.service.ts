import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ActualizarConfigMermaRequest, ApartadoMerma, ApartarMermaRequest, ConfigMerma, ContenedorLeido, CrearConfigMermaRequest,
  CrearMermaRequest, EvaluacionMerma, MermaPorProducto, MermaPorProductoRequest, MermaResponse, PaginaResponse,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class MermaService extends BaseApiService {
  list(pagina: number, tamanio: number): Observable<PaginaResponse<MermaResponse>> {
    return this.getPaginated<MermaResponse>(API.MERMAS, { pagina, tamanio });
  }

  evaluate(contenedor: ContenedorLeido): Observable<EvaluacionMerma> {
    return this.get<EvaluacionMerma>(`${API.MERMAS}/evaluacion`, { ...contenedor });
  }

  setApart(request: ApartarMermaRequest, idempotencyKey: string): Observable<ApartadoMerma> {
    return this.postCommand<ApartadoMerma>(`${API.MERMAS}/apartar`, request, idempotencyKey);
  }

  setApartPending(bodegaId?: number): Observable<ApartadoMerma[]> {
    return this.get<ApartadoMerma[]>(`${API.MERMAS}/apartados`, { bodegaId });
  }

  register(request: CrearMermaRequest, idempotencyKey: string): Observable<MermaResponse> {
    return this.postCommand<MermaResponse>(API.MERMAS, request, idempotencyKey);
  }

  // A simulation changes nothing and needs no key.
  simulateByProduct(request: MermaPorProductoRequest): Observable<MermaPorProducto> {
    return this.post<MermaPorProducto>(`${API.MERMAS}/por-producto`, { ...request, simular: true });
  }

  registerByProduct(request: MermaPorProductoRequest, idempotencyKey: string): Observable<MermaPorProducto> {
    return this.postCommand<MermaPorProducto>(`${API.MERMAS}/por-producto`, { ...request, simular: false }, idempotencyKey);
  }

  limits(): Observable<ConfigMerma[]> {
    return this.get<ConfigMerma[]>(API.CONFIG_MERMA);
  }

  createLimit(request: CrearConfigMermaRequest): Observable<ConfigMerma> {
    return this.post<ConfigMerma>(API.CONFIG_MERMA, request);
  }

  updateLimit(id: number, request: ActualizarConfigMermaRequest): Observable<ConfigMerma> {
    return this.patch<ConfigMerma>(`${API.CONFIG_MERMA}/${id}`, request);
  }

  deactivateLimit(id: number): Observable<void> {
    return this.delete(`${API.CONFIG_MERMA}/${id}/desactivar`);
  }
}
