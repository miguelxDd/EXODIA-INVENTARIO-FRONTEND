import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ComprasPagina, DocumentoExpedienteRequest, EmbarqueRequest, EstadoEmbarqueRequest, EstadoExpediente, Expediente,
  ExpedienteRequest, ExpedienteResumen, GastoImportacionRequest,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ExpedienteImportacionService extends BaseApiService {
  private readonly root = API.EXPEDIENTES_IMPORTACION;

  listar(filtros: { estado?: EstadoExpediente | null; proveedorId?: number | null; pagina?: number }):
    Observable<ComprasPagina<ExpedienteResumen>> {
    return this.get(this.root, {
      estado: filtros.estado ?? undefined, proveedorId: filtros.proveedorId ?? undefined, pagina: filtros.pagina ?? 0, tamano: 20,
    });
  }

  obtener(id: number): Observable<Expediente> {
    return this.get(`${this.root}/${id}`);
  }

  crear(request: ExpedienteRequest, key: string): Observable<Expediente> {
    return this.postCommand(this.root, request, key);
  }

  actualizar(id: number, request: ExpedienteRequest): Observable<Expediente> {
    return this.put(`${this.root}/${id}`, request);
  }

  cerrar(id: number, version: number): Observable<Expediente> {
    return this.post(`${this.root}/${id}/cerrar`, { version });
  }

  anular(id: number, version: number, motivo: string): Observable<Expediente> {
    return this.post(`${this.root}/${id}/anular`, { version, motivo });
  }

  crearEmbarque(id: number, request: EmbarqueRequest, key: string): Observable<Expediente> {
    return this.postCommand(`${this.root}/${id}/embarques`, request, key);
  }

  actualizarEmbarque(id: number, shipmentId: number, request: EmbarqueRequest): Observable<Expediente> {
    return this.put(`${this.root}/${id}/embarques/${shipmentId}`, request);
  }

  avanzarEmbarque(id: number, shipmentId: number, request: EstadoEmbarqueRequest): Observable<Expediente> {
    return this.post(`${this.root}/${id}/embarques/${shipmentId}/estado`, request);
  }

  adjuntar(id: number, request: DocumentoExpedienteRequest): Observable<Expediente> {
    return this.post(`${this.root}/${id}/documentos`, request);
  }

  descargar(id: number, documentId: number): Observable<Blob> {
    return this.getBlob(`${this.root}/${id}/documentos/${documentId}`);
  }

  registrarGasto(id: number, request: GastoImportacionRequest, key: string): Observable<Expediente> {
    return this.postCommand(`${this.root}/${id}/gastos`, request, key);
  }

  aprobarGasto(id: number, expenseId: number, version: number): Observable<Expediente> {
    return this.post(`${this.root}/${id}/gastos/${expenseId}/aprobar`, { version });
  }

  anularGasto(id: number, expenseId: number, version: number, motivo: string): Observable<Expediente> {
    return this.post(`${this.root}/${id}/gastos/${expenseId}/anular`, { version, motivo });
  }

  liquidar(id: number): Observable<Expediente> {
    return this.post(`${this.root}/${id}/liquidar`, {});
  }
}
