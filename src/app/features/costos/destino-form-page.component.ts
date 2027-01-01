import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { forkJoin, switchMap } from 'rxjs';
import { BASE_REPARTO, COSTOS_UI, TIPO_COSTO } from '@core/constants/costos.constants';
import { BaseReparto, ConfiguracionReparto, TipoCosto } from '@core/models/costos.model';
import { OrdenCompraResumen } from '@core/models';
import { CostoService } from '@core/services/costo.service';
import { OrdenCompraService } from '@core/services/orden-compra.service';
import { TerceroCacheService } from '@core/services/tercero-cache.service';
import { TerceroService } from '@core/services/tercero.service';
import { gestionError } from '@core/utils/gestion-error';
import { readApiError } from '@core/utils/api-error';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { toIsoDate } from '../reportes/reportes-utils';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { command } from '@shared/utils/resource';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';
import { secondSignatureText } from '@core/utils/second-signature';

const options = <T extends string>(labels: Readonly<Record<T, string>>) =>
  (Object.keys(labels) as T[]).map(value => ({ value, label: labels[value] }));

@Component({
  selector: 'app-destino-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule, InputTextModule,
    MessageModule, MultiSelectModule, SelectModule, FormFieldComponent, LoadErrorComponent, TerceroPickerComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.NEW }}</h1><p>{{ subtitle() }}</p></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/costos/destino" />
    </div>
    @if (ordersError()) { <app-load-error [message]="ordersError()!" (retry)="loadOrders()" /> }
    <form class="surface-panel form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <div class="form-grid">
        <app-form-field [label]="ui.TYPE" for="cost-type" [control]="form.controls.tipo" [error]="saving.of('tipo') ?? typeError()">
          <p-select inputId="cost-type" formControlName="tipo" [options]="types" optionLabel="label" optionValue="value" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="ui.NUMBER" for="cost-number" [control]="form.controls.numero" [error]="saving.of('numero')">
          <input pInputText id="cost-number" formControlName="numero" maxlength="40" />
        </app-form-field>
        <app-form-field [label]="ui.DATE" for="cost-date" [control]="form.controls.fecha" [error]="saving.of('fecha')">
          <p-datepicker appFechaInicial inputId="cost-date" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="ui.SUPPLIER" for="cost-supplier" [control]="form.controls.proveedorId" [error]="saving.of('proveedorId')">
          <app-tercero-picker inputId="cost-supplier" formControlName="proveedorId" partyRole="PROVEEDOR" />
        </app-form-field>
        <app-form-field [label]="ui.AMOUNT" for="cost-amount" [control]="form.controls.importe" [error]="saving.of('importe')">
          <p-inputnumber inputId="cost-amount" formControlName="importe" mode="decimal" [minFractionDigits]="2"
            [maxFractionDigits]="2" [min]="0.01" fluid />
        </app-form-field>
        <app-form-field [label]="ui.BASE" for="cost-base" [control]="form.controls.base" [error]="saving.of('base')">
          <p-select inputId="cost-base" formControlName="base" [options]="bases" optionLabel="label" optionValue="value"
            [placeholder]="configuredBase()" [showClear]="true" appendTo="body" fluid />
        </app-form-field>
        <app-form-field class="span-full" [label]="ui.ORDERS" for="cost-orders" [control]="form.controls.ordenIds" [hint]="ui.ORDERS_HINT" [error]="saving.of('ordenIds')">
          <p-multiselect inputId="cost-orders" formControlName="ordenIds" [options]="orderOptions()" optionLabel="label"
            optionValue="value" [filter]="true" filterBy="label" [loading]="loadingOrders()" display="chip" appendTo="body" fluid />
        </app-form-field>
      </div>
      @if (saving.error() && !typeError()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
      <div class="form-actions"><p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving.busy()" /></div>
    </form>
  `,
})
export class DestinoFormPageComponent {
  private readonly api = inject(CostoService);
  private readonly orders = inject(OrdenCompraService);
  private readonly suppliers = inject(TerceroService);
  private readonly names = inject(TerceroCacheService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submission = new IdempotentSubmission();

  readonly ui = COSTOS_UI;
  readonly subtitle = secondSignatureText(this.ui.SUBTITLE, this.ui.SUBTITLE_EXEMPT);
  readonly types = options<TipoCosto>(TIPO_COSTO);
  readonly bases = options<BaseReparto>(BASE_REPARTO);
  private readonly orderList = signal<OrdenCompraResumen[]>([]);
  readonly loadingOrders = signal(true);
  readonly ordersError = signal<string | null>(null);
  readonly orderOptions = computed(() => this.orderList().map(o => ({
    value: o.id,
    label: [o.numero, this.supplierName(o.proveedorId), o.fechaEmision].filter(Boolean).join(' · '),
  })));
  readonly form = new FormGroup({
    tipo: new FormControl<TipoCosto>('FLETE', { nonNullable: true }),
    numero: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    fecha: new FormControl<Date | null>(businessNow(), Validators.required),
    proveedorId: new FormControl<number | null>(null, Validators.required),
    importe: new FormControl<number | null>(null, [Validators.required, Validators.min(0.01)]),
    base: new FormControl<BaseReparto | null>(null),
    ordenIds: new FormControl<number[]>([], { nonNullable: true, validators: Validators.required }),
  });
  private readonly type = toSignal(this.form.controls.tipo.valueChanges, { initialValue: this.form.controls.tipo.value });
  private readonly proration = signal<ConfiguracionReparto | null>(null);
  readonly configuredBase = computed(() => {
    const settings = this.proration();
    return settings ? this.ui.BASE_CONFIGURED(BASE_REPARTO[settings.porTipo[this.type()] ?? settings.base])
      : this.ui.BASE_DEFAULT;
  });
  readonly saving = command(['tipo', 'numero', 'fecha', 'proveedorId', 'importe', 'base', 'ordenIds'], this.form);
  // The order already estimated this type with a third party: it names no field, but the type is what to change.
  readonly typeError = computed(() => this.saving.failure() && readApiError(this.saving.failure()).codigo === 'COS-DES-005'
    ? this.saving.error() : null);

  constructor() {
    this.loadOrders();
    this.api.configuracionReparto().pipe(takeUntilDestroyed()).subscribe({
      next: settings => this.proration.set(settings),
      // The server applies it anyway; only the hint of which one is lost.
      error: () => this.proration.set(null),
    });
  }

  loadOrders(): void {
    this.loadingOrders.set(true);
    this.ordersError.set(null);
    forkJoin((['PARCIAL', 'RECIBIDA', 'CERRADA'] as const).map(estado => this.orders.listar({ estado, tamano: 100 })))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: pages => {
          const list = pages.flatMap(p => p.contenido).sort((a, b) => b.numero.localeCompare(a.numero));
          this.names.ensure(list.map(o => o.proveedorId));
          this.orderList.set(list);
          this.loadingOrders.set(false);
        },
        error: (e: unknown) => {
          this.ordersError.set(gestionError(e, this.ui.ORDERS_ERROR));
          this.loadingOrders.set(false);
        },
      });
  }

  private supplierName(id: number): string | null {
    const state = this.names.state(id);
    return state.status === 'ready' ? state.value.nombre : null;
  }

  submit(): void {
    if (this.saving.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const raw = this.form.getRawValue();
    const body = {
      tipo: raw.tipo, numero: raw.numero.trim(), fecha: toIsoDate(raw.fecha!), proveedorId: raw.proveedorId,
      importe: raw.importe!, base: raw.base ?? undefined, ordenIds: raw.ordenIds,
    };
    this.saving.run(
      this.suppliers.obtenerPorId(raw.proveedorId!).pipe(
        switchMap(supplier => this.api.registrar({ ...body, proveedorNombre: supplier.nombre }, this.submission.keyFor(body)))),
      created => void this.router.navigate(['/costos/destino', created.id]));
  }
}
