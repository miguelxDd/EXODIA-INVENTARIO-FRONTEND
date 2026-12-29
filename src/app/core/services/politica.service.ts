import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import type { PoliticaRequest, PoliticaResponse } from '@core/models/cuenta.model';
import { BaseApiService } from './base-api.service';

const POLICY_PATH = '/api/v1/accesos/politicas';

@Injectable({ providedIn: 'root' })
export class PoliticaService extends BaseApiService {
  policy(): Observable<PoliticaResponse> {
    return this.get<PoliticaResponse>(POLICY_PATH);
  }

  savePolicy(request: PoliticaRequest, version: number): Observable<PoliticaResponse> {
    return this.put<PoliticaResponse>(POLICY_PATH, request, { version });
  }
}
