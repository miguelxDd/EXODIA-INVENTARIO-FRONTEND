import { CATALOGO_PANTALLAS } from '@core/constants/navigation.constants';
import type { AccionCodigo } from '@core/constants/acciones.generated';
import type { Aviso, TipoReferencia } from '@core/models/notificaciones.model';

export type AvisoDestino =
  | { commands: string[]; queryParams?: Record<string, string> }
  | { external: string };

type Can = (action: AccionCodigo) => boolean;
type Internal = Extract<AvisoDestino, { commands: string[] }>;

interface Screen {
  action: AccionCodigo;
  commands: string[];
}

const screen = (action: AccionCodigo, commands: string[], can: Can, queryParams?: Record<string, string>): Internal | null =>
  can(action) ? { commands, queryParams } : null;

const RECORDS: Readonly<Record<TipoReferencia, (id: string, codigo: string, can: Can) => Internal | null>> = {
  DTE: (id, _, can) => screen('facturacion.dte.listar', ['/facturacion', 'documentos'], can, { codigo: id }),
  ORDEN_COMPRA: (id, _, can) => screen('compras.orden.consultar', ['/compras', 'ordenes', id], can),
  FACTURA_COMPRA: (id, _, can) => screen('compras.factura.consultar', ['/compras', 'facturas', id], can),
  SOLICITUD_COMPRA: (id, _, can) => screen('compras.solicitud.consultar', ['/compras', 'solicitudes', id], can),
  // Quien recibe el aviso es Bodega, que trabaja desde Operaciones.
  DEVOLUCION_PROVEEDOR: (id, _, can) => screen('inventario.devolucion_proveedor.despachar', ['/operaciones', 'devoluciones'], can)
    ?? screen('compras.devolucion.consultar', ['/compras', 'devoluciones', id], can),
  CUENTA_POR_PAGAR: (id, _, can) => screen('finanzas.documento.consultar', ['/finanzas', 'cuentas-por-pagar', id], can),
  VENTA: (id, _, can) => screen('ventas.venta.consultar', ['/ventas', 'ventas', id], can),
  RECEPCION: (id, _, can) => screen('inventario.recepcion.consultar', ['/operaciones', 'recepciones'], can, { id }),
  AJUSTE: (id, _, can) => screen('inventario.ajuste.consultar', ['/operaciones', 'ajustes'], can, { id }),
  PRODUCTO: (id, codigo, can) => screen('inventario.stock.consultar', ['/inventario', 'stock'], can, { productoId: id })
    ?? (CATALOGO_PANTALLAS.productos.some(can) ? { commands: ['/catalogo', 'productos'], queryParams: { texto: codigo } } : null),
  LOTE: (id, _, can) => screen('inventario.lote.consultar', ['/inventario', 'lotes', id], can),
  // The jobs screen has no per-job view.
  REPORTE: (_, __, can) => screen('reportes.trabajo.consultar', ['/reportes', 'trabajos'], can),
  IMPORTACION: (id, _, can) => screen('importacion.importacion.consultar', ['/importacion', id], can),
};

// For notices without a reference: the list where their subject lives.
const SCREENS: Readonly<Record<string, Screen>> = {
  'compras.orden.pendiente-aprobacion': { action: 'compras.orden.consultar', commands: ['/compras', 'ordenes'] },
  'compras.orden.aprobada': { action: 'compras.orden.consultar', commands: ['/compras', 'ordenes'] },
  'compras.orden.rechazada': { action: 'compras.orden.consultar', commands: ['/compras', 'ordenes'] },
  'compras.factura.con-diferencias': { action: 'compras.factura.consultar', commands: ['/compras', 'facturas'] },
  'finanzas.documento.por-vencer': { action: 'finanzas.documento.consultar', commands: ['/finanzas', 'cuentas-por-pagar'] },
  'inventario.stock.bajo-minimo': { action: 'inventario.parametro.consultar', commands: ['/inventario', 'maximos-minimos'] },
  'inventario.lote.por-vencer': { action: 'inventario.stock.consultar', commands: ['/inventario', 'lotes'] },
  'inventario.conciliacion.diferencia': { action: 'inventario.conciliacion.consultar', commands: ['/inventario', 'conciliacion'] },
  'facturacion.dte.emitido': { action: 'facturacion.dte.listar', commands: ['/facturacion', 'documentos'] },
  'facturacion.dte.rechazado': { action: 'facturacion.dte.listar', commands: ['/facturacion', 'documentos'] },
  'reportes.reporte.listo': { action: 'reportes.trabajo.consultar', commands: ['/reportes', 'trabajos'] },
  'importacion.importacion.terminada': { action: 'importacion.importacion.consultar', commands: ['/importacion', 'historial'] },
};

/** Screen of the referenced record if the session may open it; otherwise the link that came with the notice. */
export function avisoDestino(aviso: Aviso, can: Can): AvisoDestino | null {
  const reference = aviso.referencia;
  if (reference) {
    // Ids are numbers or UUIDs; anything else must not end up in a path.
    if (!reference.id || !/^[\w-]+$/.test(reference.id)) return null;
    if (aviso.tipoEvento === 'inventario.stock.bajo-minimo' && reference.tipo === 'PRODUCTO' && can('inventario.parametro.consultar')) {
      return { commands: ['/inventario', 'maximos-minimos'], queryParams: { productoId: reference.id } };
    }
    const record = RECORDS[reference.tipo]?.(reference.id, reference.codigo, can);
    if (record) return record;
  } else {
    const list = SCREENS[aviso.tipoEvento];
    if (list && can(list.action)) return { commands: list.commands };
  }
  return aviso.enlace && /^https?:\/\//i.test(aviso.enlace) ? { external: aviso.enlace } : null;
}
