import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { SCAN_UI } from '@core/constants';
import { ScanDestination } from '@core/models';
import { SessionService } from '../session.service';
import { ScanResolver } from './scan-resolver';

const PURCHASE_ORDER_PATTERN = /^OC-\d{3,}$/i;
// With numbering per branch the number carries the branch code in front.
const SALE_PATTERN = /^(S\d+-)?VE-\d{3,}$/i;
const GENERATION_CODE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The QR printed on a DTE points to the MH query page with the generation code in `codGen`.
export function extractGenerationCode(text: string): string | null {
  const direct = text.trim();
  if (GENERATION_CODE_PATTERN.test(direct)) return direct.toUpperCase();
  try {
    const code = new URL(direct).searchParams.get('codGen')?.trim() ?? '';
    return GENERATION_CODE_PATTERN.test(code) ? code.toUpperCase() : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class PurchaseOrderCodeResolver implements ScanResolver {
  private readonly session = inject(SessionService);

  isAvailable(): boolean { return this.session.can('compras.orden.consultar'); }

  resolve(code: string): Observable<ScanDestination | null> {
    const number = code.trim().toUpperCase();
    return of(PURCHASE_ORDER_PATTERN.test(number)
      ? { commands: ['/compras', 'ordenes'], queryParams: { numero: number }, label: SCAN_UI.DESTINATIONS.PURCHASE_ORDER(number) }
      : null);
  }
}

@Injectable({ providedIn: 'root' })
export class SaleCodeResolver implements ScanResolver {
  private readonly session = inject(SessionService);

  isAvailable(): boolean { return this.session.can('ventas.venta.consultar'); }

  resolve(code: string): Observable<ScanDestination | null> {
    const number = code.trim().toUpperCase();
    return of(SALE_PATTERN.test(number)
      ? { commands: ['/ventas', 'ventas'], queryParams: { numero: number }, label: SCAN_UI.DESTINATIONS.SALE(number) }
      : null);
  }
}

@Injectable({ providedIn: 'root' })
export class DteCodeResolver implements ScanResolver {
  private readonly session = inject(SessionService);

  isAvailable(): boolean { return this.session.can('facturacion.dte.listar'); }

  resolve(code: string): Observable<ScanDestination | null> {
    const generationCode = extractGenerationCode(code);
    return of(generationCode
      ? { commands: ['/facturacion', 'documentos'], queryParams: { codigo: generationCode }, label: SCAN_UI.DESTINATIONS.DTE }
      : null);
  }
}
