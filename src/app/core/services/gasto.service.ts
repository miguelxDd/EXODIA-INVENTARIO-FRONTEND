import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type {
  AnticipoGasto, Comprobante, DineroGasto, EstadoAnticipo, EstadoRendicion, FormaPago, PaginaDinero, Rendicion,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class GastoService extends BaseApiService {
  anticipos(estado: EstadoAnticipo | null, pagina: number, tamano: number): Observable<PaginaDinero<AnticipoGasto>> {
    return this.get(`${API.GASTOS}/anticipos`, { estado: estado ?? undefined, pagina, tamano });
  }

  anticipo(id: number): Observable<AnticipoGasto> {
    return this.get(`${API.GASTOS}/anticipos/${id}`);
  }

  pedirAnticipo(body: { empleadoId: number | null; sucursalId: number | null; importe: number; motivo: string }, key: string):
    Observable<AnticipoGasto> {
    return this.postCommand(`${API.GASTOS}/anticipos`, body, key);
  }

  decidirAnticipo(id: number, version: number, aprobar: boolean, motivo: string | null): Observable<AnticipoGasto> {
    return this.post(`${API.GASTOS}/anticipos/${id}/decision`, { version, aprobar, motivo });
  }

  anularAnticipo(id: number, version: number, motivo: string): Observable<AnticipoGasto> {
    return this.post(`${API.GASTOS}/anticipos/${id}/anular`, { version, motivo });
  }

  entregarAnticipo(id: number, body: DineroGasto): Observable<AnticipoGasto> {
    return this.post(`${API.GASTOS}/anticipos/${id}/entrega`, body);
  }

  devolverAnticipo(id: number, body: { importe: number; formaPago: FormaPago; cuentaFinancieraId: number }, key: string):
    Observable<AnticipoGasto> {
    return this.postCommand(`${API.GASTOS}/anticipos/${id}/devoluciones`, body, key);
  }

  rendiciones(estado: EstadoRendicion | null, pagina: number, tamano: number): Observable<PaginaDinero<Rendicion>> {
    return this.get(`${API.GASTOS}/rendiciones`, { estado: estado ?? undefined, pagina, tamano });
  }

  rendicion(id: number): Observable<Rendicion> {
    return this.get(`${API.GASTOS}/rendiciones/${id}`);
  }

  rendir(body: { empleadoId: number | null; sucursalId: number | null; anticipoId: number | null; descripcion: string;
    comprobantes: Comprobante[] }, key: string): Observable<Rendicion> {
    return this.postCommand(`${API.GASTOS}/rendiciones`, body, key);
  }

  decidirRendicion(id: number, version: number, aprobar: boolean, motivo: string | null): Observable<Rendicion> {
    return this.post(`${API.GASTOS}/rendiciones/${id}/decision`, { version, aprobar, motivo });
  }

  anularRendicion(id: number, version: number, motivo: string): Observable<Rendicion> {
    return this.post(`${API.GASTOS}/rendiciones/${id}/anular`, { version, motivo });
  }

  reembolsar(id: number, body: DineroGasto): Observable<Rendicion> {
    return this.post(`${API.GASTOS}/rendiciones/${id}/reembolso`, body);
  }
}
