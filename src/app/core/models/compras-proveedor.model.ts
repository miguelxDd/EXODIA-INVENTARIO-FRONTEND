import { RiesgoProveedor } from './compras.model';

export type EstadoHomologacion = 'PENDIENTE' | 'HOMOLOGADO' | 'SUSPENDIDO' | 'RECHAZADO' | 'INACTIVO';

export interface ContactoProveedor {
  nombre: string;
  cargo: string | null;
  correo: string | null;
  telefono: string | null;
}

export interface PerfilProveedor {
  proveedorId: number;
  nombre?: string | null;
  diasCredito: number | null;
  condicionesPago: string | null;
  moneda: string;
  plazoEntregaDias: number | null;
  pedidoMinimo: number | null;
  categorias: number[];
  contactos: ContactoProveedor[];
  estado: EstadoHomologacion;
  estadoVigente: EstadoHomologacion;
  riesgo: RiesgoProveedor | null;
  vence: string | null;
  motivoEstado: string | null;
  resueltoPor: number | null;
  resueltoEn: string | null;
  version: number;
}

export interface PerfilProveedorRequest {
  version: number;
  diasCredito?: number;
  condicionesPago?: string;
  moneda: string;
  plazoEntregaDias?: number;
  pedidoMinimo?: number;
  categorias: number[];
  contactos: { nombre: string; cargo?: string; correo?: string; telefono?: string }[];
}

export interface HomologacionRequest {
  version: number;
  estado: EstadoHomologacion;
  riesgo?: RiesgoProveedor;
  vence?: string;
  motivo?: string;
}

export interface CambioHomologacion {
  estado: EstadoHomologacion;
  riesgo: RiesgoProveedor | null;
  vence: string | null;
  motivo: string | null;
  usuario: number;
  fecha: string;
}

export interface DocumentoProveedor {
  id: number;
  tipo: string;
  nombre: string;
  tipoContenido: string;
  tamano: number;
  sha256: string;
  vence: string | null;
  subidoPor: number;
  subidoEn: string;
}

export interface PrecioLista {
  id: number;
  productoId: number;
  unidadId: number | null;
  presentacionId: number | null;
  unidadNombre: string | null;
  cantidadMinima: number;
  precio: number;
  moneda: string;
  vigenteDesde: string;
  vigenteHasta: string | null;
  referencia: string | null;
  activo: boolean;
}

export interface PrecioListaRequest {
  productoId: number;
  unidadId?: number;
  presentacionId?: number;
  cantidadMinima?: number;
  precio: number;
  vigenteDesde: string;
  vigenteHasta?: string;
  referencia?: string;
}

export interface DesempenoProveedor {
  desde: string;
  hasta: string;
  ordenes: number;
  entregasMedidas: number;
  entregasATiempo: number;
  cumplimientoPlazo: number | null;
  cantidadSurtida: number | null;
  facturas: number;
  facturasConDiferencias: number;
  facturasSinDiferencias: number | null;
  disputas?: number;
  disputasAbiertas?: number;
  montoDisputado?: number;
}
