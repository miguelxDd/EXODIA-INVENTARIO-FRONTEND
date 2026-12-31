import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import {
  Comparativo, CrearEscenario, Escenario, Proyeccion, Rubro, Supuesto, VersionEscenario,
} from '@core/models/planificacion.model';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class PlanificacionService extends BaseApiService {
  private readonly escenarios = `${API.PLANIFICACION}/escenarios`;
  private readonly versiones = `${API.PLANIFICACION}/versiones`;

  listar(): Observable<Escenario[]> {
    return this.get<Escenario[]>(this.escenarios);
  }

  obtener(id: number): Observable<Escenario> {
    return this.get<Escenario>(`${this.escenarios}/${id}`);
  }

  crear(datos: CrearEscenario, key: string): Observable<Escenario> {
    return this.postCommand<Escenario>(this.escenarios, datos, key);
  }

  nuevaVersion(id: number, key: string): Observable<VersionEscenario> {
    return this.postCommand<VersionEscenario>(`${this.escenarios}/${id}/versiones`, {}, key);
  }

  guardarSupuestos(versionId: number, supuestos: Supuesto[], nota: string | null): Observable<VersionEscenario> {
    return this.put<VersionEscenario>(`${this.versiones}/${versionId}/supuestos`, { supuestos, nota });
  }

  calcular(versionId: number): Observable<Proyeccion> {
    return this.post<Proyeccion>(`${this.versiones}/${versionId}/calcular`, {});
  }

  proyeccion(versionId: number): Observable<Proyeccion> {
    return this.get<Proyeccion>(`${this.versiones}/${versionId}/proyeccion`);
  }

  comparativo(versionId: number, mes: string): Observable<Comparativo> {
    return this.get<Comparativo>(`${this.versiones}/${versionId}/comparativo`, { mes });
  }

  aprobar(versionId: number): Observable<VersionEscenario> {
    return this.post<VersionEscenario>(`${this.versiones}/${versionId}/aprobar`, {});
  }

  rubros(): Observable<Record<string, Rubro>> {
    return this.get<Record<string, Rubro>>(`${API.PLANIFICACION}/rubros`);
  }

  guardarRubros(reglas: { prefijo: string; rubro: Rubro }[]): Observable<Record<string, Rubro>> {
    return this.put<Record<string, Rubro>>(`${API.PLANIFICACION}/rubros`, reglas);
  }
}
