import { Injectable, computed, inject, signal } from '@angular/core';
import { APP_CONSTANTS } from '@core/constants/app.constants';
import { AppearanceService } from './appearance.service';

@Injectable({ providedIn: 'root' })
export class SidebarStateService {
  private readonly appearance = inject(AppearanceService);
  private readonly choice = signal<boolean | null>(this.read());

  readonly collapsed = computed(() => this.choice() ?? this.appearance.collapsedByDefault());

  toggle(): void {
    const next = !this.collapsed();
    this.choice.set(next);
    try {
      window.localStorage.setItem(APP_CONSTANTS.SIDEBAR_KEY, String(next));
    } catch {
      // Storage may be unavailable; the choice stays in memory.
    }
  }

  private read(): boolean | null {
    try {
      const stored = window.localStorage.getItem(APP_CONSTANTS.SIDEBAR_KEY);
      return stored === null ? null : stored === 'true';
    } catch {
      return null;
    }
  }
}
