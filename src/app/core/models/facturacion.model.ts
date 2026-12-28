export type DteStatus = 'BORRADOR' | 'FIRMADO' | 'TRANSMITIDO' | 'RECHAZADO' | 'CONTINGENCIA' | 'INVALIDADO';

export interface DteLineaResponse {
  numItem: number;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  ventaGravada: number;
  ventaExenta: number | null;
  ventaNoSuj: number | null;
  productoId: number | null;
  sku: string | null;
  unidadBaseId: number | null;
  tratamientoIva: string | null;
  unidadNombre?: string | null;
}

export interface DteResponse {
  id: number;
  codigoGeneracion: string;
  numeroControl: string | null;
  tipoDte: string;
  ambiente: string | null;
  estado: string;
  selloRecepcion: string | null;
  estadoMH: string | null;
  totalIva: number | null;
  totalPagar: number | null;
  observaciones: string | null;
  fechaEmision: string | null;
  lineas: DteLineaResponse[] | null;
  receptorId?: number | null;
  receptorNombre?: string | null;
  receptorNumDocumento?: string | null;
  // Null is the main branch.
  sucursalId?: number | null;
  puntoVentaId?: number | null;
  codEstablecimiento?: string | null;
  codPuntoVenta?: string | null;
}

export type OrigenEstablecimiento = 'EMISOR' | 'SUCURSAL';

export interface FaltanteSucursal {
  nombre: string;
  falta: string[];
}

export interface OrigenEstablecimientoResponse {
  origen: OrigenEstablecimiento;
  puedeUsarSucursales: boolean;
  faltantes: FaltanteSucursal[];
}

export interface ResponsableRequest {
  nombre: string;
  tipoDocumento: string;
  numDocumento: string;
}

export interface InvalidacionRequest {
  tipoAnulacion: number;
  motivoAnulacion: string | null;
  codigoGeneracionR: string | null;
  responsable: ResponsableRequest;
  solicitante: ResponsableRequest;
}

export type ModoNumeracion = 'CENTRALIZADA' | 'POR_ESTABLECIMIENTO' | 'POR_PUNTO_VENTA_Y_TIPO';

export interface EmisorRequest {
  nit: string;
  nrc: string | null;
  nombre: string;
  nombreComercial: string | null;
  codActividad: string;
  descActividad: string;
  tipoEstablecimiento: string | null;
  departamento: string | null;
  municipio: string | null;
  distrito: string | null;
  complemento: string | null;
  telefono: string | null;
  correo: string | null;
  codEstableMH: string | null;
  codEstable: string | null;
  codPuntoVentaMH: string | null;
  codPuntoVenta: string | null;
  modoNumeracion: ModoNumeracion;
  resolucionNumeracion: string | null;
}

export interface EmisorResponse extends EmisorRequest {
  id: number;
  origenEstablecimiento?: OrigenEstablecimiento;
}

export interface CredencialMHRequest {
  ambiente: string;
  usuarioHacienda: string;
  passwordHacienda: string;
  passwordPri: string;
}

export interface ReceptorRequest {
  tipoDocumento: string | null;
  numDocumento: string | null;
  nrc: string | null;
  nombre: string;
  nombreComercial: string | null;
  codActividad: string | null;
  descActividad: string | null;
  departamento: string | null;
  municipio: string | null;
  distrito: string | null;
  complemento: string | null;
  telefono: string | null;
  correo: string | null;
}

export interface ReceptorResponse extends ReceptorRequest {
  id: number;
}
