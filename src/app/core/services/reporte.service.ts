import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import {
  FormatoVistaPrevia, PlantillaReporte, PlantillaReporteResuelta, ReporteDefinicion, SolicitudReporte, TrabajoReporte,
  TrabajoReportePagina,
} from '@core/models/reportes.model';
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

  plantilla(reporte: string | null): Observable<PlantillaReporteResuelta> {
    return this.get<PlantillaReporteResuelta>(API.REPORTES_PLANTILLAS, { reporte: reporte ?? undefined });
  }

  guardarPlantilla(plantilla: PlantillaReporte): Observable<PlantillaReporteResuelta> {
    return this.put<PlantillaReporteResuelta>(API.REPORTES_PLANTILLAS, plantilla);
  }

  restablecerPlantilla(reporte: string | null, version: number | null): Observable<void> {
    const query = new URLSearchParams();
    if (reporte) query.set('reporte', reporte);
    if (version !== null) query.set('version', String(version));
    const params = query.toString();
    return this.delete(params ? `${API.REPORTES_PLANTILLAS}?${params}` : API.REPORTES_PLANTILLAS);
  }

  vistaPrevia(plantilla: PlantillaReporte, formato: FormatoVistaPrevia): Observable<Blob> {
    return this.http.post(this.url(`${API.REPORTES_PLANTILLAS}/vista-previa`), { ...plantilla, formato }, { responseType: 'blob' });
  }
}
