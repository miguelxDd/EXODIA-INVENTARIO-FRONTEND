import { FormControl, FormGroup, Validators } from '@angular/forms';
import type { AjusteImpresion, PlantillaDocumento, PrintFormat } from '@core/models';

export const PRINTABLE_TYPES = ['01', '03', '04', '05', '06', '07', '14', '15'] as const;

const flag = (value = true) => new FormControl(value, { nonNullable: true });
const text = (max: number) => new FormControl('', { nonNullable: true, validators: [Validators.maxLength(max)] });
const optional = <T>() => new FormControl<T | null>(null);

export function designForm() {
  return new FormGroup({
    formato: new FormControl<PrintFormat>('CARTA', { nonNullable: true }),
    colorAcento: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^#[0-9A-Fa-f]{6}$/)] }),
    tipografia: new FormControl<PlantillaDocumento['tipografia']>('HELVETICA', { nonNullable: true }),
    mostrarCodigo: flag(),
    mostrarLoteVencimiento: flag(),
    mostrarObservaciones: flag(),
    mostrarCondicionesPago: flag(),
    mostrarDatosBancarios: flag(false),
    mostrarEntregadoRecibido: flag(false),
    datosBancarios: text(500),
    leyendaEncabezado: text(200),
    pie: text(500),
    agradecimiento: text(200),
    politicaDevoluciones: text(1000),
  });
}

export function printForm() {
  return new FormGroup({
    formato: optional<PrintFormat>(),
    formatoCorreo: optional<PrintFormat>(),
    formatosPorTipo: new FormGroup(Object.fromEntries(PRINTABLE_TYPES.map(type => [type, optional<PrintFormat>()]))),
    mensajeEncabezado: text(200),
    mensajePie: text(500),
    mostrarLogo: optional<boolean>(),
    mostrarNombreComercial: optional<boolean>(),
    mostrarDesglose: optional<boolean>(),
    copias: optional<number>(),
    impresionAutomatica: optional<boolean>(),
  });
}

export function toTemplate(form: ReturnType<typeof designForm>, tipoDte: string | null, version: number | null): PlantillaDocumento {
  const value = form.getRawValue();
  return {
    ...value,
    tipoDte,
    version,
    colorAcento: value.colorAcento || null,
    datosBancarios: value.datosBancarios || null,
    leyendaEncabezado: value.leyendaEncabezado || null,
    pie: value.pie || null,
    agradecimiento: value.agradecimiento || null,
    politicaDevoluciones: value.politicaDevoluciones || null,
  };
}

export function toSettings(form: ReturnType<typeof printForm>, scope: Scope, version: number | null): AjusteImpresion {
  const value = form.getRawValue();
  const formats = Object.entries(value.formatosPorTipo).filter((entry): entry is [string, PrintFormat] => !!entry[1]);
  return {
    ...value,
    codEstablecimiento: scope.codEstablecimiento,
    codPuntoVenta: scope.codPuntoVenta,
    formatosPorTipo: Object.fromEntries(formats),
    mensajeEncabezado: value.mensajeEncabezado || null,
    mensajePie: value.mensajePie || null,
    version,
  };
}

export interface Scope {
  key: string;
  label: string;
  codEstablecimiento: string | null;
  codPuntoVenta: string | null;
}

export const scopeKey = (establishment: string | null, point: string | null) => `${establishment ?? ''}/${point ?? ''}`;
