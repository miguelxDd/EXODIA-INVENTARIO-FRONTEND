import { SCAN_UI } from '@core/constants/scan.constants';
import type { ScanFeedback } from '@core/models';
import type { Gs1Data } from './gs1';

// «Lote A12 · vence 31/12/2027»
export function gs1Summary(data: Gs1Data | undefined): string {
  if (!data) return '';
  const { batch, expiry, quantity, serial } = data;
  return [
    batch === undefined ? '' : SCAN_UI.GS1.BATCH(batch),
    expiry === undefined ? '' : SCAN_UI.GS1.EXPIRY(expiry.split('-').reverse().join('/')),
    quantity === undefined ? '' : SCAN_UI.GS1.QUANTITY(quantity),
    serial === undefined ? '' : SCAN_UI.GS1.SERIAL(serial),
  ].filter(Boolean).join(' · ');
}

export function withSummary(feedback: ScanFeedback, summary: string): ScanFeedback {
  return summary ? { ...feedback, text: `${feedback.text} ${summary}.` } : feedback;
}
