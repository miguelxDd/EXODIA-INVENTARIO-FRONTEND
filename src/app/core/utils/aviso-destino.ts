import { type AppModule, CATALOGO_PANTALLAS } from '@core/constants/navigation.constants';
import type { AccionCodigo } from '@core/constants/acciones.generated';
import type { Aviso, TipoReferencia } from '@core/models/notificaciones.model';

export type AvisoDestino =
  | { commands: string[]; queryParams?: Record<string, string> }
  | { external: string };

type Can = (permission: AppModule | AccionCodigo) => boolean;
type Internal = Extract<AvisoDestino, { commands: string[] }>;

interface Screen {
  module: AppModule | AccionCodigo;
  commands: string[];
}

const screen = (module: AppModule | AccionCodigo, commands: string[], can: Can, queryParams?: Record<string, string>): Internal | null =>
  can(module) ? { commands, queryParams } : null;

const RECORDS: Readonly<Record<TipoReferencia, (id: string, codigo: string, can: Can) => Internal | null>> = {
  DTE: (id, _, can) => screen('facturacion.dte.listar', ['/facturacion', 'documentos'], can, { codigo: id }),
  ORDEN_COMPRA: (id, _, can) => screen('compras', ['/compras', 'ordenes', id], can),
  VENTA: (id, _, can) => screen('ventas', ['/ventas', 'ventas', id], can),
  RECEPCION: (id, _, can) => screen('inventario', ['/operaciones', 'recepciones'], can, { id }),
  AJUSTE: (id, _, can) => screen('inventario', ['/operaciones', 'ajustes'], can, { id }),
  PRODUCTO: (id, codigo, can) => screen('inventario', ['/inventario', 'stock'], can, { productoId: id })
    ?? (CATALOGO_PANTALLAS.productos.some(can) ? { commands: ['/catalogo', 'productos'], queryParams: { texto: codigo } } : null),
  LOTE: (id, _, can) => screen('inventario', ['/inventario', 'lotes', id], can),
  // The jobs screen has no per-job view.
  REPORTE: (_, __, can) => screen('reportes', ['/reportes', 'trabajos'], can),
  IMPORTACION: (id, _, can) => screen('importacion', ['/importacion', id], can),
};

// For notices without a reference: the list where their subject lives.
const SCREENS: Readonly<Record<string, Screen>> = {
  'compras.orden.pendiente-aprobacion': { module: 'compras', commands: ['/compras', 'ordenes'] },
  'compras.orden.aprobada': { module: 'compras', commands: ['/compras', 'ordenes'] },
  'inventario.stock.bajo-minimo': { module: 'inventario', commands: ['/inventario', 'maximos-minimos'] },
  'inventario.lote.por-vencer': { module: 'inventario', commands: ['/inventario', 'lotes'] },
  'inventario.conciliacion.diferencia': { module: 'inventario', commands: ['/inventario', 'conciliacion'] },
  'facturacion.dte.emitido': { module: 'facturacion.dte.listar', commands: ['/facturacion', 'documentos'] },
  'facturacion.dte.rechazado': { module: 'facturacion.dte.listar', commands: ['/facturacion', 'documentos'] },
  'reportes.reporte.listo': { module: 'reportes', commands: ['/reportes', 'trabajos'] },
  'importacion.importacion.terminada': { module: 'importacion', commands: ['/importacion', 'historial'] },
};

/** Screen of the referenced record if the session may open it; otherwise the link that came with the notice. */
export function avisoDestino(aviso: Aviso, can: Can): AvisoDestino | null {
  const reference = aviso.referencia;
  if (reference) {
    // Ids are numbers or UUIDs; anything else must not end up in a path.
    if (!reference.id || !/^[\w-]+$/.test(reference.id)) return null;
    if (aviso.tipoEvento === 'inventario.stock.bajo-minimo' && reference.tipo === 'PRODUCTO' && can('inventario')) {
      return { commands: ['/inventario', 'maximos-minimos'], queryParams: { productoId: reference.id } };
    }
    const record = RECORDS[reference.tipo]?.(reference.id, reference.codigo, can);
    if (record) return record;
  } else {
    const list = SCREENS[aviso.tipoEvento];
    if (list && can(list.module)) return { commands: list.commands };
  }
  return aviso.enlace && /^https?:\/\//i.test(aviso.enlace) ? { external: aviso.enlace } : null;
}
