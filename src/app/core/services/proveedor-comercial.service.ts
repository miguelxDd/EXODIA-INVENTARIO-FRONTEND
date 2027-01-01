import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import {
  CambioHomologacion, DesempenoProveedor, DocumentoProveedor, EstadoHomologacion, HomologacionRequest, PerfilProveedor,
  PerfilProveedorRequest, PrecioLista, PrecioListaRequest,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ProveedorComercialService extends BaseApiService {
  private readonly root = API.PROVEEDORES_COMPRAS;

  listar(estado: EstadoHomologacion | null, pagina: number, tamano: number): Observable<PerfilProveedor[]> {
    return this.get<PerfilProveedor[]>(this.root, { estado: estado ?? undefined, pagina, tamano });
  }

  obtener(id: number): Observable<PerfilProveedor> {
    return this.get<PerfilProveedor>(`${this.root}/${id}`);
  }

  guardar(id: number, request: PerfilProveedorRequest): Observable<PerfilProveedor> {
    return this.put<PerfilProveedor>(`${this.root}/${id}`, request);
  }

  homologar(id: number, request: HomologacionRequest): Observable<PerfilProveedor> {
    return this.post<PerfilProveedor>(`${this.root}/${id}/homologacion`, request);
  }

  historial(id: number): Observable<CambioHomologacion[]> {
    return this.get<CambioHomologacion[]>(`${this.root}/${id}/homologacion`);
  }

  documentos(id: number): Observable<DocumentoProveedor[]> {
    return this.get<DocumentoProveedor[]>(`${this.root}/${id}/documentos`);
  }

  adjuntar(
    id: number, documento: { tipo: string; nombre: string; tipoContenido: string; contenido: string; vence?: string },
  ): Observable<DocumentoProveedor[]> {
    return this.post<DocumentoProveedor[]>(`${this.root}/${id}/documentos`, documento);
  }

  descargar(id: number, documentoId: number): Observable<Blob> {
    return this.getBlob(`${this.root}/${id}/documentos/${documentoId}`);
  }

  precios(id: number): Observable<PrecioLista[]> {
    return this.get<PrecioLista[]>(`${this.root}/${id}/precios`);
  }

  agregarPrecio(id: number, request: PrecioListaRequest): Observable<PrecioLista[]> {
    return this.post<PrecioLista[]>(`${this.root}/${id}/precios`, request);
  }

  retirarPrecio(id: number, precioId: number): Observable<PrecioLista[]> {
    return this.http.delete<{ datos: PrecioLista[] }>(this.url(`${this.root}/${id}/precios/${precioId}`)).pipe(map(r => r.datos));
  }

  sugerido(
    id: number, query: { productoId: number; unidadId?: number; presentacionId?: number; cantidad?: number; fecha?: string },
  ): Observable<PrecioLista | null> {
    return this.get<PrecioLista | null>(`${this.root}/${id}/precios/sugerido`, query);
  }

  desempeno(id: number, desde?: string, hasta?: string): Observable<DesempenoProveedor> {
    return this.get<DesempenoProveedor>(`${this.root}/${id}/desempeno`, { desde, hasta });
  }
}
