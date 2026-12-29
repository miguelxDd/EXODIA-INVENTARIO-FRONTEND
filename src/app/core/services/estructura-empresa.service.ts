import { Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { API } from '@core/constants';
import type {
  CambioEstadoRequest, DatosPuntoVenta, DatosSucursal, HistorialFiltros, HistorialItem, PaginaResponse,
  PuntoVenta, Sucursal,
} from '@core/models';
import { BaseApiService } from './base-api.service';

/** Branches, registers and their change history (Configuración). */
@Injectable({ providedIn: 'root' })
export class EstructuraEmpresaService extends BaseApiService {
  private readonly changes = signal(0);
  /** Moves with every branch created, activated or deactivated, for whoever lists them. */
  readonly revision = this.changes.asReadonly();

  // Without the permission to manage branches each one brings only id, code, name, state and registers.
  list(includeInactive: boolean): Observable<Sucursal[]> {
    return this.get<Sucursal[]>(API.SUCURSALES, { incluirInactivas: includeInactive, conCajas: true });
  }

  getBranch(id: number): Observable<Sucursal> {
    return this.get<Sucursal>(`${API.SUCURSALES}/${id}`);
  }

  createBranch(data: DatosSucursal, key: string): Observable<Sucursal> {
    return this.postCommand<Sucursal>(API.SUCURSALES, data, key).pipe(tap(() => this.changed()));
  }

  updateBranch(id: number, data: DatosSucursal & { version: number }): Observable<Sucursal> {
    return this.put<Sucursal>(`${API.SUCURSALES}/${id}`, data);
  }

  setBranchActive(id: number, active: boolean, change: CambioEstadoRequest): Observable<Sucursal> {
    return this.post<Sucursal>(`${API.SUCURSALES}/${id}/${active ? 'activar' : 'desactivar'}`, change)
      .pipe(tap(() => this.changed()));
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

  private changed(): void {
    this.changes.update(value => value + 1);
  }

  history(filters: HistorialFiltros): Observable<PaginaResponse<HistorialItem>> {
    return this.getPaginated<HistorialItem>(API.CONFIG_HISTORIAL, { ...filters });
  }
}
