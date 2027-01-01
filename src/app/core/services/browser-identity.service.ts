import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpContext } from '@angular/common/http';
import { DestroyRef, Injectable, PLATFORM_ID, computed, effect, inject, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Subscription, catchError, forkJoin, of } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { DEFAULT_BRAND } from '@core/constants/tenant.constants';
import { BACKGROUND_REQUEST } from '@core/utils/http-context';
import { normalizeHex } from '@core/utils/appearance-theme';
import { AppearanceService } from './appearance.service';
import { PageTitleService } from './page-title.service';
import { SessionService } from './session.service';
import { TenantService } from './tenant.service';

/** What the browser shows of the company: tab title, tab icon and bar color. */
@Injectable({ providedIn: 'root' })
export class BrowserIdentityService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly http = inject(HttpClient);
  private readonly title = inject(Title);
  private readonly session = inject(SessionService);
  private readonly tenant = inject(TenantService);
  private readonly appearance = inject(AppearanceService);
  private iconRequest?: Subscription;
  private objectUrls: string[] = [];

  /** Label of the open page; the company name is appended. */
  readonly page = inject(PageTitleService).page;
  readonly name = computed(() =>
    this.session.companyName() || this.tenant.brand()?.nombreComercial || DEFAULT_BRAND.name);

  constructor() {
    if (!this.browser) return;
    inject(DestroyRef).onDestroy(() => this.release());
    effect(() => {
      const page = this.page();
      this.title.setTitle(page && page !== this.name() ? `${page} · ${this.name()}` : this.name());
    });
    const signedIn = computed(() => this.session.companyId() !== undefined && !this.session.restricted());
    effect(() => {
      const inside = signedIn();
      this.session.companyId();
      // The logo is read again with every change of the appearance, so it also tells when the icon changed.
      const hasLogo = !!this.appearance.logoUrl();
      const brand = this.tenant.brand();
      untracked(() => {
        if (inside) this.loadOwnIcon(hasLogo);
        else this.showPublicIcon(brand?.icono);
      });
    });
    effect(() => {
      const color = signedIn() ? this.appearance.settings().colorPrimarioEfectivo : this.tenant.brand()?.colorPrimario;
      this.meta('theme-color').setAttribute('content', normalizeHex(color) ?? DEFAULT_BRAND.color);
    });
  }

  private loadOwnIcon(hasLogo: boolean): void {
    this.release();
    if (!hasLogo) return this.showDefaultIcon();
    const read = (tamano: number) => this.http.get(`${API.BASE_URL}${API.APPEARANCE}/icono`, {
      params: { tamano }, responseType: 'blob', cache: 'no-cache',
      context: new HttpContext().set(BACKGROUND_REQUEST, true),
    }).pipe(catchError(() => of(null)));
    this.iconRequest = forkJoin([read(32), read(180)]).subscribe(([small, large]) => {
      if (!small) return this.showDefaultIcon();
      this.setIcon('icon', this.objectUrl(small), small.type);
      if (large) this.setIcon('apple-touch-icon', this.objectUrl(large), large.type);
      else this.removeLink('apple-touch-icon');
    });
  }

  private showPublicIcon(path: string | undefined): void {
    this.release();
    const small = this.tenant.assetUrl(path, { tamano: 32 });
    if (!small) return this.showDefaultIcon();
    this.setIcon('icon', small);
    this.setIcon('apple-touch-icon', this.tenant.assetUrl(path, { tamano: 180 })!);
  }

  private showDefaultIcon(): void {
    this.setIcon('icon', DEFAULT_BRAND.icon, 'image/x-icon');
    this.removeLink('apple-touch-icon');
  }

  private objectUrl(blob: Blob): string {
    const url = URL.createObjectURL(blob);
    this.objectUrls.push(url);
    return url;
  }

  private release(): void {
    this.iconRequest?.unsubscribe();
    this.objectUrls.forEach(url => URL.revokeObjectURL(url));
    this.objectUrls = [];
  }

  private setIcon(rel: string, href: string, type?: string): void {
    let link = this.document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!link) {
      link = this.document.createElement('link');
      link.rel = rel;
      this.document.head.appendChild(link);
    }
    if (type) link.type = type;
    else link.removeAttribute('type');
    link.setAttribute('href', href);
  }

  private removeLink(rel: string): void {
    this.document.head.querySelector(`link[rel="${rel}"]`)?.remove();
  }

  private meta(name: string): HTMLMetaElement {
    let meta = this.document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
    if (!meta) {
      meta = this.document.createElement('meta');
      meta.name = name;
      this.document.head.appendChild(meta);
    }
    return meta;
  }
}
