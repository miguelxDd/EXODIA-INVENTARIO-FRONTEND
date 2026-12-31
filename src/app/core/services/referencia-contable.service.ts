import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { CuentaContable, DimensionContable, LibroContable, MayorContable } from '@core/models/referencia-contable.model';
import { BaseApiService } from './base-api.service';

/** Read-only Accounting references used to pick accounts, books and dimensions by code and name. */
@Injectable({ providedIn: 'root' })
export class ReferenciaContableService extends BaseApiService {
  cuentas(): Observable<CuentaContable[]> {
    return this.get<CuentaContable[]>(API.REF_CUENTAS_CONTABLES);
  }

  libros(): Observable<LibroContable[]> {
    return this.get<LibroContable[]>(API.REF_LIBROS);
  }

  centrosCosto(): Observable<DimensionContable[]> {
    return this.get<DimensionContable[]>(API.REF_CENTROS_COSTO);
  }

  proyectos(): Observable<DimensionContable[]> {
    return this.get<DimensionContable[]>(API.REF_PROYECTOS);
  }

  mayor(libroId: number, cuentaId: number, desde: string, hasta: string): Observable<MayorContable> {
    return this.get<MayorContable>(API.REF_MAYOR, { libroId, cuentaId, desde, hasta, tamano: 100 });
  }
}
