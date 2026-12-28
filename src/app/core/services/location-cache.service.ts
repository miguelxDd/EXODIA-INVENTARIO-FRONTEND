import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { UbicacionResponse } from '@core/models';
import { RefCache } from './ref-cache';
import { UbicacionService } from './ubicacion.service';

// One location by id, also the deactivated ones: old documents still point at them.
@Injectable({ providedIn: 'root' })
export class LocationCacheService extends RefCache<number, UbicacionResponse> {
  private readonly ubicaciones = inject(UbicacionService);

  protected fetch(id: number): Observable<UbicacionResponse> {
    return this.ubicaciones.obtenerPorId(id);
  }
}
