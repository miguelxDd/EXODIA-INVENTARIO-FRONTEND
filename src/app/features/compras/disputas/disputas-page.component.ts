import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';
import { COMPRAS_UI, DISPUTA_UI } from '@core/constants';
import { Disputa, EstadoDisputa } from '@core/models';
import { DisputaService, OrdenCompraService, SessionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { OrdenNumeroComponent } from '../inspecciones/orden-numero.component';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-disputas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, SelectModule,
    TableModule, TagModule, FormFieldComponent, TerceroLabelComponent, TerceroPickerComponent, OrdenNumeroComponent],
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    <form class="page-toolbar" [formGroup]="form">
      <app-form-field [label]="ui.STATE" for="di-estado">
        <p-select inputId="di-estado" formControlName="estado" [options]="states" optionLabel="label" optionValue="value"
          [showClear]="true" [placeholder]="ui.ALL" />
      </app-form-field>
      <app-form-field [label]="ui.SUPPLIER" for="di-proveedor">
        <app-tercero-picker inputId="di-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
      </app-form-field>
      @if (canListOrders) {
        <app-form-field [label]="ui.ORDER" for="di-orden">
          <p-select inputId="di-orden" formControlName="ordenId" [options]="orders()" optionLabel="label" optionValue="id"
            [showClear]="true" [filter]="true" filterBy="label" [placeholder]="ui.ALL" />
        </app-form-field>
      }
    </form>
    <section class="surface-panel">
      @if (error()) {
        <p-message severity="error" [text]="error()!" role="alert" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
      } @else if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (rows().length) {
        <p-table [value]="rows()" styleClass="p-datatable-sm" [scrollable]="true" [paginator]="rows().length > 20" [rows]="20">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.SUPPLIER }}</th><th>{{ ui.ORDER }}</th><th>{{ ui.CATEGORY }}</th>
              <th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.DATE }}</th><th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/compras/disputas', row.id]">{{ row.numero }}</a></td>
              <td><app-tercero-label [id]="row.proveedorId" /></td>
              <td><app-orden-numero [id]="row.ordenId" /></td>
              <td>{{ ui.CATEGORIES[asRow(row).categoria] }}</td>
              <td class="num">{{ row.monto | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td>{{ row.creadoEn | date: 'dd/MM/yyyy' }}</td>
              <td><p-tag [value]="ui.STATES[asRow(row).estado]" [severity]="ui.SEVERITY[asRow(row).estado]" /></td>
            </tr>
          </ng-template>
        </p-table>
      } @else {
        <p class="muted">{{ filtered() ? ui.EMPTY_FILTERED : ui.EMPTY }}</p>
      }
    </section>
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class DisputasPageComponent {
  private readonly api = inject(DisputaService);
  private readonly ordersApi = inject(OrdenCompraService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = DISPUTA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly canListOrders = inject(SessionService).can('compras.orden.consultar');
  readonly states = (Object.keys(DISPUTA_UI.STATES) as EstadoDisputa[]).map(value => ({ value, label: DISPUTA_UI.STATES[value] }));
  readonly form = new FormGroup({
    estado: new FormControl<EstadoDisputa | null>(null),
    proveedorId: new FormControl<number | null>(null),
    ordenId: new FormControl<number | null>(Number(inject(ActivatedRoute).snapshot.queryParamMap.get('ordenId')) || null),
  });
  readonly orders = signal<{ id: number; label: string }[]>([]);
  readonly rows = signal<Disputa[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly filtered = signal(false);
  private reading?: Subscription;
  private ordersReading?: Subscription;

  constructor() {
    const { proveedorId, ordenId, estado } = this.form.controls;
    proveedorId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      ordenId.setValue(null, { emitEvent: false });
      this.loadOrders();
      this.load();
    });
    ordenId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    estado.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    this.loadOrders();
    this.load();
  }

  asRow(row: Disputa): Disputa { return row; }

  load(): void {
    const filters = this.form.getRawValue();
    this.filtered.set(Object.values(filters).some(v => v !== null));
    this.loading.set(true);
    this.error.set(null);
    this.reading?.unsubscribe();
    this.reading = this.api.listar(filters).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  private loadOrders(): void {
    if (!this.canListOrders) return;
    this.ordersReading?.unsubscribe();
    this.ordersReading = this.ordersApi.listar({ proveedorId: this.form.controls.proveedorId.value, tamano: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => this.orders.set(page.contenido.map(o => ({ id: o.id, label: o.numero }))),
        error: () => this.orders.set([]),
      });
  }
}
