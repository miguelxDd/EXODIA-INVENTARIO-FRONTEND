import { AbstractControl, FormControl, FormGroup, ValidationErrors } from '@angular/forms';
import { RespaldoRequest } from '@core/models';

export type RespaldoForm = ReturnType<typeof respaldoForm>;

const FIELDS = ['tipo', 'numero', 'fecha'] as const;

/** The document is optional unless `required`; once started, its three fields go together. */
export function respaldoForm(required = false) {
  return new FormGroup({
    tipo: new FormControl<string | null>(null),
    numero: new FormControl('', { nonNullable: true }),
    fecha: new FormControl<Date | null>(null),
    terceroId: new FormControl<number | null>(null),
  }, { validators: group => completeDocument(group, required) });
}

function completeDocument(group: AbstractControl, required: boolean): ValidationErrors | null {
  const missing = FIELDS.filter(name => {
    const value = group.get(name)?.value;
    return typeof value === 'string' ? !value.trim() : !value;
  });
  return missing.length === 0 || (!required && missing.length === FIELDS.length) ? null : { incompleteDocument: missing };
}

const isoDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function respaldoRequest(form: RespaldoForm): RespaldoRequest {
  const { tipo, numero, fecha, terceroId } = form.getRawValue();
  return {
    ...(tipo && fecha && numero.trim() && { documento: { tipo, numero: numero.trim(), fecha: isoDate(fecha) } }),
    ...(terceroId != null && { terceroId }),
  };
}
