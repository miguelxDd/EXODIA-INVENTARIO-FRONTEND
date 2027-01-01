import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { COSTOS_UI } from '@core/constants/costos.constants';
import { DesviacionCosto } from '@core/models/costos.model';
import { CostoService } from '@core/services/costo.service';
import { SessionService } from '@core/services/session.service';
import { gestionError } from '@core/utils/gestion-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { rangeError } from './rango';
import { toIsoDate } from '../reportes/reportes-utils';
import { command } from '@shared/utils/resource';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';

@Component({
  selector: 'app-desviaciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, DecimalPipe, ReactiveFormsModule, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule,
    MessageModule, TableModule, ToastModule, FormFieldComponent, LoadErrorComponent, ProductoPickerComponent, ProductoLabelComponent],
  template: `
    <p-toast />
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    <section class="surface-panel">
    <form class="form" [formGroup]="range" (ngSubmit)="query()">
      <div class="form-grid form-grid--3">
        <app-form-field [label]="margins.FROM" for="dev-from">
          <p-datepicker appFechaInicial inputId="dev-from" formControlName="desde" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="margins.TO" for="dev-to" [error]="rangeMessage()">
          <p-datepicker appFechaInicial inputId="dev-to" formControlName="hasta" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" fluid />
        </app-form-field>
      </div>
      <p-button type="submit" [label]="margins.QUERY" icon="pi pi-search" [loading]="loading()" />
    </form>

    @if (error()) { <app-load-error [message]="error()!" (retry)="query()" /> }
    @else {
      <p-table [value]="rows()" [loading]="loading()" styleClass="p-datatable-sm" [scrollable]="true"
        [paginator]="rows().length > 25" [rows]="25">
        <ng-template #header>
          <tr><th>{{ ui.PRODUCT }}</th><th class="num">{{ costs.QUANTITY }}</th><th class="num">{{ ui.REAL }}</th>
            <th class="num">{{ ui.STD }}</th><th class="num">{{ ui.DEVIATION }}</th></tr>
        </ng-template>
        <ng-template #body let-d>
          <tr>
            <td><app-producto-label [id]="d.productoId" /></td>
            <td class="num">{{ d.cantidad | number: '1.0-4' }}</td>
            <td class="num">{{ d.costoReal | currency: 'USD' }}</td>
            <td class="num">{{ d.costoEstandar | currency: 'USD' }}</td>
            <td class="num" [class.over]="d.desviacion > 0">{{ d.desviacion | currency: 'USD' }}</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="5" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
    }
    </section>

    @if (canSet) {
      <section class="surface-panel">
      <h2>{{ ui.STANDARD }}</h2>
      <form class="form" [formGroup]="standard" (ngSubmit)="save()" novalidate>
        <p>{{ ui.STANDARD_HELP }}</p>
        <div class="form-grid form-grid--3">
          <app-form-field [label]="ui.PRODUCT" for="std-product" [control]="standard.controls.productoId" [error]="saving.of('productoId')">
            <app-producto-picker inputId="std-product" formControlName="productoId" />
          </app-form-field>
          <app-form-field [label]="ui.FROM_DATE" for="std-date" [control]="standard.controls.vigenteDesde" [error]="saving.of('vigenteDesde')">
            <p-datepicker appFechaInicial inputId="std-date" formControlName="vigenteDesde" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" fluid />
          </app-form-field>
          <app-form-field [label]="ui.COST" for="std-cost" [control]="standard.controls.costo" [error]="saving.of('costo')">
            <p-inputnumber inputId="std-cost" formControlName="costo" mode="decimal" [minFractionDigits]="2"
              [maxFractionDigits]="4" [min]="0" fluid />
          </app-form-field>
        </div>
        @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
        <p-button type="submit" [label]="ui.SAVE" icon="pi pi-save" [loading]="saving.busy()" />
      </form>
      </section>
    }
  `,
  styles: `form + p-table { display: block; margin-top: var(--space-md); } .num { text-align: right; white-space: nowrap; } .over { color: var(--danger-text); }`,
})
export class DesviacionesPageComponent {
  private readonly api = inject(CostoService);
  private readonly toast = inject(MessageService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = COSTOS_UI.VARIANCES;
  readonly margins = COSTOS_UI.MARGINS;
  readonly costs = COSTOS_UI;
  readonly canSet = inject(SessionService).can('costos.estandar.gestionar');
  readonly rows = signal<DesviacionCosto[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly rangeMessage = signal<string | null>(null);
  readonly range = new FormGroup({
    desde: new FormControl<Date | null>(new Date(businessNow().getFullYear(), businessNow().getMonth(), 1)),
    hasta: new FormControl<Date | null>(businessNow()),
  });
  readonly standard = new FormGroup({
    productoId: new FormControl<number | null>(null, Validators.required),
    vigenteDesde: new FormControl<Date | null>(businessNow(), Validators.required),
    costo: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
  });
  readonly saving = command(['productoId', 'vigenteDesde', 'costo'], this.standard);

  constructor() {
    this.query();
  }

  query(): void {
    const { desde, hasta } = this.range.getRawValue();
    const message = rangeError(desde, hasta);
    this.rangeMessage.set(message);
    if (message) return;
    this.loading.set(true);
    this.error.set(null);
    this.api.desviaciones(toIsoDate(desde!), toIsoDate(hasta!)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: (e: unknown) => { this.error.set(gestionError(e, COSTOS_UI.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  save(): void {
    if (this.saving.busy()) return;
    if (this.standard.invalid) {
      this.standard.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const raw = this.standard.getRawValue();
    this.saving.run(
      this.api.fijarEstandar({ productoId: raw.productoId!, vigenteDesde: toIsoDate(raw.vigenteDesde!), costo: raw.costo! }),
      () => {
        this.standard.patchValue({ productoId: null, costo: null });
        this.standard.markAsUntouched();
        this.toast.add({ severity: 'success', summary: this.ui.SAVED });
        this.query();
      });
  }
}
