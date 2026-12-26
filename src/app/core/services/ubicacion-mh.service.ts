import { Injectable } from '@angular/core';
import { Observable, catchError, shareReplay, throwError } from 'rxjs';
import { API } from '@core/constants';
import { UbicacionesMh } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class UbicacionMhService extends BaseApiService {
  private catalog$?: Observable<UbicacionesMh>;

  // The catalog is the same for every company, so one in-memory copy serves the whole session.
  obtener(): Observable<UbicacionesMh> {
    this.catalog$ ??= this.get<UbicacionesMh>(API.UBICACIONES_MH).pipe(
      catchError(error => {
        this.catalog$ = undefined;
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.catalog$;
  }
}
