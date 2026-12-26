import { AbstractControl, FormControl, ValidatorFn, Validators } from '@angular/forms';

export interface SvAddressControls {
  departamento: FormControl<string>;
  municipio: FormControl<string>;
  distrito: FormControl<string>;
  complemento: FormControl<string>;
}

const requiredWithDepartment: ValidatorFn = (control: AbstractControl) =>
  control.parent?.get('departamento')?.value && !control.value ? { required: true } : null;

const text = (...validators: ValidatorFn[]) => new FormControl('', { nonNullable: true, validators });

/** Spread into a form group, keeping `departamento` first so reset validates the others against it. */
export function svAddressControls(): SvAddressControls {
  return {
    departamento: text(),
    municipio: text(requiredWithDepartment),
    distrito: text(requiredWithDepartment),
    complemento: text(Validators.maxLength(250)),
  };
}
