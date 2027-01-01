import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ConversionReposicion, ConversionReposicionRequest, ParametroReposicion, ParametroReposicionRequest, SugerenciaReposicion,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ReposicionService extends BaseApiService {
  private readonly root = API.REPOSICION;

  sugerencias(bodegaId: number, productoId?: number | null): Observable<SugerenciaReposicion[]> {
    return this.get(`${this.root}/sugerencias`, { bodegaId, productoId: productoId ?? undefined });
  }

  crearSolicitud(request: ConversionReposicionRequest, idempotencyKey: string): Observable<ConversionReposicion> {
    return this.postCommand(`${this.root}/solicitudes`, request, idempotencyKey);
  }

  crearOrden(request: ConversionReposicionRequest, idempotencyKey: string): Observable<ConversionReposicion> {
    return this.postCommand(`${this.root}/ordenes`, request, idempotencyKey);
  }

  parametros(): Observable<ParametroReposicion[]> {
    return this.get(`${this.root}/parametros`);
  }

  guardarParametro(request: ParametroReposicionRequest): Observable<ParametroReposicion[]> {
    return this.put(`${this.root}/parametros`, request);
  }

  borrarParametro(id: number): Observable<unknown> {
    return this.delete(`${this.root}/parametros/${id}`);
  }
}
