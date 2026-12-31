import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ProductosFiltros, CatalogoPagina, ComponenteKitLinea, ComponentesKitResponse, LabelSource,
  ProductoProveedorRequest, ProductoProveedorResponse, ProductoRequest, ProductoResponse,
} from '@core/models';
import { BaseApiService } from './base-api.service';
import { ReaderPreferencesService } from './scan/reader-preferences.service';

@Injectable({ providedIn: 'root' })
export class ProductoService extends BaseApiService {
  private readonly reader = inject(ReaderPreferencesService);

  listar(filtros: ProductosFiltros = {}): Observable<CatalogoPagina<ProductoResponse>> {
    return this.get<CatalogoPagina<ProductoResponse>>(API.PRODUCTOS, {
      texto: filtros.texto || undefined,
      activo: filtros.activo ?? true,
      pagina: filtros.pagina ?? 0,
      tamano: filtros.tamano ?? 20,
      categoriaId: filtros.categoriaId ?? undefined,
    });
  }

  obtenerPorId(id: number): Observable<ProductoResponse> {
    return this.get<ProductoResponse>(`${API.PRODUCTOS}/${id}`);
  }

  porCodigo(codigo: string): Observable<ProductoResponse> {
    const code = this.reader.productCode(codigo);
    // Slashes, percent signs and GS separators do not travel in the path.
    return /[\/\\%\u001d]/.test(code)
      ? this.get<ProductoResponse>(`${API.PRODUCTOS}/por-codigo`, { codigo: code })
      : this.get<ProductoResponse>(`${API.PRODUCTOS}/por-codigo/${encodeURIComponent(code)}`);
  }

  crear(request: ProductoRequest, idempotencyKey: string): Observable<ProductoResponse> {
    return this.postCommand<ProductoResponse>(API.PRODUCTOS, request, idempotencyKey);
  }

  actualizar(id: number, version: number, request: ProductoRequest): Observable<ProductoResponse> {
    return this.put<ProductoResponse>(`${API.PRODUCTOS}/${id}`, request, { version });
  }

  cambiarEstado(id: number, activo: boolean, version: number): Observable<ProductoResponse> {
    return this.patch<ProductoResponse>(`${API.PRODUCTOS}/${id}/estado`, { activo, version });
  }

  quitarImagen(id: number): Observable<void> {
    return this.delete(`${API.PRODUCTOS}/${id}/imagen`);
  }

  proveedores(id: number): Observable<ProductoProveedorResponse[]> {
    return this.get<ProductoProveedorResponse[]>(`${API.PRODUCTOS}/${id}/proveedores`);
  }

  agregarProveedor(id: number, request: ProductoProveedorRequest, idempotencyKey: string): Observable<ProductoProveedorResponse> {
    return this.postCommand<ProductoProveedorResponse>(`${API.PRODUCTOS}/${id}/proveedores`, request, idempotencyKey);
  }

  actualizarProveedor(relacion: ProductoProveedorResponse, request: ProductoProveedorRequest): Observable<ProductoProveedorResponse> {
    return this.put<ProductoProveedorResponse>(`${API.PRODUCTOS}/${relacion.productoId}/proveedores/${relacion.id}`,
      request, { version: relacion.version });
  }

  quitarProveedor(relacion: ProductoProveedorResponse): Observable<void> {
    return this.delete(`${API.PRODUCTOS}/${relacion.productoId}/proveedores/${relacion.id}?version=${relacion.version}`);
  }

  componentes(id: number): Observable<ComponentesKitResponse> {
    return this.get<ComponentesKitResponse>(`${API.PRODUCTOS}/${id}/componentes`);
  }

  guardarComponentes(id: number, version: number, componentes: ComponenteKitLinea[]): Observable<ComponentesKitResponse> {
    return this.put<ComponentesKitResponse>(`${API.PRODUCTOS}/${id}/componentes`, { componentes }, { version });
  }

  etiquetaFuente(p: Pick<ProductoResponse, 'id' | 'sku'>): LabelSource {
    return {
      fileName: `etiqueta-${p.sku}`,
      preview: () => this.etiqueta(p.id, 'svg'),
      png: () => this.etiqueta(p.id, 'png'),
      zpl: () => this.etiqueta(p.id, 'zpl'),
    };
  }

  etiqueta(id: number, formato: 'svg' | 'png' | 'zpl'): Observable<Blob> {
    return this.getBlob(`${API.PRODUCTOS}/${id}/etiqueta`, { formato });
  }
}
