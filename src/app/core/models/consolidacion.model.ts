export type MetodoConsolidacion = 'INTEGRAL' | 'PROPORCIONAL';
export type EstadoEliminacion = 'PROPUESTA' | 'APROBADA' | 'RECHAZADA';
export type ClaseConsolidada = 'ACTIVO' | 'PASIVO' | 'PATRIMONIO' | 'INGRESO' | 'COSTO' | 'GASTO';

export interface MiembroGrupo {
  empresaId: number;
  nombre: string;
  porcentaje: number;
  metodo: MetodoConsolidacion;
}

export interface MapeoCuenta {
  empresaId: number;
  cuentaLocal: string;
  cuentaGrupo: string;
  nombreGrupo: string;
  contraparteEmpresaId: number | null;
}

export interface GrupoConsolidacion {
  id: number;
  codigo: string;
  nombre: string;
  planComun: boolean;
  miembros: MiembroGrupo[];
  mapeos: MapeoCuenta[];
}

export interface EnvioBalanza {
  id: number;
  empresaId: number;
  periodo: string;
  revision: number;
  cuentas: number;
  huella: string;
  enviadoEn: string;
}

export interface LineaEliminacion {
  cuentaGrupo: string;
  clase: ClaseConsolidada;
  debe: number;
  haber: number;
}

export interface Eliminacion {
  notaAprobacion?: string | null;
  id: number;
  periodo: string;
  descripcion: string;
  origen: 'AUTOMATICA' | 'MANUAL';
  estado: EstadoEliminacion;
  desactualizada: boolean;
  lineas: LineaEliminacion[];
  empresaOrigenId: number | null;
  empresaDestinoId: number | null;
  creadoPor: number;
  puedeAprobar: boolean;
}

export interface PropuestaEliminaciones {
  eliminaciones: Eliminacion[];
  diferencias: { empresaId: number; contraparteId: number; tipo: string; diferencia: number; lineas: LineaEliminacion[] }[];
}

export interface Consolidado {
  grupoId: number;
  periodo: string;
  miembros: { empresaId: number; nombre: string; porcentaje: number; metodo: string; envioId: number | null; revision: number }[];
  lineas: {
    cuenta: string;
    nombre: string;
    clase: string;
    porEmpresa: Record<string, number>;
    agregado: number;
    eliminaciones: number;
    consolidado: number;
  }[];
  totales: Record<'activo' | 'pasivo' | 'patrimonio' | 'participacionNoControladora' | 'ingresos' | 'costos' | 'gastos' | 'resultado' | 'resultadoNoControlador' | 'descuadre', number>;
  pendientes: string[];
  publicable: boolean;
}

export interface Publicacion {
  id: number;
  periodo: string;
  numero: number;
  huella: string;
  publicadoEn: string;
  estados: Consolidado | null;
}
