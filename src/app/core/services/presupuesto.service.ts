import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import {
  CompromisoPresupuesto, DisponiblePresupuesto, EjecucionPresupuesto, LineaPresupuesto, PasoVersion,
  PoliticaPresupuestaria, Presupuesto, VersionPresupuesto,
} from '@core/models/presupuestos.model';
import { BaseApiService } from './base-api.service';

export interface DisponibleFiltro {
  cuenta: string;
  periodo: string;
  centroCostoId?: number | null;
  proyectoId?: number | null;
  sucursalId?: number | null;
}

@Injectable({ providedIn: 'root' })
export class PresupuestoService extends BaseApiService {
  listar(): Observable<Presupuesto[]> {
    return this.get<Presupuesto[]>(API.PRESUPUESTOS);
  }

  obtener(id: number): Observable<Presupuesto> {
    return this.get<Presupuesto>(`${API.PRESUPUESTOS}/${id}`);
  }

  crear(datos: { codigo: string; nombre: string; ejercicio: number }, key: string): Observable<Presupuesto> {
    return this.postCommand<Presupuesto>(API.PRESUPUESTOS, datos, key);
  }

  nuevaVersion(id: number, datos: { nota: string | null; copiarDe: number | null }, key: string): Observable<VersionPresupuesto> {
    return this.postCommand<VersionPresupuesto>(`${API.PRESUPUESTOS}/${id}/versiones`, datos, key);
  }

  version(id: number): Observable<VersionPresupuesto> {
    return this.get<VersionPresupuesto>(`${API.PRESUPUESTOS}/versiones/${id}`);
  }

  guardarLineas(id: number, version: number, lineas: LineaPresupuesto[]): Observable<VersionPresupuesto> {
    return this.put<VersionPresupuesto>(`${API.PRESUPUESTOS}/versiones/${id}/lineas`, { version, lineas });
  }

  paso(id: number, paso: PasoVersion, version: number, motivo?: string): Observable<VersionPresupuesto> {
    return this.post<VersionPresupuesto>(`${API.PRESUPUESTOS}/versiones/${id}/${paso}`, { version, motivo });
  }

  ejecucion(id: number, vista: 'ejecucion' | 'desviaciones', periodo: string | null): Observable<EjecucionPresupuesto> {
    return this.get<EjecucionPresupuesto>(`${API.PRESUPUESTOS}/versiones/${id}/${vista}`, { periodo: periodo ?? undefined });
  }

  politica(): Observable<PoliticaPresupuestaria> {
    return this.get<PoliticaPresupuestaria>(API.PRESUPUESTO_POLITICA);
  }

  guardarPolitica(datos: PoliticaPresupuestaria): Observable<PoliticaPresupuestaria> {
    return this.put<PoliticaPresupuestaria>(API.PRESUPUESTO_POLITICA, datos);
  }

  disponible(filtro: DisponibleFiltro): Observable<DisponiblePresupuesto> {
    return this.get<DisponiblePresupuesto>(API.PRESUPUESTO_DISPONIBLE, {
      cuenta: filtro.cuenta, periodo: filtro.periodo,
      centroCostoId: filtro.centroCostoId ?? undefined,
      proyectoId: filtro.proyectoId ?? undefined,
      sucursalId: filtro.sucursalId ?? undefined,
    });
  }

  compromisos(periodo: string): Observable<CompromisoPresupuesto[]> {
    return this.get<CompromisoPresupuesto[]>(API.PRESUPUESTO_COMPROMISOS, { periodo });
  }
}
