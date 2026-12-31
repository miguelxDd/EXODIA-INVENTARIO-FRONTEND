import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import {
  AgrupacionRentabilidad, ConfiguracionReparto, CostoDestino, DesviacionCosto, PaginaCostos, RegistrarCosto, Rentabilidad,
  Sincronizacion,
} from '@core/models/costos.model';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class CostoService extends BaseApiService {
  configuracionReparto(): Observable<ConfiguracionReparto> {
    return this.get<ConfiguracionReparto>(`${API.COSTOS_DESTINO}/configuracion`);
  }

  configurarReparto(datos: Pick<ConfiguracionReparto, 'base' | 'porTipo'>): Observable<ConfiguracionReparto> {
    return this.put<ConfiguracionReparto>(`${API.COSTOS_DESTINO}/configuracion`, datos);
  }

  listar(pagina: number, tamano: number): Observable<PaginaCostos> {
    return this.get<PaginaCostos>(API.COSTOS_DESTINO, { pagina, tamano });
  }

  obtener(id: number): Observable<CostoDestino> {
    return this.get<CostoDestino>(`${API.COSTOS_DESTINO}/${id}`);
  }

  registrar(datos: RegistrarCosto, key: string): Observable<CostoDestino> {
    return this.postCommand<CostoDestino>(API.COSTOS_DESTINO, datos, key);
  }

  aplicar(id: number): Observable<CostoDestino> {
    return this.post<CostoDestino>(`${API.COSTOS_DESTINO}/${id}/aplicar`, {});
  }

  revertir(id: number, motivo: string): Observable<CostoDestino> {
    return this.post<CostoDestino>(`${API.COSTOS_DESTINO}/${id}/revertir`, { motivo });
  }

  anular(id: number): Observable<CostoDestino> {
    return this.post<CostoDestino>(`${API.COSTOS_DESTINO}/${id}/anular`, {});
  }

  sincronizar(desde: string, hasta: string): Observable<Sincronizacion> {
    return this.post<Sincronizacion>(`${API.RENTABILIDAD}/sincronizar`, { desde, hasta });
  }

  rentabilidad(agrupar: AgrupacionRentabilidad, desde: string, hasta: string, sucursalId: number | null): Observable<Rentabilidad> {
    return this.get<Rentabilidad>(API.RENTABILIDAD, { agrupar, desde, hasta, sucursalId: sucursalId ?? undefined });
  }

  desviaciones(desde: string, hasta: string): Observable<DesviacionCosto[]> {
    return this.get<DesviacionCosto[]>(API.DESVIACIONES_COSTO, { desde, hasta });
  }

  fijarEstandar(datos: { productoId: number; vigenteDesde: string; costo: number }): Observable<void> {
    return this.post<void>(API.COSTOS_ESTANDAR, datos);
  }
}
