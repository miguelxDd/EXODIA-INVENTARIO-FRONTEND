import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ConfiguracionVentas, NumeracionVentas, Promocion, PromocionRequest, PromocionesFiltros, SimulacionPromocion,
  SimulacionPromocionRequest, VentasPagina,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class PromocionService extends BaseApiService {
  private readonly path = `${API.VENTAS}/promociones`;

  listar(filtros: PromocionesFiltros = {}): Observable<VentasPagina<Promocion>> {
    return this.get<VentasPagina<Promocion>>(this.path, {
      activa: filtros.activa ?? undefined,
      tipo: filtros.tipo ?? undefined,
      q: filtros.q?.trim() || undefined,
      pagina: filtros.pagina ?? 0,
      tamano: filtros.tamano ?? 20,
    });
  }

  obtener(id: number): Observable<Promocion> {
    return this.get<Promocion>(`${this.path}/${id}`);
  }

  crear(request: PromocionRequest, idempotencyKey: string): Observable<Promocion> {
    return this.postCommand<Promocion>(this.path, request, idempotencyKey);
  }

  actualizar(id: number, version: number, request: PromocionRequest): Observable<Promocion> {
    return this.put<Promocion>(`${this.path}/${id}`, request, { version });
  }

  cambiarEstado(id: number, version: number, activa: boolean): Observable<Promocion> {
    return this.patch<Promocion>(`${this.path}/${id}/estado`, { activa, version });
  }

  simular(request: SimulacionPromocionRequest): Observable<SimulacionPromocion> {
    return this.post<SimulacionPromocion>(`${this.path}/simular`, request);
  }

  configuracion(): Observable<ConfiguracionVentas> {
    return this.get<ConfiguracionVentas>(`${API.VENTAS}/configuracion`);
  }

  guardarConfiguracion(
    descuentoMaximo: number | null, diasReserva: number, numeracion: NumeracionVentas, diasVigenciaCotizacion?: number | null,
  ): Observable<ConfiguracionVentas> {
    return this.put<ConfiguracionVentas>(`${API.VENTAS}/configuracion`, {
      descuentoMaximo, diasReserva, numeracion, ...(diasVigenciaCotizacion ? { diasVigenciaCotizacion } : {}),
    });
  }
}
