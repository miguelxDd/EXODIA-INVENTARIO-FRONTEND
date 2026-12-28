import { AbstractControl, FormArray, FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import type {
  AjustesPlantilla, CampoPlantilla, DensidadReporte, EstiloEncabezado, FirmaReporte, MarcaAgua, OrientacionPagina, OrigenPlantilla, PlantillaReporte,
  PlantillaReporteResuelta, ReporteColumna, TamanoPagina,
} from '@core/models';
import { contrastRatio } from '@core/utils/appearance-theme';
import { notBlank } from '@shared/forms/form-validators';

export const TEMPLATE_LIMITS = {
  titulo: 120,
  mensajeEncabezado: 200,
  mensajePie: 500,
  cargo: 60,
  nombre: 80,
  firmas: 3,
} as const;

export const BRAND_ACCENT = 'MARCA';
const ACCENT_PATTERN = /^(MARCA|#[0-9A-Fa-f]{6})$/;

export interface ColumnState {
  codigo: string;
  visible: boolean;
}

export interface ColumnRow extends ReporteColumna {
  visible: boolean;
}

export const TEMPLATE_FIELDS: readonly CampoPlantilla[] = [
  'titulo', 'mensajeEncabezado', 'mensajePie', 'mostrarLogo', 'mostrarDatosEmpresa', 'tamanoPagina', 'orientacion',
  'columnas', 'firmas', 'mostrarFechaGeneracion', 'numerarPaginas', 'estiloEncabezado', 'densidad', 'mostrarResumen',
  'colorAcento', 'marcaAgua',
];

type Value<K extends CampoPlantilla> = NonNullable<PlantillaReporte[K]>;

export interface InheritedValue<K extends CampoPlantilla = CampoPlantilla> {
  value: Value<K> | null;
  origin: Exclude<OrigenPlantilla, 'PROPIA'>;
}

export type Inheritance = { [K in CampoPlantilla]: InheritedValue<K> };

export interface FieldView<K extends CampoPlantilla = CampoPlantilla> {
  value: Value<K> | null;
  own: boolean;
  origin: OrigenPlantilla;
}

export type TemplateViews = { [K in CampoPlantilla]: FieldView<K> };

export type SignatureForm = FormGroup<{ cargo: FormControl<string>; nombre: FormControl<string> }>;

const atLeastOneVisible = (control: AbstractControl<ColumnState[] | null>): ValidationErrors | null =>
  control.value && !control.value.some(column => column.visible) ? { noVisibleColumn: true } : null;

export function signatureForm(signature?: FirmaReporte): SignatureForm {
  return new FormGroup({
    cargo: new FormControl(signature?.cargo ?? '', {
      nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(TEMPLATE_LIMITS.cargo)],
    }),
    nombre: new FormControl(signature?.nombre ?? '', {
      nonNullable: true, validators: [Validators.maxLength(TEMPLATE_LIMITS.nombre)],
    }),
  });
}

export function templateForm() {
  const text = (max: number) => new FormControl('', { nonNullable: true, validators: [Validators.maxLength(max)] });
  const optional = <T>() => new FormControl<T | null>(null);
  return new FormGroup({
    titulo: text(TEMPLATE_LIMITS.titulo),
    mensajeEncabezado: text(TEMPLATE_LIMITS.mensajeEncabezado),
    mensajePie: text(TEMPLATE_LIMITS.mensajePie),
    mostrarLogo: optional<boolean>(),
    mostrarDatosEmpresa: optional<boolean>(),
    tamanoPagina: optional<TamanoPagina>(),
    orientacion: optional<OrientacionPagina>(),
    mostrarFechaGeneracion: optional<boolean>(),
    numerarPaginas: optional<boolean>(),
    estiloEncabezado: optional<EstiloEncabezado>(),
    densidad: optional<DensidadReporte>(),
    mostrarResumen: optional<boolean>(),
    colorAcento: new FormControl<string | null>(null, { validators: [Validators.pattern(ACCENT_PATTERN)] }),
    marcaAgua: optional<MarcaAgua>(),
    columnas: new FormControl<ColumnState[] | null>(null, { validators: [atLeastOneVisible] }),
    firmas: new FormArray<SignatureForm>([]),
  });
}

export type TemplateForm = ReturnType<typeof templateForm>;
export type TemplateValue = ReturnType<TemplateForm['getRawValue']>;

/** Loads the scope's own values; everything else stays empty and is inherited. */
export function fillTemplateForm(form: TemplateForm, own: AjustesPlantilla | null, available: readonly ReporteColumna[]): void {
  form.controls.firmas.clear({ emitEvent: false });
  for (const signature of own?.firmas ?? []) form.controls.firmas.push(signatureForm(signature), { emitEvent: false });
  form.reset({
    titulo: own?.titulo ?? '',
    mensajeEncabezado: own?.mensajeEncabezado ?? '',
    mensajePie: own?.mensajePie ?? '',
    mostrarLogo: own?.mostrarLogo ?? null,
    mostrarDatosEmpresa: own?.mostrarDatosEmpresa ?? null,
    tamanoPagina: own?.tamanoPagina ?? null,
    orientacion: own?.orientacion ?? null,
    mostrarFechaGeneracion: own?.mostrarFechaGeneracion ?? null,
    numerarPaginas: own?.numerarPaginas ?? null,
    estiloEncabezado: own?.estiloEncabezado ?? null,
    densidad: own?.densidad ?? null,
    mostrarResumen: own?.mostrarResumen ?? null,
    colorAcento: own?.colorAcento ?? null,
    marcaAgua: own?.marcaAgua ?? null,
    columnas: own?.columnas?.length ? columnStates(available, own.columnas) : null,
  });
}

const blankToNull = (text: string) => text.trim() || null;

/** Only what this scope sets: empty or null means "inherit". */
export function toTemplateRequest(value: TemplateValue, reporte: string | null, version: number | null): PlantillaReporte {
  const signatures = value.firmas
    .map(f => ({ cargo: f.cargo.trim(), nombre: blankToNull(f.nombre) }))
    .filter(f => f.cargo);
  return {
    reporte,
    titulo: reporte ? blankToNull(value.titulo) : null,
    mensajeEncabezado: blankToNull(value.mensajeEncabezado),
    mensajePie: blankToNull(value.mensajePie),
    mostrarLogo: value.mostrarLogo,
    mostrarDatosEmpresa: value.mostrarDatosEmpresa,
    tamanoPagina: value.tamanoPagina,
    orientacion: value.orientacion,
    columnas: reporte && value.columnas ? value.columnas.filter(c => c.visible).map(c => c.codigo) : null,
    firmas: signatures.length ? signatures : null,
    mostrarFechaGeneracion: value.mostrarFechaGeneracion,
    numerarPaginas: value.numerarPaginas,
    estiloEncabezado: value.estiloEncabezado,
    densidad: value.densidad,
    mostrarResumen: value.mostrarResumen,
    colorAcento: value.colorAcento,
    marcaAgua: value.marcaAgua,
    version,
  };
}

/** The request a scope's stored values produce, comparable with the one built from the form. */
export function ownTemplateRequest(
  own: AjustesPlantilla | null, available: readonly ReporteColumna[], reporte: string | null,
): PlantillaReporte {
  const form = templateForm();
  fillTemplateForm(form, own, available);
  return toTemplateRequest(form.getRawValue(), reporte, null);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function changedFields(edited: PlantillaReporte, loaded: PlantillaReporte): CampoPlantilla[] {
  return TEMPLATE_FIELDS.filter(field => !same(edited[field], loaded[field]));
}

/** The server darkens light accents so they stay readable on paper; thumbnails do the same. */
export function printableAccent(color: string): string {
  let channels = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const hex = () => `#${channels.map(c => c.toString(16).padStart(2, '0')).join('')}`;
  while (contrastRatio(hex(), '#ffffff') < 4.5) channels = channels.map(c => Math.floor(c * .85));
  return hex();
}

/** After a conflict, the fields the person changed over what they loaded win; the rest take the current version. */
export function keepEdits(edited: PlantillaReporte, loaded: PlantillaReporte, current: PlantillaReporte): AjustesPlantilla {
  const entries = TEMPLATE_FIELDS.map(field => [field, same(edited[field], loaded[field]) ? current[field] : edited[field]]);
  return Object.fromEntries(entries) as AjustesPlantilla;
}

const isSet = (value: unknown) => value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0);

/**
 * The value each field returns to when restored, and the scope it comes from. The API resolves the value;
 * a report learns whether it comes from the company from the company scope's own origin.
 */
export function inheritance(scope: PlantillaReporteResuelta, company: PlantillaReporteResuelta | null): Inheritance {
  const entries = TEMPLATE_FIELDS.map(field => {
    const current = scope.origen[field] ?? 'SISTEMA';
    const origin = current !== 'PROPIA' ? current
      : scope.reporte && company?.origen[field] === 'PROPIA' ? 'EMPRESA' : 'SISTEMA';
    const value = scope.heredada[field];
    return [field, { value: isSet(value) ? value : null, origin }];
  });
  return Object.fromEntries(entries) as Inheritance;
}

export function fieldViews(request: PlantillaReporte, inheritedValues: Inheritance): TemplateViews {
  const entries = TEMPLATE_FIELDS.map(field => {
    const own = isSet(request[field]);
    const parent = inheritedValues[field];
    const view: FieldView = {
      own,
      value: own ? request[field] as FieldView['value'] : parent.value,
      origin: own ? 'PROPIA' : parent.origin,
    };
    return [field, view];
  });
  return Object.fromEntries(entries) as TemplateViews;
}

/** Visible columns in their order first, then the hidden ones in catalog order. */
export function columnStates(available: readonly ReporteColumna[], visibleCodes: readonly string[] | null): ColumnState[] {
  const known = new Set(available.map(c => c.codigo));
  const codes = (visibleCodes?.length ? visibleCodes : available.map(c => c.codigo)).filter(code => known.has(code));
  const visible = new Set(codes);
  return [
    ...codes.map(codigo => ({ codigo, visible: true })),
    ...available.filter(c => !visible.has(c.codigo)).map(c => ({ codigo: c.codigo, visible: c.obligatoria })),
  ];
}

export function columnRows(available: readonly ReporteColumna[], state: readonly ColumnState[]): ColumnRow[] {
  const byCode = new Map(available.map(c => [c.codigo, c]));
  return state
    .filter(c => byCode.has(c.codigo))
    .map(c => ({ ...byCode.get(c.codigo)!, visible: c.visible }));
}

export function moveColumn(state: readonly ColumnState[], from: number, to: number): ColumnState[] {
  if (from === to || from < 0 || to < 0 || from >= state.length || to >= state.length) return [...state];
  const next = [...state];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function setColumnVisible(
  state: readonly ColumnState[], available: readonly ReporteColumna[], codigo: string, visible: boolean,
): ColumnState[] {
  const locked = available.some(c => c.codigo === codigo && c.obligatoria);
  if (locked && !visible) return [...state];
  return state.map(c => c.codigo === codigo ? { ...c, visible } : c);
}
