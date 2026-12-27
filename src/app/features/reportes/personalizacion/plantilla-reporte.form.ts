import { AbstractControl, FormArray, FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import type {
  CampoPlantilla, FirmaReporte, OrientacionPagina, OrigenPlantilla, PlantillaReporte, PlantillaReporteResuelta,
  ReporteColumna, TamanoPagina,
} from '@core/models';
import { notBlank } from '@shared/forms/form-validators';

export const TEMPLATE_LIMITS = {
  titulo: 120,
  mensajeEncabezado: 200,
  mensajePie: 500,
  cargo: 60,
  nombre: 80,
  firmas: 3,
} as const;

export interface ColumnState {
  codigo: string;
  visible: boolean;
}

export interface ColumnRow extends ReporteColumna {
  visible: boolean;
}

type FieldKind = 'text' | 'flag' | 'choice' | 'list';

const FIELD_KINDS: Record<CampoPlantilla, FieldKind> = {
  titulo: 'text',
  mensajeEncabezado: 'text',
  mensajePie: 'text',
  mostrarLogo: 'flag',
  mostrarDatosEmpresa: 'flag',
  tamanoPagina: 'choice',
  orientacion: 'choice',
  columnas: 'list',
  firmas: 'list',
  mostrarFechaGeneracion: 'flag',
  numerarPaginas: 'flag',
};

export const TEMPLATE_FIELDS = Object.keys(FIELD_KINDS) as CampoPlantilla[];

type Value<K extends CampoPlantilla> = NonNullable<PlantillaReporte[K]>;

export interface InheritedValue<K extends CampoPlantilla = CampoPlantilla> {
  value: Value<K> | null;
  origin: Exclude<OrigenPlantilla, 'PROPIA'>;
  /** False when the scope overrides a system value the API does not expose. */
  known: boolean;
}

export type Inheritance = { [K in CampoPlantilla]: InheritedValue<K> };

export interface FieldView<K extends CampoPlantilla = CampoPlantilla> {
  value: Value<K> | null;
  own: boolean;
  origin: OrigenPlantilla;
  canReset: boolean;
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
    columnas: new FormControl<ColumnState[] | null>(null, { validators: [atLeastOneVisible] }),
    firmas: new FormArray<SignatureForm>([]),
  });
}

export type TemplateForm = ReturnType<typeof templateForm>;
export type TemplateValue = ReturnType<TemplateForm['getRawValue']>;

/** Loads the scope's own values; everything else stays empty and is inherited. */
export function fillTemplateForm(form: TemplateForm, own: PlantillaReporte | null, available: readonly ReporteColumna[]): void {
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
    version,
  };
}

const isSet = (value: unknown) => value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0);

/**
 * What each field would show without this scope's own value. A report inherits from the company scope;
 * the company scope inherits from the system.
 */
export function inheritance(scope: PlantillaReporteResuelta, company: PlantillaReporteResuelta | null): Inheritance {
  const entries = TEMPLATE_FIELDS.map(field => {
    const origin = scope.origen[field] ?? 'SISTEMA';
    if (origin !== 'PROPIA') return [field, inherited(scope.efectiva[field], origin, true)];
    if (scope.reporte && company) {
      const parent = company.origen[field] ?? 'SISTEMA';
      return [field, inherited(company.efectiva[field], parent === 'SISTEMA' ? 'SISTEMA' : 'EMPRESA', true)];
    }
    return [field, inherited(null, 'SISTEMA', false)];
  });
  return Object.fromEntries(entries) as Inheritance;
}

function inherited(value: unknown, origin: Exclude<OrigenPlantilla, 'PROPIA'>, known: boolean): InheritedValue {
  return { value: isSet(value) ? value as InheritedValue['value'] : null, origin, known };
}

export function fieldViews(request: PlantillaReporte, inheritedValues: Inheritance): TemplateViews {
  const entries = TEMPLATE_FIELDS.map(field => {
    const own = isSet(request[field]);
    const parent = inheritedValues[field];
    const view: FieldView = {
      own,
      value: own ? request[field] as FieldView['value'] : parent.value,
      origin: own ? 'PROPIA' : parent.origin,
      // A switch cannot show a value the API did not send, so it keeps its own value until saved.
      canReset: own && (parent.known || FIELD_KINDS[field] !== 'flag'),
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
