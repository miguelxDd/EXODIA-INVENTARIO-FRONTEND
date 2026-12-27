import { Injectable, signal } from '@angular/core';
import { LecturaGs1, parseGs1 } from '@core/utils/gs1';

export const GS_SUBSTITUTES: readonly string[] = ['#', '$', '@', '[', '\\', '^', '`', '{', '|', '}', '~'];

// The company's reader settings. Without dependencies so any lookup can use it.
@Injectable({ providedIn: 'root' })
export class ReaderPreferencesService {
  private readonly current = signal<string | null>(null);

  useSubstitute(value: string | null | undefined): void {
    this.current.set(value && GS_SUBSTITUTES.includes(value) ? value : null);
  }

  parse(raw: string): LecturaGs1 | null {
    return parseGs1(raw, this.current());
  }

  // The code to look a product up with: the GTIN of a GS1 reading, or the reading itself.
  productCode(raw: string): string {
    return this.parse(raw)?.gtin ?? raw;
  }
}
