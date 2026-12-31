import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { VENTAS_CONFIG_UI } from '@core/constants';
import { ConfiguracionVentas, NumeracionVentas } from '@core/models';
import { PromocionService, SessionService } from '@core/services';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { command } from '@shared/utils/resource';
import { UiError, errorText } from '../ventas/venta-utils';

@Component({
  selector: 'app-configuracion-ventas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, InputNumberModule, MessageModule, ProgressSpinnerModule, SelectModule,
    LoadErrorComponent, FormFieldComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>

    @if (loadError()) {
      <app-load-error [message]="loadError()!" (retry)="load()" />
    } @else if (loading()) {
      <div class="loading-center"><p-progressSpinner ariaLabel="Cargando" /></div>
    } @else {
      @if (!canEdit()) { <p-message severity="info" [text]="ui.READ_ONLY" /> }
      @if (saving.error()) { <p-message severity="error" [text]="saving.error()!" role="alert" /> }
      @if (saved()) { <p-message severity="success" [text]="ui.SAVED" role="status" /> }
      <form class="surface-panel" [formGroup]="form" (ngSubmit)="save()">
        <div class="form-grid">
          <app-form-field [label]="ui.MAX_DISCOUNT" for="vc-descuento" [control]="form.controls.descuentoMaximo" [error]="saving.of('descuentoMaximo')">
            <p-inputNumber inputId="vc-descuento" formControlName="descuentoMaximo" [min]="0" [max]="100" [maxFractionDigits]="2" locale="en-US" />
          </app-form-field>
          <app-form-field [label]="ui.MIN_MARGIN" for="vc-margen" [control]="form.controls.margenMinimo" [error]="saving.of('margenMinimo')" [hint]="ui.MIN_MARGIN_HINT">
            <p-inputNumber inputId="vc-margen" formControlName="margenMinimo" [min]="0" [max]="100" [maxFractionDigits]="2" locale="en-US" />
          </app-form-field>
          <app-form-field [label]="ui.RESERVE_DAYS" for="vc-reserva" [control]="form.controls.diasReserva" [error]="saving.of('diasReserva')">
            <p-inputNumber inputId="vc-reserva" formControlName="diasReserva" [min]="1" [max]="90" />
          </app-form-field>
          <app-form-field [label]="ui.QUOTE_DAYS" for="vc-cotizacion" [control]="form.controls.diasVigenciaCotizacion" [error]="saving.of('diasVigenciaCotizacion')">
            <p-inputNumber inputId="vc-cotizacion" formControlName="diasVigenciaCotizacion" [min]="1" [max]="365" />
          </app-form-field>
          <app-form-field [label]="ui.NUMBERING" for="vc-numeracion" [control]="form.controls.numeracion" [error]="saving.of('numeracion')">
            <p-select inputId="vc-numeracion" formControlName="numeracion" [options]="numberings" optionLabel="label" optionValue="value" />
          </app-form-field>
        </div>
        <div class="checks">
          <label><p-checkbox formControlName="permitirBackorder" [binary]="true" /> {{ ui.BACKORDER }}</label>
          <label><p-checkbox formControlName="exigirCobro" [binary]="true" /> {{ ui.REQUIRE_PAYMENT }}</label>
        </div>
        @if (canEdit()) {
          <p-button type="submit" [label]="ui.SAVE" icon="pi pi-save" [loading]="saving.busy()" />
        }
      </form>
    }
  `,
  styles: `
    form { display: flex; flex-direction: column; gap: 1rem; }
    .checks { display: flex; flex-direction: column; gap: 0.5rem; }
    .checks label { display: flex; align-items: center; gap: 0.5rem; }
  `,
})
export class ConfiguracionVentasPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(PromocionService);
  private readonly session = inject(SessionService);
  private readonly injector = inject(Injector);

  readonly ui = VENTAS_CONFIG_UI;
  readonly numberings = [...VENTAS_CONFIG_UI.NUMBERINGS];
  readonly canEdit = computed(() => this.session.can('ventas.configuracion.gestionar'));
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saved = signal(false);

  readonly form = inject(FormBuilder).group({
    descuentoMaximo: [null as number | null],
    margenMinimo: [null as number | null],
    diasReserva: [7 as number | null, Validators.required],
    diasVigenciaCotizacion: [null as number | null],
    numeracion: inject(FormBuilder).nonNullable.control<NumeracionVentas>('EMPRESA'),
    permitirBackorder: [false],
    exigirCobro: [false],
  });

  readonly saving = command(Object.keys(this.form.controls), this.form);

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.ventas.configuracion().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: config => {
        this.fill(config);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loading.set(false);
        this.loadError.set(errorText(err, this.ui.LOAD_ERROR));
      },
    });
  }

  save(): void {
    if (!this.canEdit()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    this.saved.set(false);
    this.saving.run(this.ventas.guardarConfiguracion({
      descuentoMaximo: value.descuentoMaximo,
      // The server keeps the minimum when it is absent; a negative value clears it.
      margenMinimo: value.margenMinimo ?? -1,
      diasReserva: value.diasReserva!,
      numeracion: value.numeracion,
      ...(value.diasVigenciaCotizacion ? { diasVigenciaCotizacion: value.diasVigenciaCotizacion } : {}),
      permitirBackorder: !!value.permitirBackorder,
      exigirCobro: !!value.exigirCobro,
    }), config => {
      this.saved.set(true);
      this.fill(config);
    });
  }

  private fill(config: ConfiguracionVentas): void {
    this.form.reset({
      descuentoMaximo: config.descuentoMaximo,
      margenMinimo: config.margenMinimo ?? null,
      diasReserva: config.diasReserva,
      diasVigenciaCotizacion: config.diasVigenciaCotizacion ?? null,
      numeracion: config.numeracion,
      permitirBackorder: !!config.permitirBackorder,
      exigirCobro: !!config.exigirCobro,
    });
    if (!this.canEdit()) this.form.disable();
  }
}
