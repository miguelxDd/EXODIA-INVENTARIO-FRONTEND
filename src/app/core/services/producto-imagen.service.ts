import { HttpClient, HttpEventType, HttpXhrBackend } from '@angular/common/http';
import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Observable, filter, map } from 'rxjs';
import { API } from '@core/constants';
import { authInterceptor } from '@core/interceptors/auth.interceptor';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ApiResponse, ProductoImagenSubida } from '@core/models';

export type SubidaImagen =
  | { progreso: number; imagen?: undefined }
  | { progreso: 100; imagen: ProductoImagenSubida };

@Injectable({ providedIn: 'root' })
export class ProductoImagenService {
  private readonly http: HttpClient;

  constructor() {
    const backend = inject(HttpXhrBackend);
    const injector = inject(EnvironmentInjector);
    // The app client uses fetch, which cannot report upload progress.
    this.http = new HttpClient({
      handle: request => runInInjectionContext(injector, () =>
        authInterceptor(request, authorized => errorInterceptor(authorized, final => backend.handle(final)))),
    });
  }

  subir(id: number, archivo: Blob, nombre: string): Observable<SubidaImagen> {
    const form = new FormData();
    form.append('archivo', archivo, nombre);
    return this.http.put<ApiResponse<ProductoImagenSubida>>(`${API.BASE_URL}${API.PRODUCTOS}/${id}/imagen`, form,
      { observe: 'events', reportProgress: true }).pipe(
      map((event): SubidaImagen | null => {
        if (event.type === HttpEventType.UploadProgress) {
          return { progreso: event.total ? Math.round(event.loaded * 100 / event.total) : 0 };
        }
        return event.type === HttpEventType.Response ? { progreso: 100, imagen: event.body!.datos } : null;
      }),
      filter((event): event is SubidaImagen => event !== null),
    );
  }
}
