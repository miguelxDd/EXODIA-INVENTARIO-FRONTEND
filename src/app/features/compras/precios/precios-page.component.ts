import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { Subject, catchError, merge, of, startWith, switchMap } from 'rxjs';
import { PRECIO_UI } from '@core/constants';
import { FuentePrecio, PrecioCompra } from '@core/models';
import { CotizacionService, SessionService } from '@core/services';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-precios-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, IsoDatePipe, FormsModule, ReactiveFormsModule, ButtonModule, InputNumberModule, MessageModule,
    TableModule, ProductoLabelComponent, ProductoPickerComponent, TerceroLabelComponent, TerceroPickerComponent,
    RequiereDirective],
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>

    <section class="surface-panel">
      <div class="filters">
        <div class="field"><label for="pr-producto">{{ ui.PRODUCT }}</label>
          <app-producto-picker [formControl]="product" inputId="pr-producto" />
        </div>
        <div class="field"><label for="pr-proveedor">{{ ui.SUPPLIER }}</label>
          <app-tercero-picker [formControl]="supplier" partyRole="PROVEEDOR" inputId="pr-proveedor" />
        </div>
        <form class="tolerance" *appRequiere="'compras.politica.gestionar'" (ngSubmit)="save()">
          <label class="field">{{ ui.TOLERANCE }}
            <p-inputNumber name="tolerancia" [min]="0" [max]="1000" [maxFractionDigits]="2" [(ngModel)]="tolerance" />
          </label>
          <p-button type="submit" [label]="ui.SAVE" severity="secondary" />
        </form>
      </div>

      @if (notice()) { <div role="status"><p-message severity="success" [text]="notice()!" /></div> }
      @if (error()) { <div role="alert"><p-message severity="error" [text]="error()!" /></div> }

      <p-table [value]="prices()" styleClass="p-datatable-sm" [scrollable]="true" [paginator]="prices().length > 20" [rows]="20">
        <ng-template #header>
          <tr>
            <th>{{ ui.DATE }}</th><th>{{ ui.PRODUCT }}</th><th>{{ ui.SUPPLIER }}</th><th>{{ ui.SOURCE }}</th>
            <th>{{ ui.DOCUMENT }}</th><th class="num">{{ ui.PRICE }}</th><th class="num">{{ ui.COST }}</th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ row.fecha | isoDate }}</td>
            <td><app-producto-label [id]="row.productoId" /></td>
            <td><app-tercero-label [id]="row.proveedorId" /></td>
            <td>{{ ui.SOURCES[source(row.fuente)] }}</td>
            <td>{{ row.documentoNumero }}</td>
            <td class="num">{{ row.precioBase | currency: 'USD' : 'symbol' : '1.2-6' }}</td>
            <td class="num">{{ row.costoBase | currency: 'USD' : 'symbol' : '1.2-6' }}</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="7" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
    </section>
  `,
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-end; margin-bottom: 1rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; flex: 1 1 16rem; }
    .tolerance { display: flex; gap: 0.5rem; align-items: flex-end; }
    .num { text-align: right; white-space: nowrap; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
  `,
})
export class PreciosPageComponent {
  private readonly api = inject(CotizacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = PRECIO_UI;
  readonly product = new FormControl<number | null>(null);
  readonly supplier = new FormControl<number | null>(null);
  readonly prices = signal<PrecioCompra[]>([]);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  tolerance: number | null = null;

  constructor() {
    const changes = new Subject<void>();
    merge(this.product.valueChanges, this.supplier.valueChanges).pipe(takeUntilDestroyed()).subscribe(() => changes.next());
    changes.pipe(
      startWith(undefined),
      switchMap(() => this.api.precios(this.product.value, this.supplier.value).pipe(catchError((err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        return of<PrecioCompra[]>([]);
      }))),
      takeUntilDestroyed(),
    ).subscribe(list => this.prices.set(list));
    if (inject(SessionService).can('compras.politica.gestionar')) {
      this.api.tolerancia().pipe(takeUntilDestroyed()).subscribe({
        next: policy => this.tolerance = policy.desviacionMaxima,
        error: () => this.tolerance = null,
      });
    }
  }

  source(value: unknown): FuentePrecio { return value as FuentePrecio; }

  save(): void {
    if (this.tolerance === null) return;
    this.notice.set(null);
    this.error.set(null);
    this.api.guardarTolerancia(this.tolerance).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.notice.set(this.ui.SAVED),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.SAVE_ERROR),
    });
  }
}
