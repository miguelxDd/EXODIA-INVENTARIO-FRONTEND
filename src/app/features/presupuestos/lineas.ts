import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { LineaPresupuesto } from '@core/models/presupuestos.model';
import { mesesDe } from '@core/utils/periodo';

export interface FilaClave {
  cuenta: string;
  centroCostoId: number | null;
  proyectoId: number | null;
  sucursalId: number | null;
}

export type FilaForm = FormGroup<{
  clave: FormControl<FilaClave>;
  meses: FormArray<FormControl<number | null>>;
}>;

export const claveDe = (f: FilaClave) => [f.cuenta, f.centroCostoId, f.proyectoId, f.sucursalId].join('|');

const AMOUNT = /^\d{1,16}(\.\d{1,2})?$/;
const amount = (control: { value: number | null }) =>
  control.value === null || control.value === undefined || `${control.value}` === '' || AMOUNT.test(`${control.value}`)
    ? null : { pattern: true };

export function nuevaFila(clave: FilaClave, importes: readonly (number | null)[] = []): FilaForm {
  return new FormGroup({
    clave: new FormControl<FilaClave>(clave, { nonNullable: true, validators: Validators.required }),
    meses: new FormArray(Array.from({ length: 12 }, (_, i) => new FormControl<number | null>(importes[i] ?? null, amount))),
  });
}

export function filasDe(lineas: readonly LineaPresupuesto[], ejercicio: number): FilaForm[] {
  const meses = mesesDe(ejercicio);
  const filas = new Map<string, { clave: FilaClave; importes: (number | null)[] }>();
  for (const { cuenta, centroCostoId, proyectoId, sucursalId, periodo, importe } of lineas) {
    const clave: FilaClave = { cuenta, centroCostoId, proyectoId, sucursalId };
    const key = claveDe(clave);
    const fila = filas.get(key) ?? { clave, importes: meses.map(() => null) };
    fila.importes[meses.indexOf(periodo)] = importe;
    filas.set(key, fila);
  }
  return [...filas.values()].map(f => nuevaFila(f.clave, f.importes));
}

export function lineasDe(filas: readonly FilaForm[], ejercicio: number): LineaPresupuesto[] {
  const meses = mesesDe(ejercicio);
  return filas.flatMap(fila => {
    const { clave, meses: importes } = fila.getRawValue();
    return importes.flatMap((importe, i) => importe === null || `${importe}` === ''
      ? [] : [{ ...clave, periodo: meses[i], importe: Number(importe) }]);
  });
}

export const totalDe = (importes: readonly (number | null)[]) =>
  Math.round(importes.reduce<number>((sum, v) => sum + (Number(v) || 0), 0) * 100) / 100;
