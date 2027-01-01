import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { AGRUPACION, COSTOS_UI } from '@core/constants/costos.constants';
import { AgrupacionRentabilidad, Rentabilidad } from '@core/models/costos.model';
import { CostoService } from '@core/services/costo.service';
import { gestionError } from '@core/utils/gestion-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { ReferenciasStore } from '@shared/referencias/referencias.store';
import { rangeError } from './rango';
import { toIsoDate } from '../reportes/reportes-utils';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';

@Component({
  selector: 'app-rentabilidad-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, ReferenciasStore],
  imports: [CurrencyPipe, DecimalPipe, ReactiveFormsModule, ButtonModule, DatePickerModule, FechaInicialDirective, MessageModule, SelectModule,
    TableModule, ToastModule, FormFieldComponent, LoadErrorComponent, RequiereDeshabilitarDirective],
  template: `
    <p-toast />
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    @if (refs.failed().length) { <app-load-error [message]="branchesError" severity="warn" (retry)="refs.retry()" /> }
    <form class="surface-panel form" [formGroup]="form" (ngSubmit)="query()">
      <div class="form-grid form-grid--4">
        <app-form-field [label]="ui.FROM" for="rent-from">
          <p-datepicker appFechaInicial inputId="rent-from" formControlName="desde" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="ui.TO" for="rent-to" [error]="rangeMessage()">
          <p-datepicker appFechaInicial inputId="rent-to" formControlName="hasta" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="ui.GROUP" for="rent-group">
          <p-select inputId="rent-group" formControlName="agrupar" [options]="groups" optionLabel="label" optionValue="value" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="ui.BRANCH" for="rent-branch">
          <p-select inputId="rent-branch" formControlName="sucursalId" [options]="refs.sucursalOptions()" optionLabel="label"
            optionValue="value" [showClear]="true" [placeholder]="ui.ALL_BRANCHES" appendTo="body" fluid />
        </app-form-field>
      </div>
      <div class="action-buttons">
        <p-button type="submit" [label]="ui.QUERY" icon="pi pi-search" [loading]="loading()" />
        <p-button type="button" [label]="ui.SYNC" icon="pi pi-sync" severity="secondary" [loading]="syncing()"
          appRequiereDeshabilitar="costos.rentabilidad.sincronizar" [requiereAyuda]="ui.SYNC_HELP" (onClick)="sync()" />
      </div>
    </form>

    @if (error()) { <app-load-error [message]="error()!" (retry)="query()" /> }
    @else if (data(); as r) {
      <section class="surface-panel">
      <dl class="figures" aria-live="polite">
        <div><dt>{{ ui.INCOME }}</dt><dd>{{ r.ingreso | currency: 'USD' }}</dd></div>
        <div><dt>{{ ui.COST }}</dt><dd>{{ r.costo | currency: 'USD' }}</dd></div>
        <div><dt>{{ ui.MARGIN }}</dt><dd>{{ r.margen | currency: 'USD' }}</dd></div>
        <div><dt>{{ ui.NO_COST }}</dt><dd>{{ r.ingresoSinCosto | currency: 'USD' }}</dd></div>
      </dl>
      @if (r.ingresoSinCosto > 0) { <p-message severity="info" [text]="ui.NO_COST_HINT" /> }
      <p-table [value]="r.filas" styleClass="p-datatable-sm" [scrollable]="true" [paginator]="r.filas.length > 25" [rows]="25">
        <ng-template #header>
          <tr><th pSortableColumn="nombre">{{ ui.NAME }} <p-sortIcon field="nombre" /></th><th class="num">{{ ui.INCOME }}</th>
            <th class="num">{{ ui.COST }}</th><th class="num" pSortableColumn="margen">{{ ui.MARGIN }} <p-sortIcon field="margen" /></th>
            <th class="num">{{ ui.PERCENT }}</th><th class="num">{{ ui.NO_COST }}</th></tr>
        </ng-template>
        <ng-template #body let-f>
          <tr>
            <td>{{ f.nombre || ui.UNNAMED }}</td>
            <td class="num">{{ f.ingreso | currency: 'USD' }}</td>
            <td class="num">{{ f.costo | currency: 'USD' }}</td>
            <td class="num">{{ f.margen | currency: 'USD' }}</td>
            <td class="num">{{ f.margenPorcentaje === null ? '—' : (f.margenPorcentaje | number: '1.0-2') + ' %' }}</td>
            <td class="num">{{ f.ingresoSinCosto | currency: 'USD' }}</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
      </section>
    }
  `,
  styles: `
    .figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: var(--space-sm); }
    .figures div { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: var(--space-sm); }
    .figures dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .figures dd { margin: 0; font-size: 1.25rem; font-weight: 600; }
    .num { text-align: right; white-space: nowrap; }
  `,
})
export class RentabilidadPageComponent {
  private readonly api = inject(CostoService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  readonly refs = inject(ReferenciasStore);

  readonly ui = COSTOS_UI.MARGINS;
  readonly branchesError = COSTOS_UI.LOAD_ERROR;
  readonly groups = (Object.keys(AGRUPACION) as AgrupacionRentabilidad[]).map(value => ({ value, label: AGRUPACION[value] }));
  readonly loading = signal(false);
  readonly syncing = signal(false);
  readonly error = signal<string | null>(null);
  readonly rangeMessage = signal<string | null>(null);
  readonly data = signal<Rentabilidad | null>(null);
  readonly form = new FormGroup({
    desde: new FormControl<Date | null>(new Date(businessNow().getFullYear(), businessNow().getMonth(), 1)),
    hasta: new FormControl<Date | null>(businessNow()),
    agrupar: new FormControl<AgrupacionRentabilidad>('PRODUCTO', { nonNullable: true }),
    sucursalId: new FormControl<number | null>(null),
  });

  constructor() {
    this.refs.load('sucursales');
    this.query();
  }

  query(): void {
    const range = this.range();
    if (!range) return;
    const { agrupar, sucursalId } = this.form.getRawValue();
    this.loading.set(true);
    this.error.set(null);
    this.api.rentabilidad(agrupar, range.desde, range.hasta, sucursalId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => { this.data.set(data); this.loading.set(false); },
      error: (e: unknown) => {
        this.data.set(null);
        this.error.set(gestionError(e, COSTOS_UI.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  sync(): void {
    const range = this.range();
    if (!range || this.syncing()) return;
    this.syncing.set(true);
    this.error.set(null);
    this.api.sincronizar(range.desde, range.hasta).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.syncing.set(false);
        this.toast.add({ severity: 'success', summary: this.ui.SYNCED(r.ventas, r.sinCosto, r.retiradas), life: 8000 });
        this.query();
      },
      error: (e: unknown) => { this.syncing.set(false); this.error.set(gestionError(e, COSTOS_UI.ACTION_ERROR)); },
    });
  }

  private range(): { desde: string; hasta: string } | null {
    const { desde, hasta } = this.form.getRawValue();
    const message = rangeError(desde, hasta);
    this.rangeMessage.set(message);
    return message ? null : { desde: toIsoDate(desde!), hasta: toIsoDate(hasta!) };
  }
}
