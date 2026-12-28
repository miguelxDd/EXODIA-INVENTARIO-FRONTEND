import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { APP_CONSTANTS } from '@core/constants/app.constants';
import type { ModoColor } from '@core/models';

type ThemeMode = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly browser = isPlatformBrowser(this.platformId);
  private readonly storageKey = APP_CONSTANTS.THEME_KEY;

  private readonly userMode = signal<ThemeMode | null>(null);
  private readonly companyMode = signal<ModoColor>('SISTEMA');
  private readonly systemDark = signal(false);

  readonly mode = computed<ThemeMode>(() => this.userMode() ?? this.companyDefault());
  readonly isDark = computed(() => this.mode() === 'dark');

  constructor() {
    if (!this.browser) return;
    this.userMode.set(this.readStoredMode());
    this.watchSystemPreference();
    effect(() => this.apply(this.mode()));
  }

  setMode(mode: ThemeMode): void {
    this.userMode.set(mode);
    this.store(mode);
  }

  toggle(): void {
    this.setMode(this.isDark() ? 'light' : 'dark');
  }

  setCompanyMode(mode: ModoColor): void {
    this.companyMode.set(mode);
  }

  private companyDefault(): ThemeMode {
    const mode = this.companyMode();
    if (mode === 'SISTEMA') return this.systemDark() ? 'dark' : 'light';
    return mode === 'OSCURO' ? 'dark' : 'light';
  }

  private apply(mode: ThemeMode): void {
    const root = this.document.documentElement;
    root.classList.toggle('app-dark', mode === 'dark');
    root.dataset['theme'] = mode;
    root.style.colorScheme = mode;
  }

  private store(mode: ThemeMode): void {
    try {
      window.localStorage.setItem(this.storageKey, mode);
    } catch {
      // Storage may be unavailable; the choice stays applied in memory.
    }
  }

  private readStoredMode(): ThemeMode | null {
    try {
      const storedMode = window.localStorage.getItem(this.storageKey);
      return storedMode === 'light' || storedMode === 'dark' ? storedMode : null;
    } catch {
      return null;
    }
  }

  private watchSystemPreference(): void {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    this.systemDark.set(query.matches);
    query.addEventListener('change', event => this.systemDark.set(event.matches));
  }
}
