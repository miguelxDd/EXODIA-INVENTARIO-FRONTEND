import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { BaseApiService } from './base-api.service';

export interface InventoryCodeSettings {
  qrComoEnlace: boolean;
  prefijoGs1: string | null;
}

export type ExitPolicy = 'FEFO' | 'FIFO' | 'MANUAL';

export type AdjustmentApproval = 'NUNCA' | 'SIEMPRE' | 'SOBRE_UMBRAL';

export interface InventorySettings extends InventoryCodeSettings {
  politicaSalida: ExitPolicy;
  venderVencidos: boolean;
  reusarCodigo: boolean;
  reservarTraslados: boolean;
  expiracionReservaHoras: number;
  diasAlertaVencimiento: number;
  diasAlertaCritica: number;
  barcodePrefijo: string;
  barcodeLongitudPadding: number;
  ajusteAprobacion: AdjustmentApproval;
  ajusteUmbralUnidades: number | null;
  ajusteUmbralValor: number | null;
  /** Informative: only the weighted average exists. */
  metodoCosto?: string;
  modificadoEn?: string | null;
}

/** Only the fields present are changed. */
export type InventorySettingsChange = Partial<Omit<InventorySettings, 'prefijoGs1' | 'metodoCosto' | 'modificadoEn'>>;

@Injectable({ providedIn: 'root' })
export class InventorySettingsService extends BaseApiService {
  codeSettings(): Observable<InventoryCodeSettings> {
    return this.get<InventoryCodeSettings>(API.CONFIG_EMPRESA);
  }

  setQrAsLink(qrComoEnlace: boolean): Observable<InventoryCodeSettings> {
    return this.patch<InventoryCodeSettings>(API.CONFIG_EMPRESA, { qrComoEnlace });
  }

  settings(): Observable<InventorySettings> {
    return this.get<InventorySettings>(API.CONFIG_EMPRESA);
  }

  update(change: InventorySettingsChange): Observable<InventorySettings> {
    return this.patch<InventorySettings>(API.CONFIG_EMPRESA, change);
  }
}
