import { Injectable, inject } from '@angular/core';
import { SessionService } from '@core/services';

export interface ConfirmacionPendiente {
  key: string;
  retryOnReturn: boolean;
}

/** Confirmations blocked by credit that survive the trip to Finanzas, in memory only. */
@Injectable({ providedIn: 'root' })
export class CreditoPendienteService {
  private readonly session = inject(SessionService);
  private readonly entries = new Map<string, ConfirmacionPendiente>();

  get(saleId: number): ConfirmacionPendiente | undefined { return this.entries.get(this.id(saleId)); }

  keep(saleId: number, key: string): void { this.entries.set(this.id(saleId), { key, retryOnReturn: false }); }

  drop(saleId: number): void { this.entries.delete(this.id(saleId)); }

  private id(saleId: number): string { return `${this.session.companyId()}:${saleId}`; }
}
