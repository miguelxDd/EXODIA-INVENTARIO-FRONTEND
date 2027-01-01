import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type { EmpresaRequest, EmpresaResponse } from '@core/models';
import type { PuestaEnMarcha } from '@core/models/tenant.model';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class EmpresaService extends BaseApiService {
  getById(id: number): Observable<EmpresaResponse> {
    return this.get<EmpresaResponse>(`${API.EMPRESAS}/${id}`);
  }

  setupChecklist(): Observable<PuestaEnMarcha> {
    return this.get<PuestaEnMarcha>(API.PUESTA_EN_MARCHA);
  }

  update(id: number, request: EmpresaRequest): Observable<EmpresaResponse> {
    return this.put<EmpresaResponse>(`${API.EMPRESAS}/${id}`, request);
  }
}
