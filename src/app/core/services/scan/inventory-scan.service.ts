import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { InventoryScanResponse } from '@core/models';
import { BaseApiService } from '../base-api.service';

@Injectable({ providedIn: 'root' })
export class InventoryScanService extends BaseApiService {
  read(code: string): Observable<InventoryScanResponse> {
    return this.get<InventoryScanResponse>(API.LECTURAS, { codigo: code });
  }
}
