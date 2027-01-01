import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { CONTRATO_UI } from '@core/constants';
import { ContratoSuministroRequest, Sucursal } from '@core/models';
import { ContratoSuministroService, ScopeOptionsService } from '@core/services';
import { businessNow } from '@core/utils/business-date';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, fromIsoDate, serverDetail, toIsoDate } from '../ordenes/orden-utils';
import { ContratoLineaForm, ContratoLineasComponent, contratoLinea, contratoLineasBody } from './contrato-lineas.component';

@Component({
  selector: 'app-contrato-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule, InputTextModule,
    MessageModule, ProgressSpinnerModule, SelectModule, FormFieldComponent, TerceroPickerComponent, ContratoLineasComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ id ? ui.EDIT : ui.NEW }}</h1></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/compras/contratos" />
    </div>
    <section class="surface-panel">
      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else {
        <form [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
          <div class="form-grid form-grid--2">
            <app-form-field [label]="ui.SUPPLIER" for="cf-proveedor" [control]="form.controls.proveedorId" [error]="errors.of('proveedorId')"
              [messages]="{ required: ui.REQUIRED }">
              <app-tercero-picker inputId="cf-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
            </app-form-field>
            <app-form-field [label]="ui.BRANCH" for="cf-sucursal" [error]="errors.of('sucursalId')">
              <p-select inputId="cf-sucursal" formControlName="sucursalId" [options]="branches()" optionLabel="nombre" optionValue="id"
                [showClear]="true" [placeholder]="ui.ALL_BRANCHES" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.START" for="cf-inicio" [control]="form.controls.fechaInicio" [error]="errors.of('fechaInicio')"
              [messages]="{ required: ui.REQUIRED }">
              <p-datepicker appFechaInicial inputId="cf-inicio" formControlName="fechaInicio" dateFormat="dd/mm/yy" [showIcon]="true" />
            </app-form-field>
            <app-form-field [label]="ui.END" for="cf-fin" [control]="form.controls.fechaFin" [error]="errors.of('fechaFin')"
              [messages]="{ required: ui.REQUIRED }">
              <p-datepicker inputId="cf-fin" formControlName="fechaFin" dateFormat="dd/mm/yy" [showIcon]="true" />
            </app-form-field>
            <app-form-field [label]="ui.CAP" for="cf-techo" [hint]="ui.CAP_HINT" [error]="errors.of('techoMonto')">
              <p-inputNumber inputId="cf-techo" formControlName="techoMonto" mode="currency" currency="USD" locale="en-US" [min]="0" />
            </app-form-field>
          </div>
          <app-form-field [label]="ui.OBJECT" for="cf-objeto" [control]="form.controls.objeto" [error]="errors.of('objeto')"
            [messages]="{ required: ui.REQUIRED }">
            <input pInputText id="cf-objeto" formControlName="objeto" maxlength="500" />
          </app-form-field>
          <h2>{{ ui.LINES }}</h2>
          @if (errors.of('lineas')) { <p-message severity="error" [text]="errors.of('lineas')!" role="alert" /> }
          <app-contrato-lineas [lines]="form.controls.lineas" [errors]="errors" />
          <div class="actions"><p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" /></div>
        </form>
      }
    </section>
  `,
  styles: `
    form { display: flex; flex-direction: column; gap: 0.75rem; }
    h2 { font-size: 1.15rem; }
    .actions { display: flex; justify-content: flex-end; margin-top: 1rem; }
  `,
})
export class ContratoFormPageComponent {
  private readonly api = inject(ContratoSuministroService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly ui = CONTRATO_UI;
  readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || null;
  readonly loading = signal(!!this.id);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly branches = signal<Sucursal[]>([]);
  private version: number | undefined;

  readonly form = new FormGroup({
    proveedorId: new FormControl<number | null>(null, Validators.required),
    sucursalId: new FormControl<number | null>(null),
    objeto: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    fechaInicio: new FormControl<Date | null>(businessNow(), Validators.required),
    fechaFin: new FormControl<Date | null>(null, Validators.required),
    techoMonto: new FormControl<number | null>(null),
    lineas: new FormArray<ContratoLineaForm>([]),
  });
  readonly errors = serverFieldErrors([this.form]);

  constructor() {
    inject(ScopeOptionsService).branches().pipe(takeUntilDestroyed()).subscribe({
      next: list => this.branches.set(list.filter(b => b.activa)),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
    if (this.id) this.read(this.id);
  }

  request(): ContratoSuministroRequest {
    const v = this.form.getRawValue();
    return {
      ...(this.version === undefined ? {} : { version: this.version }),
      proveedorId: v.proveedorId!,
      ...(v.sucursalId === null ? {} : { sucursalId: v.sucursalId }),
      objeto: v.objeto.trim(),
      fechaInicio: toIsoDate(v.fechaInicio!),
      fechaFin: toIsoDate(v.fechaFin!),
      ...(v.techoMonto === null ? {} : { techoMonto: v.techoMonto }),
      lineas: contratoLineasBody(this.form.controls.lineas),
    };
  }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const request = this.request();
    this.saving.set(true);
    const command = this.id ? this.api.actualizar(this.id, request) : this.api.crear(request, this.submission.keyFor(request));
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: contract => void this.router.navigate(['/compras/contratos', contract.id]),
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err)) this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }

  private read(id: number): void {
    this.api.obtener(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: contract => {
        this.version = contract.version;
        for (const line of contract.lineas) this.form.controls.lineas.push(contratoLinea(line));
        this.form.patchValue({
          proveedorId: contract.proveedorId, sucursalId: contract.sucursalId, objeto: contract.objeto,
          fechaInicio: fromIsoDate(contract.fechaInicio), fechaFin: fromIsoDate(contract.fechaFin), techoMonto: contract.techoMonto,
        });
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }
}
