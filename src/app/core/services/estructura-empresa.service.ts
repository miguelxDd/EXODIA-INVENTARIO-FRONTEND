import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type {
  CambioEstadoRequest, DatosPuntoVenta, DatosSucursal, HistorialFiltros, HistorialItem, PaginaResponse,
  PuntoVenta, Sucursal,
} from '@core/models';
import { BaseApiService } from './base-api.service';

/** Branches, registers and their change history (Configuración). */
@Injectable({ providedIn: 'root' })
export class EstructuraEmpresaService extends BaseApiService {
  list(includeInactive: boolean): Observable<Sucursal[]> {
    return this.get<Sucursal[]>(API.SUCURSALES, { incluirInactivas: includeInactive });
  }

  getBranch(id: number): Observable<Sucursal> {
    return this.get<Sucursal>(`${API.SUCURSALES}/${id}`);
  }

  createBranch(data: DatosSucursal, key: string): Observable<Sucursal> {
    return this.postCommand<Sucursal>(API.SUCURSALES, data, key);
  }

  updateBranch(id: number, data: DatosSucursal & { version: number }): Observable<Sucursal> {
    return this.put<Sucursal>(`${API.SUCURSALES}/${id}`, data);
  }

  setBranchActive(id: number, active: boolean, change: CambioEstadoRequest): Observable<Sucursal> {
    return this.post<Sucursal>(`${API.SUCURSALES}/${id}/${active ? 'activar' : 'desactivar'}`, change);
  }

  createRegister(branchId: number, data: DatosPuntoVenta, key: string): Observable<PuntoVenta> {
    return this.postCommand<PuntoVenta>(`${API.SUCURSALES}/${branchId}/puntos-venta`, data, key);
  }

  updateRegister(id: number, data: DatosPuntoVenta & { version: number }): Observable<PuntoVenta> {
    return this.put<PuntoVenta>(`${API.PUNTOS_VENTA}/${id}`, data);
  }

  setRegisterActive(id: number, active: boolean, change: CambioEstadoRequest): Observable<PuntoVenta> {
    return this.post<PuntoVenta>(`${API.PUNTOS_VENTA}/${id}/${active ? 'activar' : 'desactivar'}`, change);
  }

  history(filters: HistorialFiltros): Observable<PaginaResponse<HistorialItem>> {
    return this.getPaginated<HistorialItem>(API.CONFIG_HISTORIAL, { ...filters });
  }
}
