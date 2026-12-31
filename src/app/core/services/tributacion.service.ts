import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { LibroFiscal, LibroIva, Liquidacion, PoliticaFiscal, PoliticaFiscalRequest } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class TributacionService extends BaseApiService {
  private readonly root = API.TRIBUTACION;

  politicas(): Observable<PoliticaFiscal[]> {
    return this.get(`${this.root}/politicas`);
  }

  crearPolitica(data: PoliticaFiscalRequest, key: string): Observable<PoliticaFiscal[]> {
    return this.postCommand(`${this.root}/politicas`, data, key);
  }

  validarPolitica(id: number): Observable<PoliticaFiscal> {
    return this.post(`${this.root}/politicas/${id}/validar`, {});
  }

  libro(libro: LibroIva, periodo: string, liquidacionId?: number): Observable<LibroFiscal> {
    return this.get(`${this.root}/libros/${libro}`, { periodo, liquidacionId });
  }

  sincronizar(periodo: string): Observable<number> {
    return this.post(`${this.root}/documentos/sincronizar`, { periodo });
  }

  liquidaciones(): Observable<Liquidacion[]> {
    return this.get(`${this.root}/liquidaciones`);
  }

  liquidacion(id: number): Observable<Liquidacion> {
    return this.get(`${this.root}/liquidaciones/${id}`);
  }

  calcular(periodo: string): Observable<Liquidacion> {
    return this.post(`${this.root}/liquidaciones/calcular`, { periodo });
  }

  aprobar(id: number): Observable<Liquidacion> {
    return this.post(`${this.root}/liquidaciones/${id}/aprobar`, {});
  }

  rectificar(id: number, motivo: string): Observable<Liquidacion> {
    return this.post(`${this.root}/liquidaciones/${id}/rectificar`, { motivo });
  }

  registrarPresentacion(id: number, referencia: string, fecha: string): Observable<Liquidacion> {
    return this.post(`${this.root}/liquidaciones/${id}/registrar-presentacion`, { referencia, fecha });
  }
}
