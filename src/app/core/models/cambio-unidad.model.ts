export type EstadoCambioUnidad = 'CREADO' | 'PREPARANDO' | 'PREPARADO' | 'APLICANDO_INVENTARIO' | 'INVENTARIO_APLICADO'
  | 'APLICANDO_DOCUMENTOS' | 'COMPLETADO' | 'CANCELADO';

export type EstadoPasoCambio = 'PENDIENTE' | 'ENVIADO' | 'BLOQUEADO' | 'RECHAZADO' | 'APLICADO' | 'FINALIZADO' | 'LIBERADO';

export type ParticipanteCambio = 'inventario' | 'ventas' | 'compras';

export interface BloqueoCambio {
  servicio: string;
  codigo: string;
  referencia: string | null;
  mensaje: string;
}

export interface ResumenCambioInventario {
  contenedores: { contenedorId: number; codigoBarras: string; cantidadAntes: number; cantidadDespues: number }[];
  costoUnitarioAntes: number;
  costoUnitarioDespues: number;
  valorTotalAntes: number;
  valorTotalDespues: number;
  maximosMinimos: {
    bodegaId: number;
    minimoAntes: number | null; minimoDespues: number | null;
    maximoAntes: number | null; maximoDespues: number | null;
    reordenAntes: number | null; reordenDespues: number | null;
  }[];
  etiquetas: string[];
}

export interface ResumenCambioVentas {
  borradores: number;
  preciosConservados: number;
  preciosNuevos: number;
  promocionesConvertidas: number;
}

export interface ResumenCambioCompras {
  ordenesAfectadas: number;
  lineasAfectadas: number;
  ordenes: {
    ordenId: number;
    numero: string;
    estado: string;
    lineas: {
      lineaId: number;
      unidadNombre: string;
      cantidad: number;
      cantidadBaseAnterior: number;
      cantidadBaseNueva: number;
      recibidaBaseAnterior: number;
      recibidaBaseNueva: number;
    }[];
  }[];
}

export interface SimulacionCambioRequest {
  unidadNuevaId: number;
  factor?: number;
}

export interface SimulacionCambioResponse {
  productoId: number;
  unidadAnteriorId: number;
  unidadAnterior: string;
  unidadNuevaId: number;
  unidadNueva: string;
  factor: number;
  bloqueos: BloqueoCambio[];
  participantes: { participante: ParticipanteCambio; resumen: unknown }[];
  presentaciones: { id: number; nombre: string; factorActual: number; factorNuevo: number }[];
  presentacionAnterior?: { idExistente: number | null; nombre: string; factor: number } | null;
  kits: { kitId: number; sku: string; nombre: string; cantidadActual: number; cantidadNueva: number | null }[];
  proveedores: { proveedorId: number; nombre: string; unidadCompraId: number; costo: number | null }[];
}

export interface PrecioNuevoCambio {
  precio: number;
  incluyeIva: boolean;
  vigenteDesde: string;
}

export interface CrearCambioRequest extends SimulacionCambioRequest {
  versionProducto: number;
  preciosNuevos: PrecioNuevoCambio[];
  cantidadesKit: { kitId: number; cantidad: number }[];
  nombreNuevo?: string;
  confirmacionSku: string;
}

export interface PasoCambio {
  participante: ParticipanteCambio;
  orden: number;
  estado: EstadoPasoCambio;
  resumen?: unknown;
  actualizadoEn?: string;
}

export interface CambioUnidadResponse {
  id: string;
  productoId: number;
  estado: EstadoCambioUnidad;
  unidadAnteriorId: number;
  unidadNuevaId: number;
  factor: number;
  nombreNuevo?: string | null;
  bloqueos: BloqueoCambio[];
  error?: string | null;
  pasos: PasoCambio[];
  reanudable: boolean;
  cancelable: boolean;
  pendienteLiberar: boolean;
  creadoEn: string;
  modificadoEn?: string | null;
}
