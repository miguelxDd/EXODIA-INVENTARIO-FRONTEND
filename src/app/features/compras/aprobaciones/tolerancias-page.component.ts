import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ToastModule } from 'primeng/toast';
import { COMPRAS_UI, TOLERANCIAS_UI } from '@core/constants';
import { Tolerancias } from '@core/models';
import { FacturaProveedorService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const amount = () => new FormControl<number | null>(null, [Validators.required, Validators.min(0)]);

@Component({
  selector: 'app-tolerancias-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ReactiveFormsModule, ButtonModule, InputNumberModule, MessageModule, ProgressSpinnerModule, ToastModule,
    FormFieldComponent],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>

    <section class="surface-panel">
      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (loadError()) {
        <div role="alert" class="stack">
          <p-message severity="error" [text]="loadError()!" />
          <div><p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
        </div>
      } @else {
        <form class="form stack" [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" role="alert" /> }
          <app-form-field [error]="fieldErrors.of('precioPorcentaje')" [label]="ui.PERCENT" for="tol-porcentaje" [control]="form.controls.precioPorcentaje">
            <p-inputNumber inputId="tol-porcentaje" formControlName="precioPorcentaje" [min]="0" [max]="100"
              [maxFractionDigits]="2" suffix=" %" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('precioMonto')" [label]="ui.AMOUNT" for="tol-monto" [control]="form.controls.precioMonto" [hint]="ui.PRICE_HINT">
            <p-inputNumber inputId="tol-monto" formControlName="precioMonto" [min]="0" mode="currency" currency="USD"
              locale="en-US" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('redondeo')" [label]="ui.ROUNDING" for="tol-redondeo" [control]="form.controls.redondeo">
            <p-inputNumber inputId="tol-redondeo" formControlName="redondeo" [min]="0" mode="currency" currency="USD"
              locale="en-US" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('cargos')" [label]="ui.CHARGES" for="tol-cargos" [control]="form.controls.cargos">
            <p-inputNumber inputId="tol-cargos" formControlName="cargos" [min]="0" mode="currency" currency="USD"
              locale="en-US" />
          </app-form-field>
          <div><p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" /></div>
        </form>
      }
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 0.75rem; max-width: 28rem; }
  `,
})
export class ToleranciasPageComponent {
  private readonly api = inject(FacturaProveedorService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private version = 0;

  readonly ui = TOLERANCIAS_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly form = new FormGroup({ precioPorcentaje: amount(), precioMonto: amount(), redondeo: amount(), cargos: amount() });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.tolerancias().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.fill(saved);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  save(): void {
    this.saveError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) { focusFirstError(this.injector); return; }
    this.saving.set(true);
    const v = this.form.getRawValue();
    this.api.guardarTolerancias({
      precioPorcentaje: v.precioPorcentaje!, precioMonto: v.precioMonto!, redondeo: v.redondeo!, cargos: v.cargos!,
      version: this.version,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.fill(saved);
        this.saving.set(false);
        this.toast.add({ severity: 'success', summary: this.ui.SAVED });
      },
      error: (err: UiError) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        const conflict = err.status === 409;
        this.saveError.set(conflict ? this.ui.CONFLICT : serverDetail(err) || this.ui.SAVE_ERROR);
        if (conflict) this.load();
      },
    });
  }

  private fill(saved: Tolerancias): void {
    this.version = saved.version;
    this.form.reset(saved);
  }
}
