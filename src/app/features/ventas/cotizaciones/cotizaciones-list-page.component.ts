import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription, debounceTime, merge } from 'rxjs';
import { COTIZACIONES_VENTA_UI, COTIZACION_VENTA_ESTADO_LABELS, COTIZACION_VENTA_ESTADO_SEVERITY, VENTAS_UI } from '@core/constants';
import { CotizacionVentaResumen, EstadoCotizacionVenta } from '@core/models';
import { CotizacionVentaService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { UiError } from '../ventas/venta-utils';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-cotizaciones-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, SelectModule, TableModule, TagModule, CurrencyPipe,
    IsoDatePipe, TerceroLabelComponent, TerceroPickerComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'ventas.cotizacion.gestionar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="create()" />
    </div>

    <div class="surface-panel">
      <div class="page-toolbar">
        <p-select [options]="stateOptions" [formControl]="state" optionLabel="label" optionValue="value"
          [placeholder]="ui.FILTER_STATE" [showClear]="true" [ariaLabel]="ui.COLUMNS.STATE" appendTo="body" />
        <div class="customer-filter">
          <app-tercero-picker [formControl]="customer" partyRole="CLIENTE" [placeholder]="ui.FILTER_CUSTOMER" />
        </div>
        <input pInputText type="search" [formControl]="number" [placeholder]="ui.FILTER_NUMBER"
          [attr.aria-label]="ui.FILTER_NUMBER" maxlength="30" />
      </div>

      @if (loadError()) {
        <div class="note" role="alert">
          <p-message severity="error" [text]="loadError()!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      }

      <p-table [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize"
        [first]="first()" [totalRecords]="total()" [loading]="loading()" [rowHover]="true" [scrollable]="true" styleClass="p-datatable-sm">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.NUMBER }}</th>
            <th>{{ ui.COLUMNS.CUSTOMER }}</th>
            <th>{{ ui.COLUMNS.DATE }}</th>
            <th>{{ ui.COLUMNS.VALID }}</th>
            <th>{{ ui.COLUMNS.STATE }}</th>
            <th class="num">{{ ui.COLUMNS.TOTAL }}</th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr class="row-link" tabindex="0" [attr.aria-label]="row.numero" (click)="open(row.id)" (keydown.enter)="open(row.id)">
            <td><strong>{{ row.numero }}</strong>@if (row.revision > 1) { <small> r{{ row.revision }}</small> }</td>
            <td><app-tercero-label [id]="row.clienteId" /></td>
            <td>{{ row.fecha | isoDate }}</td>
            <td>{{ row.vigenteHasta | isoDate }}</td>
            <td>
              <p-tag [value]="row.label" [severity]="row.severity" />
              @if (row.ventaNumero) { <small> {{ row.ventaNumero }}</small> }
            </td>
            <td class="num">{{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="6" class="empty-msg">@if (!loadError()) { {{ ui.EMPTY }} }</td></tr>
        </ng-template>
      </p-table>
    </div>
  `,
  styles: `
    .customer-filter { width: min(20rem, 100%); }
    .row-link { cursor: pointer; }
    .num { text-align: right; white-space: nowrap; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    .note { margin-bottom: 1rem; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  `,
})
export class CotizacionesListPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly cotizaciones = inject(CotizacionVentaService);
  private readonly router = inject(Router);

  readonly ui = COTIZACIONES_VENTA_UI;
  readonly common = VENTAS_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly stateOptions = (Object.keys(COTIZACION_VENTA_ESTADO_LABELS) as EstadoCotizacionVenta[])
    .map(value => ({ value, label: COTIZACION_VENTA_ESTADO_LABELS[value] }));

  readonly state = new FormControl<EstadoCotizacionVenta | null>(null);
  readonly customer = new FormControl<number | null>(null);
  readonly number = new FormControl('', { nonNullable: true });
  private readonly items = signal<CotizacionVentaResumen[]>([]);
  readonly rows = computed(() => this.items().map(quote => ({
    ...quote, label: COTIZACION_VENTA_ESTADO_LABELS[quote.estado], severity: COTIZACION_VENTA_ESTADO_SEVERITY[quote.estado],
  })));
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  private request?: Subscription;

  constructor() {
    merge(this.state.valueChanges, this.customer.valueChanges, this.number.valueChanges.pipe(debounceTime(350)))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => { this.first.set(0); this.load(); });
  }

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    this.request = this.cotizaciones.listar({
      estado: this.state.value, clienteId: this.customer.value, q: this.number.value,
      pagina: Math.floor(this.first() / PAGE_SIZE), tamano: PAGE_SIZE,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.items.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.items.set([]);
        this.total.set(0);
        this.loadError.set(err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT) : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  create(): void { void this.router.navigate(['/ventas/cotizaciones/nueva']); }
  open(id: number): void { void this.router.navigate(['/ventas/cotizaciones', id]); }
}
