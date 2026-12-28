import { ContenedorStockResponse, PaginaResponse } from '@core/models';
import { StockConsolidadoFiltros } from '@core/services/stock.service';

// The expiry query only takes one warehouse and is not paged: the other filters and the page are applied here.
export function expiringPage(
  list: readonly ContenedorStockResponse[], filters: StockConsolidadoFiltros, pagina: number, tamanio: number,
): PaginaResponse<ContenedorStockResponse> {
  const { bodegaIds, productoIds, ubicacionId, proveedorId, codigoBarras, numeroLote } = filters;
  const matches = list.filter(item =>
    (bodegaIds === undefined || bodegaIds.includes(item.bodegaId))
    && (productoIds === undefined || productoIds.includes(item.productoId))
    && (ubicacionId === undefined || item.ubicacionId === ubicacionId)
    && (proveedorId === undefined || item.proveedorId === proveedorId)
    && (codigoBarras === undefined || item.codigoBarras === codigoBarras)
    && (numeroLote === undefined || item.numeroLote === numeroLote));
  const totalPaginas = Math.ceil(matches.length / tamanio);
  return {
    contenido: matches.slice(pagina * tamanio, (pagina + 1) * tamanio), pagina, tamanio,
    totalElementos: matches.length, totalPaginas, primera: pagina === 0, ultima: pagina + 1 >= totalPaginas,
  };
}
