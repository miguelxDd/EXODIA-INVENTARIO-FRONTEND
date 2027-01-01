import { isPlatformBrowser, DOCUMENT } from '@angular/common';
import { HttpClient, HttpContext, type HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, PLATFORM_ID, inject, signal } from '@angular/core';
import { API } from '@core/constants/api.constants';
import type { ApiResponse } from '@core/models/api-response.model';
import type { MarcaPublica } from '@core/models/tenant.model';
import { BACKGROUND_REQUEST } from '@core/utils/http-context';
import { tenantSubdomain } from '@core/utils/tenant-host';

export const TENANT_SUBDOMAIN = new InjectionToken<string | null>('tenant-subdomain', {
  providedIn: 'root',
  factory: () => isPlatformBrowser(inject(PLATFORM_ID)) ? tenantSubdomain(inject(DOCUMENT).location.hostname) : null,
});

type BrandStatus = 'none' | 'loading' | 'ready' | 'unknown' | 'unavailable';

/** Public brand of the company named by the address, shown before signing in. */
@Injectable({ providedIn: 'root' })
export class TenantService {
  private readonly http = inject(HttpClient);
  readonly subdomain = inject(TENANT_SUBDOMAIN);
  readonly brand = signal<MarcaPublica | null>(null);
  readonly status = signal<BrandStatus>('none');

  constructor() {
    if (this.subdomain) this.load(this.subdomain);
  }

  /** The public images come as paths relative to the API. */
  assetUrl(path: string | undefined, params: Record<string, number> = {}): string | null {
    if (!path) return null;
    const query = Object.entries(params).map(([key, value]) => `${key}=${value}`).join('&');
    const separator = path.includes('?') ? '&' : '?';
    return `${API.BASE_URL}${path}${query ? separator + query : ''}`;
  }

  private load(subdomain: string): void {
    this.status.set('loading');
    this.http.get<ApiResponse<MarcaPublica>>(`${API.BASE_URL}${API.PUBLIC_BRAND}`, {
      params: { subdominio: subdomain }, context: new HttpContext().set(BACKGROUND_REQUEST, true),
    }).subscribe({
      next: response => {
        this.brand.set(response.datos);
        this.status.set('ready');
      },
      error: (error: HttpErrorResponse) => this.status.set(error.status === 404 ? 'unknown' : 'unavailable'),
    });
  }
}
