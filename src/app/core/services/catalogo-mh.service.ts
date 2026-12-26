import { Injectable } from '@angular/core';
import { Observable, catchError, shareReplay, throwError } from 'rxjs';
import { API } from '@core/constants';
import { PaisMh, UnidadesMh } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class CatalogoMhService extends BaseApiService {
  private paises$?: Observable<PaisMh[]>;

  // Countries are the same for every company; unit equivalences are not, so they are never cached.
  paises(): Observable<PaisMh[]> {
    this.paises$ ??= this.get<PaisMh[]>(API.PAISES_MH).pipe(
      catchError(error => {
        this.paises$ = undefined;
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.paises$;
  }

  unidades(): Observable<UnidadesMh> {
    return this.get<UnidadesMh>(API.UNIDADES_MH);
  }
}
