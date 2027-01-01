export type TipoEscenario = 'BASE' | 'OPTIMISTA' | 'PESIMISTA' | 'OTRO';
export type EstadoVersionEscenario = 'BORRADOR' | 'CALCULADA' | 'APROBADA';
export type Driver =
  | 'CRECIMIENTO_INGRESOS' | 'COSTO_SOBRE_INGRESOS' | 'CRECIMIENTO_GASTOS' | 'DIAS_COBRO' | 'DIAS_INVENTARIO'
  | 'DIAS_PAGO' | 'CAPEX' | 'DEPRECIACION' | 'DEUDA_NUEVA' | 'AMORTIZACION' | 'TASA_INTERES_ANUAL'
  | 'TASA_IMPUESTO' | 'DIVIDENDOS';
export type Rubro =
  | 'EFECTIVO' | 'CXC' | 'INVENTARIO' | 'OTRO_ACTIVO_CORRIENTE' | 'ACTIVO_FIJO' | 'OTRO_ACTIVO' | 'CXP' | 'IMPUESTOS'
  | 'DEUDA' | 'OTRO_PASIVO' | 'PATRIMONIO' | 'INGRESOS' | 'COSTO' | 'GASTO' | 'DEPRECIACION';

export interface Supuesto {
  driver: Driver;
  desde: string | null;
  hasta: string | null;
  valor: number;
}

export interface VersionEscenario {
  notaAprobacion?: string | null;
  id: number;
  escenarioId: number;
  numero: number;
  estado: EstadoVersionEscenario;
  nota: string | null;
  supuestos: Supuesto[];
  huellaDatos: string | null;
  aprobadaEn: string | null;
  creadoPor: number;
  puedeAprobar: boolean;
}

export interface Escenario {
  id: number;
  codigo: string;
  nombre: string;
  tipo: TipoEscenario;
  libroId: number;
  corte: string;
  mesesBase: number;
  horizonte: number;
  presupuestoVersionId: number | null;
  versiones: VersionEscenario[];
}

export interface CrearEscenario {
  codigo: string;
  nombre: string;
  tipo: TipoEscenario;
  libroId: number;
  corte: string;
  mesesBase: number;
  horizonte: number;
  presupuestoVersionId: number | null;
}

export interface MesProyectado {
  mes: string;
  conPresupuesto: boolean;
  resultado: Record<'ingresos' | 'costo' | 'margenBruto' | 'gastos' | 'ebitda' | 'depreciacion' | 'intereses' | 'impuesto' | 'utilidad', number>;
  balance: Record<'efectivo' | 'cxc' | 'inventario' | 'otroActivoCorriente' | 'activoFijo' | 'otroActivo' | 'totalActivo' | 'cxp' | 'impuestos' | 'deuda' | 'otroPasivo' | 'totalPasivo' | 'patrimonio' | 'descuadre', number>;
  flujo: Record<'utilidad' | 'depreciacion' | 'variacionCxc' | 'variacionInventario' | 'variacionCxp' | 'operacion' | 'inversion' | 'deudaNueva' | 'amortizacion' | 'dividendos' | 'financiamiento' | 'efectivoInicial' | 'efectivoFinal', number>;
  indicadores: Record<string, number | null>;
}

export interface Proyeccion {
  version: VersionEscenario;
  meses: MesProyectado[];
  avisos: string[];
}

export interface Comparativo {
  mes: string;
  lineas: { rubro: Rubro; proyectado: number; real: number; variacion: number }[];
}
