import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { PoliticaTributaria } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class PoliticaTributariaService extends BaseApiService {
  obtener(): Observable<PoliticaTributaria> {
    return this.get<PoliticaTributaria>(API.POLITICA_TRIBUTARIA);
  }

  guardar(request: PoliticaTributaria): Observable<PoliticaTributaria> {
    return this.put<PoliticaTributaria>(API.POLITICA_TRIBUTARIA, request);
  }
}
