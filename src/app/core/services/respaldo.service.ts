import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { AdjuntarDocumentoRequest } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class RespaldoService extends BaseApiService {
  adjuntar(request: AdjuntarDocumentoRequest): Observable<void> {
    return this.post<void>(API.REGISTRO_CONTROL_DOCUMENTOS, request);
  }
}
