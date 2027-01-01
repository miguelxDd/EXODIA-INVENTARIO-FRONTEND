import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  Adenda, AdendaRequest, ContratoSuministro, ContratoSuministroRequest, EstadoContratoSuministro, LiberacionContrato,
  LiberacionRequest,
} from '@core/models';
import { BaseApiService } from './base-api.service';

export interface ContratoFiltros {
  estado?: EstadoContratoSuministro | null;
  proveedorId?: number | null;
  porVencerEnDias?: number | null;
}

@Injectable({ providedIn: 'root' })
export class ContratoSuministroService extends BaseApiService {
  private readonly root = API.CONTRATOS_SUMINISTRO;

  listar(filtros: ContratoFiltros, pagina: number, tamano: number): Observable<ContratoSuministro[]> {
    return this.get<ContratoSuministro[]>(this.root, {
      estado: filtros.estado ?? undefined, proveedorId: filtros.proveedorId ?? undefined,
      porVencerEnDias: filtros.porVencerEnDias ?? undefined, pagina, tamano,
    });
  }

  obtener(id: number): Observable<ContratoSuministro> {
    return this.get<ContratoSuministro>(`${this.root}/${id}`);
  }

  crear(request: ContratoSuministroRequest, idempotencyKey: string): Observable<ContratoSuministro> {
    return this.postCommand<ContratoSuministro>(this.root, request, idempotencyKey);
  }

  actualizar(id: number, request: ContratoSuministroRequest): Observable<ContratoSuministro> {
    return this.put<ContratoSuministro>(`${this.root}/${id}`, request);
  }

  cambiarEstado(
    id: number, accion: 'aprobar' | 'suspender' | 'reactivar' | 'terminar', version: number, motivo?: string,
  ): Observable<ContratoSuministro> {
    return this.post<ContratoSuministro>(`${this.root}/${id}/${accion}`, { version, ...(motivo ? { motivo } : {}) });
  }

  adendas(id: number): Observable<Adenda[]> {
    return this.get<Adenda[]>(`${this.root}/${id}/adendas`);
  }

  proponerAdenda(id: number, request: AdendaRequest): Observable<Adenda[]> {
    return this.post<Adenda[]>(`${this.root}/${id}/adendas`, request);
  }

  resolverAdenda(id: number, adendaId: number, decision: 'aprobar' | 'rechazar'): Observable<Adenda[]> {
    return this.post<Adenda[]>(`${this.root}/${id}/adendas/${adendaId}/${decision}`, {});
  }

  liberaciones(id: number): Observable<LiberacionContrato[]> {
    return this.get<LiberacionContrato[]>(`${this.root}/${id}/liberaciones`);
  }

  liberar(id: number, request: LiberacionRequest, idempotencyKey: string): Observable<LiberacionContrato[]> {
    return this.postCommand<LiberacionContrato[]>(`${this.root}/${id}/liberaciones`, request, idempotencyKey);
  }
}
