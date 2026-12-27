import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import type { AceptarInvitacionRequest, RegistroRequest } from '@core/models';

// Not a BaseApiService: these answers may be empty and must never follow a redirect with the code.
const OPTIONS = { timeout: 15000, redirect: 'error', transferCache: false } as const;

@Injectable({ providedIn: 'root' })
export class InvitacionService {
  private readonly http = inject(HttpClient);

  register(request: RegistroRequest): Observable<unknown> {
    return this.http.post(`${API.ACCESS}/registro`, request, OPTIONS);
  }

  accept(request: AceptarInvitacionRequest): Observable<unknown> {
    return this.http.post(`${API.ACCESS}/invitaciones/aceptar`, request, OPTIONS);
  }
}
