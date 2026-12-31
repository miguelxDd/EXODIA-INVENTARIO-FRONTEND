import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import {
  Activo, CategoriaActivo, CorridaDepreciacion, Depreciacion, FiltroActivos, MovimientoActivo, PaginaResponse, PoliticaActivos,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ActivosService extends BaseApiService {
  private readonly root = API.ACTIVOS;

  listar(filtro: FiltroActivos): Observable<PaginaResponse<Activo>> {
    return this.get(`${this.root}/activos`, { ...filtro });
  }

  obtener(id: number): Observable<Activo> {
    return this.get(`${this.root}/activos/${id}`);
  }

  historial(id: number): Observable<MovimientoActivo[]> {
    return this.get(`${this.root}/activos/${id}/historial`);
  }

  depreciacionesDe(id: number): Observable<Depreciacion[]> {
    return this.get(`${this.root}/activos/${id}/depreciaciones`);
  }

  registrar(data: object, key: string): Observable<Activo> {
    return this.postCommand(`${this.root}/activos`, data, key);
  }

  comando(id: number, accion: 'mejoras' | 'traslados' | 'revaluaciones' | 'deterioros' | 'bajas', data: object): Observable<Activo> {
    return this.post(`${this.root}/activos/${id}/${accion}`, data);
  }

  categorias(): Observable<CategoriaActivo[]> {
    return this.get(`${this.root}/categorias-activos`);
  }

  crearCategoria(data: object): Observable<CategoriaActivo> {
    return this.post(`${this.root}/categorias-activos`, data);
  }

  actualizarCategoria(id: number, data: object): Observable<CategoriaActivo> {
    return this.put(`${this.root}/categorias-activos/${id}`, data);
  }

  politica(): Observable<PoliticaActivos> {
    return this.get(`${this.root}/politica-activos`);
  }

  guardarPolitica(data: PoliticaActivos): Observable<PoliticaActivos> {
    return this.put(`${this.root}/politica-activos`, data);
  }

  depreciar(periodo: string): Observable<CorridaDepreciacion> {
    return this.post(`${this.root}/depreciaciones`, { periodo });
  }

  depreciacionesDelPeriodo(periodo: string): Observable<Depreciacion[]> {
    return this.get(`${this.root}/depreciaciones/${periodo}`);
  }
}
