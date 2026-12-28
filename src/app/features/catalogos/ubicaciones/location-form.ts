import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActualizarUbicacionRequest, CrearUbicacionRequest, UbicacionResponse } from '@core/models';

const text = (max: number) => new FormControl('', { nonNullable: true, validators: [Validators.maxLength(max)] });
const measure = () => new FormControl<number | null>(null, [Validators.min(0)]);
const flag = (value: boolean) => new FormControl(value, { nonNullable: true });

export function locationForm() {
  return new FormGroup({
    nodoId: new FormControl<number | null>(null),
    posicion: text(20),
    codigo: text(50),
    nombre: text(200),
    zona: text(30),
    pasillo: text(20),
    estante: text(20),
    nivel: text(20),
    tipoUbicacion: new FormControl('GENERAL', { nonNullable: true }),
    tipoZona: new FormControl<string | null>(null),
    permitePicking: flag(true),
    permiteReserva: flag(true),
    permiteCuarentena: flag(false),
    maximoContenedores: new FormControl<number | null>(null, [Validators.min(1)]),
    subzona: text(30),
    ambiente: text(20),
    anchoCm: measure(),
    altoCm: measure(),
    profundidadCm: measure(),
    volumenMaximoM3: measure(),
    pesoMaximoKg: measure(),
    codigoBarras: text(100),
  });
}

export type LocationForm = ReturnType<typeof locationForm>;
export type LocationValue = ReturnType<LocationForm['getRawValue']>;

const ROUTE_TEXT = ['zona', 'pasillo', 'estante', 'nivel'] as const;
const TEXTS = ['subzona', 'posicion', 'ambiente'] as const;
const NUMBERS = ['maximoContenedores', 'anchoCm', 'altoCm', 'profundidadCm', 'volumenMaximoM3', 'pesoMaximoKg'] as const;
const FLAGS = ['permitePicking', 'permiteReserva', 'permiteCuarentena'] as const;

const clean = (value: string | null | undefined): string | undefined => value?.trim() || undefined;

/** Enough to identify the location: its own code, or a node and a position to build one. */
export function hasIdentity(value: LocationValue): boolean {
  return !!clean(value.codigo) || (value.nodoId != null && !!clean(value.posicion));
}

export function createRequest(bodegaId: number, value: LocationValue): CrearUbicacionRequest {
  const request: CrearUbicacionRequest = {
    bodegaId,
    codigo: clean(value.codigo),
    nombre: clean(value.nombre),
    codigoBarras: clean(value.codigoBarras),
    tipoUbicacion: value.tipoUbicacion || undefined,
    tipoZona: value.tipoZona ?? undefined,
    nodoId: value.nodoId ?? undefined,
    permitePicking: value.permitePicking,
    permiteReserva: value.permiteReserva,
    permiteCuarentena: value.permiteCuarentena,
  };
  // With a node the server derives the route from it.
  const texts = value.nodoId == null ? [...ROUTE_TEXT, ...TEXTS] : TEXTS;
  texts.forEach(field => request[field] = clean(value[field]));
  NUMBERS.forEach(field => request[field] = value[field] ?? undefined);
  return JSON.parse(JSON.stringify(request)) as CrearUbicacionRequest;
}

/** Only what changed is sent; what was emptied goes in `limpiar`. */
export function updateRequest(original: UbicacionResponse, value: LocationValue): ActualizarUbicacionRequest {
  const request: ActualizarUbicacionRequest = {};
  const cleared: string[] = [];
  const nombre = clean(value.nombre);
  if (nombre && nombre !== original.nombre) request.nombre = nombre;
  if (value.tipoUbicacion && value.tipoUbicacion !== (original.tipoUbicacion ?? 'GENERAL')) request.tipoUbicacion = value.tipoUbicacion;

  const textFields: readonly ((typeof ROUTE_TEXT)[number] | (typeof TEXTS)[number] | 'tipoZona')[] =
    value.nodoId == null && original.nodoId == null ? [...ROUTE_TEXT, ...TEXTS, 'tipoZona'] : [...TEXTS, 'tipoZona'];
  textFields.forEach(field => {
    const next = clean(value[field]);
    const previous = clean(original[field]);
    if (next === previous) return;
    if (next) request[field] = next; else cleared.push(field);
  });
  NUMBERS.forEach(field => {
    const next = value[field];
    const previous = original[field] ?? null;
    if (next === previous) return;
    if (next != null) request[field] = next; else cleared.push(field);
  });
  FLAGS.forEach(field => {
    if (value[field] !== (original[field] ?? field !== 'permiteCuarentena')) request[field] = value[field];
  });
  if (value.nodoId !== (original.nodoId ?? null)) {
    if (value.nodoId != null) request.nodoId = value.nodoId; else cleared.push('nodoId');
  }
  if (cleared.length) request.limpiar = cleared;
  return request;
}

export function formValue(location: UbicacionResponse): LocationValue {
  return {
    nodoId: location.nodoId ?? null,
    posicion: location.posicion ?? '',
    codigo: location.codigo,
    nombre: location.nombre ?? '',
    zona: location.zona ?? '',
    pasillo: location.pasillo ?? '',
    estante: location.estante ?? '',
    nivel: location.nivel ?? '',
    tipoUbicacion: location.tipoUbicacion ?? 'GENERAL',
    tipoZona: location.tipoZona ?? null,
    permitePicking: location.permitePicking ?? true,
    permiteReserva: location.permiteReserva ?? true,
    permiteCuarentena: location.permiteCuarentena ?? false,
    maximoContenedores: location.maximoContenedores ?? null,
    subzona: location.subzona ?? '',
    ambiente: location.ambiente ?? '',
    anchoCm: location.anchoCm ?? null,
    altoCm: location.altoCm ?? null,
    profundidadCm: location.profundidadCm ?? null,
    volumenMaximoM3: location.volumenMaximoM3 ?? null,
    pesoMaximoKg: location.pesoMaximoKg ?? null,
    codigoBarras: location.codigoBarras ?? '',
  };
}
