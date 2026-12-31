import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { DefinicionRegla, LineaRegla, Sentido, VersionReglaRequest, VersionRegla } from '@core/models';
import { notBlank } from '@shared/forms/form-validators';

const required = () => new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] });

export const pairGroup = (clave = '', valor = '') => new FormGroup({
  clave: new FormControl(clave, { nonNullable: true, validators: [Validators.required, notBlank] }),
  valor: new FormControl(valor, { nonNullable: true, validators: [Validators.required, notBlank] }),
});

export type PairForm = ReturnType<typeof pairGroup>;

export const pairsToRecord = (pairs: readonly { clave: string; valor: string }[]): Record<string, string> =>
  Object.fromEntries(pairs.map(p => [p.clave.trim(), p.valor.trim()]));

export function ruleLineGroup(line?: LineaRegla) {
  const group = new FormGroup({
    sentido: new FormControl<Sentido>(line?.sentido ?? 'DEBE', { nonNullable: true }),
    modo: new FormControl<'fija' | 'mapa'>(line?.mapeo ? 'mapa' : 'fija', { nonNullable: true }),
    cuenta: new FormControl<string | null>(line?.cuenta ?? null),
    atributo: new FormControl(line?.mapeo?.atributo ?? '', { nonNullable: true }),
    mapa: new FormArray(Object.entries(line?.mapeo?.cuentas ?? {}).map(([k, v]) => pairGroup(k, v))),
    importe: new FormControl(line?.importe ?? '', {
      nonNullable: true, validators: [Validators.required, Validators.pattern(/^[a-zA-Z]+([+-][a-zA-Z]+)*$/)],
    }),
    opcional: new FormControl(line?.opcional ?? false, { nonNullable: true }),
  });
  return group;
}

export type RuleLineForm = ReturnType<typeof ruleLineGroup>;

export function ruleForm() {
  return new FormGroup({
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[a-z0-9._-]{1,60}$/)] }),
    nombre: required(),
    tipoEvento: new FormControl('', {
      nonNullable: true, validators: [Validators.required, Validators.pattern(/^[a-z0-9-]{1,40}(\.[a-z0-9-]{1,40}){2,4}$/)],
    }),
    vigenteDesde: required(),
    vigenteHasta: new FormControl('', { nonNullable: true }),
    prioridad: new FormControl<number>(0, { nonNullable: true }),
    condiciones: new FormArray<PairForm>([]),
    concepto: new FormControl('', { nonNullable: true }),
    lineas: new FormArray<RuleLineForm>([ruleLineGroup(), ruleLineGroup()]),
  });
}

export type RuleForm = ReturnType<typeof ruleForm>;

export function fillRuleForm(form: RuleForm, version: VersionRegla): void {
  const definition = version.definicion;
  form.controls.condiciones.clear();
  Object.entries(definition.condiciones ?? {}).forEach(([k, v]) => form.controls.condiciones.push(pairGroup(k, v)));
  form.controls.lineas.clear();
  definition.lineas.forEach(line => form.controls.lineas.push(ruleLineGroup(line)));
  form.patchValue({
    vigenteDesde: version.vigenteDesde, vigenteHasta: version.vigenteHasta ?? '', prioridad: version.prioridad,
    concepto: definition.concepto ?? '',
  });
}

export function versionRequest(form: RuleForm): VersionReglaRequest {
  const value = form.getRawValue();
  const definicion: DefinicionRegla = {
    condiciones: value.condiciones.length ? pairsToRecord(value.condiciones) : null,
    concepto: value.concepto.trim() || null,
    lineas: value.lineas.map(line => ({
      sentido: line.sentido,
      cuenta: line.modo === 'fija' ? line.cuenta : null,
      mapeo: line.modo === 'mapa' ? { atributo: line.atributo.trim(), cuentas: pairsToRecord(line.mapa) } : null,
      importe: line.importe,
      opcional: line.opcional,
    })),
  };
  return { vigenteDesde: value.vigenteDesde, vigenteHasta: value.vigenteHasta || null, prioridad: value.prioridad, definicion };
}

/** A line needs its account, or the attribute and at least one mapped value. */
export const completeLines = (form: RuleForm): boolean => form.getRawValue().lineas.every(line =>
  line.modo === 'fija' ? !!line.cuenta : !!line.atributo.trim() && line.mapa.length > 0);

/** Names the simulation has to ask for, taken from the definition itself. */
export function definitionInputs(definition: DefinicionRegla): { importes: string[]; atributos: string[] } {
  const importes = new Set(definition.lineas.flatMap(l => l.importe.split(/[+-]/)));
  const atributos = new Set([...Object.keys(definition.condiciones ?? {}),
    ...definition.lineas.flatMap(l => l.mapeo ? [l.mapeo.atributo] : [])]);
  return { importes: [...importes], atributos: [...atributos] };
}
