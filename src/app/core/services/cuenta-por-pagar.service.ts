import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { Cuenta, ComprasPagina, CuentaResumen, FiltroCuentas, SaldosPorProveedor } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class CuentaPorPagarService extends BaseApiService {
  listar(filtro: FiltroCuentas, pagina: number, tamano: number): Observable<ComprasPagina<CuentaResumen>> {
    return this.get<ComprasPagina<CuentaResumen>>(API.CUENTAS_POR_PAGAR, { ...filtro, pagina, tamano });
  }

  saldos(): Observable<SaldosPorProveedor> {
    return this.get<SaldosPorProveedor>(`${API.CUENTAS_POR_PAGAR}/proveedores`);
  }

  obtener(id: number): Observable<Cuenta> {
    return this.get<Cuenta>(`${API.CUENTAS_POR_PAGAR}/${id}`);
  }

  retener(id: number, version: number, motivo: string): Observable<Cuenta> {
    return this.post<Cuenta>(`${API.CUENTAS_POR_PAGAR}/${id}/retener`, { version, motivo });
  }

  liberar(id: number, version: number): Observable<Cuenta> {
    return this.post<Cuenta>(`${API.CUENTAS_POR_PAGAR}/${id}/liberar`, { version });
  }
}
