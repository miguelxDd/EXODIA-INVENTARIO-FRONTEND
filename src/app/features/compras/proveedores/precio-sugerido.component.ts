import { formatCurrency } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { PROVEEDOR_UI } from '@core/constants';
import { ProveedorComercialService, SessionService } from '@core/services';

/** The supplier's list price for an order line: proposed, never imposed. */
@Component({
  selector: 'app-precio-sugerido',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    @if (offer(); as price) {
      <small role="status">{{ text() }}</small>
      <p-button type="button" [label]="ui.USE_SUGGESTED" [link]="true" size="small" [ariaLabel]="ui.USE_SUGGESTED + ': ' + text()"
        (onClick)="use.emit(price.precio)" />
    }
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
    small { color: var(--p-text-muted-color); }
  `,
})
export class PrecioSugeridoComponent {
  private readonly api = inject(ProveedorComercialService);
  private readonly allowed = inject(SessionService).can('compras.proveedor.consultar');

  readonly ui = PROVEEDOR_UI;
  readonly supplierId = input<number | null>(null);
  readonly productId = input<number | null>(null);
  readonly unitId = input<number | null>(null);
  readonly presentationId = input<number | null>(null);
  readonly quantity = input<number | null>(null);
  readonly date = input<string | null>(null);
  readonly current = input<number | null>(null);
  readonly use = output<number>();

  private readonly query = computed(() => {
    const supplier = this.supplierId();
    const product = this.productId();
    if (!this.allowed || supplier === null || product === null) return '';
    const unit = this.unitId();
    const presentation = this.presentationId();
    const quantity = this.quantity();
    const date = this.date();
    return JSON.stringify([supplier, {
      productoId: product,
      ...(presentation !== null ? { presentacionId: presentation } : unit !== null ? { unidadId: unit } : {}),
      ...(quantity ? { cantidad: quantity } : {}),
      ...(date ? { fecha: date } : {}),
    }]);
  });

  private readonly found = toSignal(toObservable(this.query).pipe(
    distinctUntilChanged(),
    debounceTime(300),
    switchMap(query => {
      if (!query) return of(null);
      const [supplier, filter] = JSON.parse(query);
      // Only a hint: without it the price is typed as always.
      return this.api.sugerido(supplier, filter).pipe(catchError(() => of(null)));
    }),
  ), { initialValue: null });

  readonly offer = computed(() => {
    const price = this.found();
    return price && price.precio !== this.current() ? price : null;
  });
  readonly text = computed(() => {
    const price = this.offer();
    return price ? this.ui.SUGGESTED(formatCurrency(price.precio, 'en-US', '$', price.moneda, '1.2-6'), price.referencia) : '';
  });
}
