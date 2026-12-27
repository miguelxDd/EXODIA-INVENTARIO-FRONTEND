import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { BaseApiService } from './base-api.service';

export interface InventoryCodeSettings {
  qrComoEnlace: boolean;
  prefijoGs1: string | null;
}

@Injectable({ providedIn: 'root' })
export class InventorySettingsService extends BaseApiService {
  codeSettings(): Observable<InventoryCodeSettings> {
    return this.get<InventoryCodeSettings>(API.CONFIG_EMPRESA);
  }

  setQrAsLink(qrComoEnlace: boolean): Observable<InventoryCodeSettings> {
    return this.patch<InventoryCodeSettings>(API.CONFIG_EMPRESA, { qrComoEnlace });
  }
}
