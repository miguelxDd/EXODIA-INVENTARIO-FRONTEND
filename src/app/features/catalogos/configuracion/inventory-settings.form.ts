import { AbstractControl, FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { AdjustmentApproval, ExitPolicy, InventorySettings, InventorySettingsChange } from '@core/services/inventory-settings.service';

const whole: ValidatorFn = (control: AbstractControl) =>
  control.value == null || Number.isInteger(control.value) ? null : { pattern: true };

const number = (max: number) =>
  new FormControl<number | null>(null, [Validators.required, Validators.min(1), Validators.max(max), whole]);

const criticalWithinAlert: ValidatorFn = (group: AbstractControl) => {
  const { diasAlertaCritica: critical, diasAlertaVencimiento: alert } = group.value;
  return critical != null && alert != null && critical > alert ? { criticalOverAlert: true } : null;
};

const threshold = () => new FormControl<number | null>(null, [Validators.min(0), Validators.max(999_999_999_999)]);

const thresholdRequired: ValidatorFn = (group: AbstractControl) => {
  const { ajusteAprobacion: mode, ajusteUmbralUnidades: units, ajusteUmbralValor: value } = group.value;
  return mode === 'SOBRE_UMBRAL' && units == null && value == null ? { thresholdRequired: true } : null;
};

export function inventorySettingsForm() {
  return new FormGroup({
    politicaSalida: new FormControl<ExitPolicy>('FEFO', { nonNullable: true }),
    venderVencidos: new FormControl(false, { nonNullable: true }),
    reservarTraslados: new FormControl(false, { nonNullable: true }),
    reusarCodigo: new FormControl(true, { nonNullable: true }),
    expiracionReservaHoras: number(87_600),
    diasAlertaVencimiento: number(3650),
    diasAlertaCritica: number(3650),
    barcodePrefijo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(20), Validators.pattern(/^[A-Za-z0-9-]+$/)],
    }),
    barcodeLongitudPadding: number(18),
    ajusteAprobacion: new FormControl<AdjustmentApproval>('NUNCA', { nonNullable: true }),
    ajusteUmbralUnidades: threshold(),
    ajusteUmbralValor: threshold(),
  }, { validators: [criticalWithinAlert, thresholdRequired] });
}

export type InventorySettingsForm = ReturnType<typeof inventorySettingsForm>;

/** The PATCH only carries what differs from what is saved. */
export function changedSettings(form: InventorySettingsForm, saved: InventorySettings): InventorySettingsChange {
  const { ajusteAprobacion, ajusteUmbralUnidades, ajusteUmbralValor, ...rest } = form.getRawValue();
  const change = Object.fromEntries(
    Object.entries(rest).filter(([key, value]) => value !== saved[key as keyof InventorySettings]),
  ) as InventorySettingsChange;
  const overThreshold = ajusteAprobacion === 'SOBRE_UMBRAL';
  const approvalChanged = ajusteAprobacion !== saved.ajusteAprobacion
    || (overThreshold && (ajusteUmbralUnidades !== saved.ajusteUmbralUnidades || ajusteUmbralValor !== saved.ajusteUmbralValor));
  if (!approvalChanged) return change;
  // The server replaces both thresholds with the ones sent, so the whole rule travels together.
  return {
    ...change,
    ajusteAprobacion,
    ...(overThreshold && ajusteUmbralUnidades != null && { ajusteUmbralUnidades }),
    ...(overThreshold && ajusteUmbralValor != null && { ajusteUmbralValor }),
  };
}
