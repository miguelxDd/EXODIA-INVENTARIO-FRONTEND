import type { AppModule } from '@core/constants/navigation.constants';
import type { Aviso } from '@core/models/notificaciones.model';

export type AvisoDestino =
  | { commands: string[]; queryParams?: Record<string, string> }
  | { external: string };

interface Screen {
  module: AppModule;
  commands: string[];
  queryParams?: (aviso: Aviso) => Record<string, string> | undefined;
}

const orderNumber = (aviso: Aviso): Record<string, string> | undefined => {
  const numero = /\bOC-\d{3,}\b/.exec(`${aviso.titulo} ${aviso.texto}`)?.[0];
  return numero ? { numero } : undefined;
};

const ORDERS: Screen = { module: 'compras', commands: ['/compras', 'ordenes'], queryParams: orderNumber };
const DOCUMENTS: Screen = { module: 'facturacion', commands: ['/facturacion', 'documentos'] };

const SCREENS: Readonly<Record<string, Screen>> = {
  'compras.orden.pendiente-aprobacion': ORDERS,
  'compras.orden.aprobada': ORDERS,
  'inventario.stock.bajo-minimo': { module: 'inventario', commands: ['/inventario', 'stock'] },
  'inventario.lote.por-vencer': { module: 'inventario', commands: ['/inventario', 'lotes'] },
  'inventario.conciliacion.diferencia': { module: 'inventario', commands: ['/inventario', 'kardex'] },
  'facturacion.dte.emitido': DOCUMENTS,
  'facturacion.dte.rechazado': DOCUMENTS,
  'reportes.reporte.listo': { module: 'reportes', commands: ['/reportes', 'trabajos'] },
  'importacion.importacion.terminada': { module: 'importacion', commands: ['/importacion', 'historial'] },
};

/** Screen of the event if the session may open it; otherwise the link that came with the notice. */
export function avisoDestino(aviso: Aviso, can: (module: AppModule) => boolean): AvisoDestino | null {
  const screen = SCREENS[aviso.tipoEvento];
  if (screen && can(screen.module)) return { commands: screen.commands, queryParams: screen.queryParams?.(aviso) };
  return aviso.enlace && /^https?:\/\//i.test(aviso.enlace) ? { external: aviso.enlace } : null;
}
