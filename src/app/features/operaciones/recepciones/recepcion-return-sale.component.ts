import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { Subject, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { SalidaVenta, VentaResumen } from '@core/models';
import { SalidaVentaService, SessionService, VentaService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';

export interface ReturnedSale {
  /** Null when the choice is cleared. */
  sale: VentaResumen | null;
  issued: SalidaVenta | null;
}

/** Optional sale a return comes from: it limits what may come back and fills the lines. */
@Component({
  selector: 'app-recepcion-return-sale',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MessageModule, SelectModule, TerceroLabelComponent],
  template: `
    @if (!allowed) {
      <p-message severity="info" [text]="ui.RETURN_NO_SALES_ACCESS" />
    } @else {
      <label for="rec-venta">{{ ui.RETURN_SALE }}</label>
      <p-select inputId="rec-venta" [formControl]="sale" [options]="options()" optionLabel="label" optionValue="id" [filter]="true"
        filterBy="label" [showClear]="true" [loading]="loading()" [placeholder]="ui.RETURN_SALE_PLACEHOLDER"
        [emptyMessage]="ui.RETURN_SALE_EMPTY" appendTo="body" />
      @if (customerId(); as id) { <small class="field-hint">{{ ui.CUSTOMER }}: <app-tercero-label [id]="id" /></small> }
      @if (error()) { <p-message severity="error" [text]="error()!" /> }
    }
  `,
  styles: `:host { display: flex; flex-direction: column; gap: 0.3rem; }`,
})
export class RecepcionReturnSaleComponent implements OnInit {
  private readonly sales = inject(VentaService);
  private readonly issues = inject(SalidaVentaService);
  private readonly destroyRef = inject(DestroyRef);

  readonly chosen = output<ReturnedSale>();

  readonly ui = INVENTARIO_UI.RECEPCIONES;
  private readonly session = inject(SessionService);
  readonly allowed = this.session.can('ventas.venta.consultar');
  readonly sale = new FormControl<number | null>(null);
  readonly options = signal<{ id: number; label: string; sale: VentaResumen }[]>([]);
  readonly customerId = signal<number | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private readonly choices = new Subject<number | null>();

  ngOnInit(): void {
    if (!this.allowed) return;
    this.choices.pipe(
      switchMap(id => {
        const option = this.options().find(o => o.id === id);
        this.customerId.set(option?.sale.clienteId ?? null);
        this.error.set(null);
        if (!option) return of<ReturnedSale>({ sale: null, issued: null });
        if (!this.session.can('inventario.salida_venta.consultar')) return of<ReturnedSale>({ sale: option.sale, issued: null });
        return this.issues.consultar(option.id).pipe(
          map((issued): ReturnedSale => ({ sale: option.sale, issued })),
          catchError(err => {
            this.error.set(inventarioErrorMessage(err, this.ui.RETURN_ISSUE_ERROR));
            return of<ReturnedSale>({ sale: option.sale, issued: null });
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(result => this.chosen.emit(result));
    this.sale.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => this.choices.next(id));
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    forkJoin((['DESPACHADA', 'FACTURADA'] as const).map(estado => this.sales.listar({ estado, tamano: 100 })))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: pages => {
          this.options.set(pages.flatMap(page => page.contenido)
            .sort((a, b) => b.id - a.id)
            .map(sale => ({ id: sale.id, sale, label: `${sale.numero} · ${sale.fecha.slice(0, 10).split('-').reverse().join('/')}` })));
          this.loading.set(false);
        },
        error: err => {
          this.loading.set(false);
          this.error.set(inventarioErrorMessage(err, this.ui.RETURN_SALES_ERROR));
        },
      });
  }
}
