import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import {
  ContratoPrestamo, CorridaDevengo, CuotaPrestamo, DevengoInteres, EstadoContrato, GarantiaPrestamo, PaginaResponse, PagoPrestamo,
  PorcionDeuda,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class FinanciamientoService extends BaseApiService {
  private readonly root = API.FINANCIAMIENTO;

  listar(page: number, size: number, estado?: EstadoContrato): Observable<PaginaResponse<ContratoPrestamo>> {
    return this.get(`${this.root}/contratos`, { estado, page, size });
  }

  obtener(id: number): Observable<ContratoPrestamo> {
    return this.get(`${this.root}/contratos/${id}`);
  }

  cronograma(id: number): Observable<CuotaPrestamo[]> {
    return this.get(`${this.root}/contratos/${id}/cronograma`);
  }

  pagos(id: number): Observable<PagoPrestamo[]> {
    return this.get(`${this.root}/contratos/${id}/pagos`);
  }

  devengos(id: number): Observable<DevengoInteres[]> {
    return this.get(`${this.root}/contratos/${id}/devengos`);
  }

  garantias(id: number): Observable<GarantiaPrestamo[]> {
    return this.get(`${this.root}/contratos/${id}/garantias`);
  }

  registrar(data: object, key: string): Observable<ContratoPrestamo> {
    return this.postCommand(`${this.root}/contratos`, data, key);
  }

  aprobar(id: number, version: number): Observable<ContratoPrestamo> {
    return this.post(`${this.root}/contratos/${id}/aprobar`, { version });
  }

  anular(id: number, version: number, motivo: string): Observable<ContratoPrestamo> {
    return this.post(`${this.root}/contratos/${id}/anular`, { version, motivo });
  }

  mover(id: number, accion: 'desembolso' | 'pagos' | 'pagos-anticipados', data: object, key: string): Observable<unknown> {
    return this.postCommand(`${this.root}/contratos/${id}/${accion}`, data, key);
  }

  agregarGarantia(id: number, data: object): Observable<GarantiaPrestamo[]> {
    return this.post(`${this.root}/contratos/${id}/garantias`, data);
  }

  devengar(periodo: string): Observable<CorridaDevengo> {
    return this.post(`${this.root}/devengos`, { periodo });
  }

  porciones(fecha: string): Observable<PorcionDeuda> {
    return this.get(`${this.root}/porciones`, { fecha });
  }
}
