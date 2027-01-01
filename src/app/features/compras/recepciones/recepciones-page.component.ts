import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';
import { COMPRAS_UI, RECEPCIONES_UI, RECEPCION_SEVERITY } from '@core/constants';
import { EstadoRecepcion, RecepcionDetalle } from '@core/models';
import { BodegaService, OrdenCompraService } from '@core/services';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { RecepcionBodegaComponent } from './recepcion-bodega.component';
import { RecepcionLineasComponent } from './recepcion-lineas.component';

@Component({
  selector: 'app-recepciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, InputTextModule, MessageModule, SelectModule,
    TableModule, TagModule, TerceroLabelComponent, TerceroPickerComponent, UsuarioNombreComponent, RecepcionBodegaComponent,
    RecepcionLineasComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>
    <section class="surface-panel">
      <form class="page-toolbar" [formGroup]="filters">
        <label class="check" for="rc-proveedor">{{ ui.SUPPLIER }}</label>
        <app-tercero-picker class="wide" inputId="rc-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
        <p-select formControlName="bodegaId" [options]="warehouses()" optionLabel="label" optionValue="value" [filter]="true"
          filterBy="label" [showClear]="true" [placeholder]="ui.ALL_WAREHOUSES" [ariaLabel]="ui.FILTER_WAREHOUSE" appendTo="body" />
        <p-select formControlName="estado" [options]="states" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.ALL_STATES" [ariaLabel]="ui.FILTER_STATE" appendTo="body" />
        <label class="check">{{ ui.FROM }} <input pInputText type="date" formControlName="desde" /></label>
        <label class="check">{{ ui.TO }} <input pInputText type="date" formControlName="hasta" /></label>
        <label class="check"><p-checkbox formControlName="otraBodega" [binary]="true" /> {{ ui.ONLY_OTHER }}</label>
        <label class="check"><p-checkbox formControlName="pendienteRegularizacion" [binary]="true" /> {{ ui.ONLY_REGULARIZE }}</label>
      </form>
      @if (warehousesFailed()) { <small class="muted">{{ ui.WAREHOUSES_ERROR }}</small> }

      @if (error()) {
        <div role="alert"><p-message severity="error" [text]="error()!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      } @else {
        <p-table [value]="receipts()" dataKey="id" [loading]="loading()" [lazy]="true" (onLazyLoad)="page($event)"
          [paginator]="total() > size" [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm"
          [scrollable]="true">
          <ng-template #header>
            <tr>
              <th class="toggle"></th><th>{{ ui.DATE }}</th><th>{{ ui.ORDER }}</th><th>{{ ui.SUPPLIER }}</th>
              <th>{{ ui.WAREHOUSE }}</th><th>{{ ui.STATE }}</th><th>{{ ui.USER }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row let-expanded="expanded">
            <tr>
              <td>
                <p-button type="button" [pRowToggler]="row" [icon]="expanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"
                  severity="secondary" [text]="true" [rounded]="true" [ariaLabel]="ui.TOGGLE(row.ordenNumero)" />
              </td>
              <td class="nowrap">{{ row.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</td>
              <td class="nowrap"><a [routerLink]="['/compras/ordenes', row.ordenId]">{{ row.ordenNumero }}</a></td>
              <td class="wrap"><app-tercero-label [id]="row.proveedorId" /></td>
              <td class="wrap"><app-recepcion-bodega [receipt]="row" /></td>
              <td><p-tag [value]="ui.STATES[asState(row.estado)]" [severity]="severity[asState(row.estado)]" /></td>
              <td><app-usuario-nombre [id]="row.creadoPor" /></td>
            </tr>
          </ng-template>
          <ng-template #expandedrow let-row>
            <tr><td colspan="7"><app-recepcion-lineas [lines]="row.lineas" /></td></tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="7" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `
    .check { display: inline-flex; align-items: center; gap: 0.5rem; }
    .wide { min-width: min(18rem, 100%); }
    .toggle { width: 3rem; }
    .nowrap { white-space: nowrap; }
    .wrap { min-width: 13rem; }
    .muted { display: block; color: var(--p-text-muted-color); }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
  `,
})
export class RecepcionesPageComponent {
  private readonly ordenes = inject(OrdenCompraService);
  private readonly bodegas = inject(BodegaService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly ui = RECEPCIONES_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly severity = RECEPCION_SEVERITY;
  readonly size = 20;
  readonly states = Object.entries(RECEPCIONES_UI.STATES).map(([value, label]) => ({ value: value as EstadoRecepcion, label }));
  readonly filters = new FormGroup({
    proveedorId: new FormControl<number | null>(null),
    bodegaId: new FormControl<number | null>(null),
    estado: new FormControl<EstadoRecepcion | null>(null),
    desde: new FormControl<string | null>(null),
    hasta: new FormControl<string | null>(null),
    otraBodega: new FormControl(false, { nonNullable: true }),
    pendienteRegularizacion: new FormControl(false, { nonNullable: true }),
  });
  readonly warehouses = signal<{ value: number; label: string }[]>([]);
  readonly warehousesFailed = signal(false);
  readonly receipts = signal<RecepcionDetalle[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.first.set(0);
      this.load();
    });
    this.bodegas.opciones().pipe(takeUntilDestroyed()).subscribe({
      next: list => this.warehouses.set(list.map(b => ({ value: b.id, label: `${b.codigo} · ${b.nombre}` }))),
      error: () => this.warehousesFailed.set(true),
    });
    this.load();
  }

  asState(value: unknown): EstadoRecepcion { return value as EstadoRecepcion; }

  page(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    if (first === this.first()) return;
    this.first.set(first);
    this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    const value = this.filters.getRawValue();
    // An emptied date input reads ''.
    this.request = this.ordenes.recepciones({ ...value, desde: value.desde || null, hasta: value.hasta || null },
      this.first() / this.size, this.size)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          this.receipts.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
        },
        error: (err: UiError) => {
          this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
          this.loading.set(false);
        },
      });
  }
}
