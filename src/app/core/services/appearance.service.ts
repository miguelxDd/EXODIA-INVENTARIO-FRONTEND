import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal, untracked } from '@angular/core';
import { updatePreset } from '@primeuix/themes';
import type { Preset } from '@primeuix/themes/types';
import { Observable, catchError, of, tap } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { APPEARANCE_DEFAULTS } from '@core/constants/appearance.constants';
import type { AparienciaRequest, AparienciaResponse } from '@core/models';
import { buildPresetPatch, normalizeHex, primaryPalette, readableTextOn } from '@core/utils/appearance-theme';
import { BaseApiService } from './base-api.service';
import { ReaderPreferencesService } from './scan/reader-preferences.service';
import { SessionService } from './session.service';
import { TenantService } from './tenant.service';
import { ThemeService } from './theme.service';

@Injectable({ providedIn: 'root' })
export class AppearanceService extends BaseApiService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly session = inject(SessionService);
  private readonly tenant = inject(TenantService);
  private readonly theme = inject(ThemeService);
  private readonly reader = inject(ReaderPreferencesService);
  private requestId = 0;
  private saved: AparienciaResponse = APPEARANCE_DEFAULTS;

  readonly settings = signal<AparienciaResponse>(APPEARANCE_DEFAULTS);
  readonly logoUrl = signal<string | null>(null);
  readonly navigation = computed(() => this.settings().navegacion);
  readonly collapsedByDefault = computed(() => this.settings().menuColapsado);

  constructor() {
    super();
    effect(() => {
      const companyId = this.session.companyId();
      // A restricted session may not read the company settings.
      const restricted = this.session.restricted();
      // Before signing in, the company of the address paints the screen with its color.
      const color = companyId === undefined ? this.tenant.brand()?.colorPrimario : undefined;
      untracked(() => {
        if (companyId !== undefined && !restricted) this.load();
        else if (color) this.applyPublicColor(color);
        else this.reset();
      });
    });
  }

  // Reloads the appearance of the active company; any failure keeps the defaults.
  load(): void {
    const id = ++this.requestId;
    this.fetch().subscribe(settings => {
      if (id === this.requestId) this.applySettings(settings ?? APPEARANCE_DEFAULTS);
    });
  }

  // Raw read for the settings screen: unlike load(), the caller sees the failure.
  current(): Observable<AparienciaResponse> {
    return this.get<AparienciaResponse>(API.APPEARANCE);
  }

  save(request: AparienciaRequest): Observable<AparienciaResponse> {
    return this.put<AparienciaResponse>(API.APPEARANCE, request).pipe(tap(settings => this.applySettings(settings)));
  }

  // Applies unsaved settings to the whole app until restore() or a save.
  preview(settings: AparienciaResponse): void {
    this.render(settings);
  }

  // Shows brand colors being edited, only when the company paints the interface with its brand.
  previewBrandColors(primary: string | null, secondary: string | null): void {
    if (!this.saved.usarColoresMarca) return;
    this.render({
      ...this.saved,
      colorPrimarioEfectivo: primary ?? this.saved.colorPrimarioEfectivo,
      colorSecundarioEfectivo: secondary ?? this.saved.colorSecundarioEfectivo,
    });
  }

  restore(): void {
    if (this.settings() !== this.saved) this.render(this.saved);
  }

  reset(): void {
    this.requestId++;
    if (this.settings() === APPEARANCE_DEFAULTS) return;
    this.applySettings(APPEARANCE_DEFAULTS);
  }

  private applyPublicColor(color: string): void {
    this.requestId++;
    this.applySettings({ ...APPEARANCE_DEFAULTS, colorPrimarioEfectivo: color });
  }

  private fetch(): Observable<AparienciaResponse | null> {
    return this.get<AparienciaResponse>(API.APPEARANCE).pipe(catchError(() => of(null)));
  }

  private applySettings(settings: AparienciaResponse): void {
    this.saved = settings;
    this.reader.useSubstitute(settings.sustitutoGs1);
    this.render(settings);
    this.loadLogo(settings);
  }

  private render(settings: AparienciaResponse): void {
    this.settings.set(settings);
    this.theme.setCompanyMode(settings.modoColor);
    this.applyTheme(settings);
  }

  private applyTheme(settings: AparienciaResponse): void {
    if (!this.browser) return;
    updatePreset(buildPresetPatch(settings) as Preset);
    const root = this.document.documentElement;
    const primary = primaryPalette(settings);
    root.style.setProperty('--brand-primary', primary['500']);
    root.style.setProperty('--brand-primary-light', primary['400']);
    root.style.setProperty('--brand-primary-dark', primary['700']);
    this.setSecondary(settings);
    root.dataset['density'] = settings.densidad.toLowerCase();
  }

  private setSecondary(settings: AparienciaResponse): void {
    const root = this.document.documentElement;
    const secondary = normalizeHex(settings.colorSecundarioEfectivo);
    if (!secondary) {
      root.style.removeProperty('--brand-secondary');
      root.style.removeProperty('--brand-secondary-contrast');
      return;
    }
    root.style.setProperty('--brand-secondary', secondary);
    root.style.setProperty('--brand-secondary-contrast', readableTextOn(secondary));
  }

  private loadLogo(settings: AparienciaResponse): void {
    this.revokeLogo();
    if (!this.browser || !settings.tieneLogo) return;
    const id = this.requestId;
    this.http.get(this.url(`${API.APPEARANCE}/logo`), { responseType: 'blob', cache: 'no-cache' })
      .pipe(catchError(() => of(null)))
      .subscribe(blob => {
        if (blob && id === this.requestId) this.logoUrl.set(URL.createObjectURL(blob));
      });
  }

  private revokeLogo(): void {
    const url = this.logoUrl();
    if (url) URL.revokeObjectURL(url);
    this.logoUrl.set(null);
  }
}
