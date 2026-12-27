import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { ReporteDefinicion, SolicitudReporte, TrabajoReporte, TrabajoReportePagina } from '@core/models/reportes.model';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ReporteService extends BaseApiService {

  catalogo(): Observable<ReporteDefinicion[]> {
    return this.get<ReporteDefinicion[]>(API.REPORTES);
  }

  solicitar(solicitud: SolicitudReporte, idempotencyKey: string): Observable<TrabajoReporte> {
    return this.postCommand<TrabajoReporte>(API.REPORTES_TRABAJOS, solicitud, idempotencyKey);
  }

  trabajos(pagina: number, tamano: number): Observable<TrabajoReportePagina> {
    return this.get<TrabajoReportePagina>(API.REPORTES_TRABAJOS, { pagina, tamano });
  }

  archivo(id: number): Observable<Blob> {
    return this.getBlob(`${API.REPORTES_TRABAJOS}/${id}/archivo`);
  }
}
