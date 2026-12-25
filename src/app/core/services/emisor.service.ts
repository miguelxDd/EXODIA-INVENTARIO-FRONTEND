import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { CredencialMHRequest, EmisorRequest, EmisorResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class EmisorService extends BaseApiService {
  list(): Observable<EmisorResponse[]> {
    return this.get<EmisorResponse[]>(API.EMISORES);
  }

  create(request: EmisorRequest): Observable<EmisorResponse> {
    return this.post<EmisorResponse>(API.EMISORES, request);
  }

  update(id: number, request: EmisorRequest): Observable<EmisorResponse> {
    return this.put<EmisorResponse>(`${API.EMISORES}/${id}`, request);
  }

  registerCredentials(id: number, request: CredencialMHRequest): Observable<void> {
    return this.post<void>(`${API.EMISORES}/${id}/credenciales`, request);
  }
}
