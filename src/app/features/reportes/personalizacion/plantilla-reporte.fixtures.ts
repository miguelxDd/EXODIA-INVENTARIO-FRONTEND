import type { PlantillaReporte, PlantillaReporteResuelta, ReporteColumna } from '@core/models';

export const COLUMNS: ReporteColumna[] = [
  { codigo: 'fecha', titulo: 'Fecha', obligatoria: true },
  { codigo: 'documento', titulo: 'Documento', obligatoria: true },
  { codigo: 'proveedor', titulo: 'Proveedor', obligatoria: false },
  { codigo: 'costo', titulo: 'Costo', obligatoria: false },
];

export const emptyTemplate = (extra: Partial<PlantillaReporte> = {}): PlantillaReporte => ({
  reporte: null, titulo: null, mensajeEncabezado: null, mensajePie: null, mostrarLogo: null, mostrarDatosEmpresa: null,
  tamanoPagina: null, orientacion: null, columnas: null, firmas: null, mostrarFechaGeneracion: null, numerarPaginas: null,
  estiloEncabezado: null, densidad: null, mostrarResumen: null, colorAcento: null, marcaAgua: null,
  version: null, ...extra,
});

export const SYSTEM = emptyTemplate({
  mostrarLogo: true, mostrarDatosEmpresa: true, tamanoPagina: 'CARTA', orientacion: 'HORIZONTAL',
  mostrarFechaGeneracion: true, numerarPaginas: true, estiloEncabezado: 'MODERNO', densidad: 'NORMAL',
  mostrarResumen: true, colorAcento: 'MARCA', marcaAgua: 'NINGUNA',
});

export const resolved = (extra: Partial<PlantillaReporteResuelta> = {}): PlantillaReporteResuelta => ({
  reporte: null, personalizable: true, propia: null, origen: {}, columnasDisponibles: [], version: null,
  efectiva: SYSTEM, heredada: SYSTEM,
  ...extra,
});
