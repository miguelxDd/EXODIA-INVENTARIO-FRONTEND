import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import type { AuditoriaFiltros, AuditoriaPagina } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class AuditoriaAccesoService extends BaseApiService {
  list(filters: AuditoriaFiltros): Observable<AuditoriaPagina> {
    return this.get<AuditoriaPagina>('/api/v1/accesos/auditoria', { ...filters });
  }
}
