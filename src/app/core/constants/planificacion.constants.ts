import type { Driver, EstadoVersionEscenario, Rubro, TipoEscenario } from '@core/models/planificacion.model';

export const TIPO_ESCENARIO: Readonly<Record<TipoEscenario, string>> = {
  BASE: 'Base', OPTIMISTA: 'Optimista', PESIMISTA: 'Pesimista', OTRO: 'Otro',
};

export const ESCENARIO_ESTADO: Readonly<Record<EstadoVersionEscenario, string>> = {
  BORRADOR: 'Borrador', CALCULADA: 'Calculada', APROBADA: 'Aprobada',
};

export const ESCENARIO_SEVERITY = { BORRADOR: 'secondary', CALCULADA: 'info', APROBADA: 'success' } as const;

export const DRIVERS: Readonly<Record<Driver, { label: string; unit: string }>> = {
  CRECIMIENTO_INGRESOS: { label: 'Crecimiento de ingresos', unit: '% mensual' },
  COSTO_SOBRE_INGRESOS: { label: 'Costo sobre ingresos', unit: '% de ingresos' },
  CRECIMIENTO_GASTOS: { label: 'Crecimiento de gastos', unit: '% mensual' },
  DIAS_COBRO: { label: 'Días de cobro', unit: 'días' },
  DIAS_INVENTARIO: { label: 'Días de inventario', unit: 'días' },
  DIAS_PAGO: { label: 'Días de pago', unit: 'días' },
  CAPEX: { label: 'Inversión en activos fijos', unit: 'USD por mes' },
  DEPRECIACION: { label: 'Depreciación', unit: 'USD por mes' },
  DEUDA_NUEVA: { label: 'Deuda nueva', unit: 'USD por mes' },
  AMORTIZACION: { label: 'Amortización de deuda', unit: 'USD por mes' },
  TASA_INTERES_ANUAL: { label: 'Tasa de interés', unit: '% anual' },
  TASA_IMPUESTO: { label: 'Tasa de impuesto', unit: '% sobre utilidad' },
  DIVIDENDOS: { label: 'Dividendos', unit: 'USD por mes' },
};

export const RUBROS: Readonly<Record<Rubro, string>> = {
  EFECTIVO: 'Efectivo', CXC: 'Cuentas por cobrar', INVENTARIO: 'Inventario', OTRO_ACTIVO_CORRIENTE: 'Otro activo corriente',
  ACTIVO_FIJO: 'Activo fijo', OTRO_ACTIVO: 'Otro activo', CXP: 'Proveedores', IMPUESTOS: 'Impuestos por pagar',
  DEUDA: 'Deuda', OTRO_PASIVO: 'Otro pasivo', PATRIMONIO: 'Patrimonio', INGRESOS: 'Ingresos', COSTO: 'Costo',
  GASTO: 'Gasto', DEPRECIACION: 'Depreciación',
};

export type CifraTipo = 'dinero' | 'veces' | 'dias' | 'porcentaje';

export const ESTADOS_PROYECTADOS: readonly {
  id: 'resultado' | 'balance' | 'flujo' | 'indicadores';
  label: string;
  rows: readonly { key: string; label: string; type?: CifraTipo; strong?: boolean }[];
}[] = [
  {
    id: 'resultado', label: 'Resultados', rows: [
      { key: 'ingresos', label: 'Ingresos' }, { key: 'costo', label: 'Costo' },
      { key: 'margenBruto', label: 'Margen bruto', strong: true }, { key: 'gastos', label: 'Gastos' },
      { key: 'ebitda', label: 'EBITDA', strong: true }, { key: 'depreciacion', label: 'Depreciación' },
      { key: 'intereses', label: 'Intereses' }, { key: 'impuesto', label: 'Impuesto' },
      { key: 'utilidad', label: 'Utilidad', strong: true },
    ],
  },
  {
    id: 'balance', label: 'Balance', rows: [
      { key: 'efectivo', label: 'Efectivo' }, { key: 'cxc', label: 'Cuentas por cobrar' }, { key: 'inventario', label: 'Inventario' },
      { key: 'otroActivoCorriente', label: 'Otro activo corriente' }, { key: 'activoFijo', label: 'Activo fijo' },
      { key: 'otroActivo', label: 'Otro activo' }, { key: 'totalActivo', label: 'Total activo', strong: true },
      { key: 'cxp', label: 'Proveedores' }, { key: 'impuestos', label: 'Impuestos por pagar' }, { key: 'deuda', label: 'Deuda' },
      { key: 'otroPasivo', label: 'Otro pasivo' }, { key: 'totalPasivo', label: 'Total pasivo', strong: true },
      { key: 'patrimonio', label: 'Patrimonio', strong: true }, { key: 'descuadre', label: 'Descuadre' },
    ],
  },
  {
    id: 'flujo', label: 'Flujo de caja', rows: [
      { key: 'utilidad', label: 'Utilidad' }, { key: 'depreciacion', label: 'Depreciación' },
      { key: 'variacionCxc', label: 'Variación de cuentas por cobrar' }, { key: 'variacionInventario', label: 'Variación de inventario' },
      { key: 'variacionCxp', label: 'Variación de proveedores' }, { key: 'operacion', label: 'Flujo de operación', strong: true },
      { key: 'inversion', label: 'Flujo de inversión', strong: true }, { key: 'deudaNueva', label: 'Deuda nueva' },
      { key: 'amortizacion', label: 'Amortización' }, { key: 'dividendos', label: 'Dividendos' },
      { key: 'financiamiento', label: 'Flujo de financiamiento', strong: true },
      { key: 'efectivoInicial', label: 'Efectivo inicial' }, { key: 'efectivoFinal', label: 'Efectivo final', strong: true },
    ],
  },
  {
    id: 'indicadores', label: 'Indicadores', rows: [
      { key: 'razonCorriente', label: 'Razón corriente', type: 'veces' }, { key: 'pruebaAcida', label: 'Prueba ácida', type: 'veces' },
      { key: 'capitalTrabajo', label: 'Capital de trabajo' }, { key: 'diasCobro', label: 'Días de cobro', type: 'dias' },
      { key: 'diasInventario', label: 'Días de inventario', type: 'dias' }, { key: 'diasPago', label: 'Días de pago', type: 'dias' },
      { key: 'cicloEfectivo', label: 'Ciclo de efectivo', type: 'dias' }, { key: 'margenBruto', label: 'Margen bruto', type: 'porcentaje' },
      { key: 'margenOperativo', label: 'Margen operativo', type: 'porcentaje' }, { key: 'margenNeto', label: 'Margen neto', type: 'porcentaje' },
      { key: 'endeudamiento', label: 'Endeudamiento', type: 'porcentaje' }, { key: 'roa', label: 'ROA anualizado', type: 'porcentaje' },
      { key: 'roe', label: 'ROE anualizado', type: 'porcentaje' }, { key: 'coberturaIntereses', label: 'Cobertura de intereses', type: 'veces' },
    ],
  },
];

export const PLANIFICACION_UI = {
  TITLE: 'Planificación financiera',
  SUBTITLE: 'Proyecta resultados, balance y caja a partir del mayor y, si quieres, de un presupuesto aprobado.',
  NEW: 'Nuevo escenario',
  CODE: 'Código', NAME: 'Nombre', TYPE: 'Tipo', BOOK: 'Libro contable', CUTOFF: 'Fecha de corte',
  BASE_MONTHS: 'Meses de base', BASE_MONTHS_HINT: 'De 1 a 12: el promedio real que se proyecta.',
  HORIZON: 'Horizonte (meses)', BUDGET: 'Presupuesto aprobado', NO_BUDGET: 'Sin presupuesto',
  BUDGET_ERROR: 'No se pudieron cargar los presupuestos; el escenario puede crearse sin ellos.',
  BOOKS_ERROR: 'No se pudieron cargar los libros contables.',
  VERSIONS: 'Versiones', VERSION: (n: number) => `Versión ${n}`, STATE: 'Estado', EMPTY: 'Todavía no hay escenarios.',
  LOAD_ERROR: 'No se pudo cargar la información de planificación.',
  ACTION_ERROR: 'No se pudo completar la acción.',
  SAVE: 'Guardar', CANCEL: 'Cancelar', BACK: 'Volver', CONFIRM: 'Confirmar',
  RUBRICS: 'Reglas de rubros',
  SCENARIO_META: (corte: string, base: number, horizon: number) => `Corte ${corte} · base de ${base} meses · ${horizon} meses proyectados`,
  NEW_VERSION: 'Nueva versión',
  NEW_VERSION_DONE: 'Versión creada con los mismos supuestos.',
  ASSUMPTIONS: 'Supuestos',
  ASSUMPTIONS_HELP: 'Sin supuesto, el cálculo mantiene los valores de la base real. Sin meses, aplica a todo el horizonte.',
  DRIVER: 'Supuesto', FROM: 'Desde', TO: 'Hasta', VALUE: 'Valor', NOTE: 'Nota',
  ADD: 'Agregar supuesto', REMOVE: (name: string) => `Quitar ${name}`, NO_ASSUMPTIONS: 'Sin supuestos.',
  SAVE_ASSUMPTIONS: 'Guardar supuestos', SAVED: 'Supuestos guardados.',
  DIRTY: 'Guarda los supuestos antes de calcular.',
  RANGE_ORDER: 'En cada supuesto, «hasta» no puede ser anterior a «desde».',
  CALCULATE: 'Calcular', CALCULATED: 'Proyección calculada.',
  APPROVE: 'Aprobar', APPROVE_NOTE: 'Una versión aprobada no cambia. La aprueba alguien distinto de quien la preparó.',
  APPROVE_NOTE_EXEMPT: 'Una versión aprobada no cambia.',
  APPROVED: 'Versión aprobada.',
  NEEDS_CALCULATION: 'Calcula la versión para ver la proyección.',
  PROJECTION: 'Proyección', CONCEPT: 'Concepto', STATEMENT: 'Estado proyectado', WARNINGS: 'Avisos',
  BUDGETED_MONTH: 'Con presupuesto',
  CASH_CHART: 'Efectivo final por mes',
  CASH_BAR: (month: string, value: string) => `${month}: ${value}`,
  COMPARE: 'Real contra proyectado', MONTH: 'Mes', RUBRIC: 'Rubro', PROJECTED: 'Proyectado', REAL: 'Real', VARIANCE: 'Variación',
  COMPARE_EMPTY: 'No hay datos para ese mes.',
  RUBRICS_UI: {
    TITLE: 'Reglas de rubros',
    SUBTITLE: 'Cada cuenta va al rubro de su prefijo más largo. Sin regla tuya valen las del sistema (11 efectivo, 12 cuentas por cobrar, 13 inventario…). Se aplican a lo que se calcule después.',
    PREFIX: 'Prefijo de cuenta', RUBRIC: 'Rubro', ADD: 'Agregar regla', REMOVE: (p: string) => `Quitar la regla ${p}`,
    EMPTY: 'No hay reglas propias.', SAVED: 'Reglas guardadas.', REPEATED: 'Hay un prefijo repetido.',
  },
} as const;
