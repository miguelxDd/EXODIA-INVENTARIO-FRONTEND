import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { InventoryScanResponse } from '@core/models';
import { BaseApiService } from '../base-api.service';
import { ReaderPreferencesService } from './reader-preferences.service';

@Injectable({ providedIn: 'root' })
export class InventoryScanService extends BaseApiService {
  private readonly reader = inject(ReaderPreferencesService);

  read(code: string): Observable<InventoryScanResponse> {
    // The parenthesised form of a GS1 reading needs no separator, so the company's substitute never reaches the server.
    return this.get<InventoryScanResponse>(API.LECTURAS, { codigo: this.reader.parse(code)?.readable ?? code });
  }
}
