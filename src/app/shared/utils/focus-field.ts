import { Injector, afterNextRender } from '@angular/core';

// Focuses and selects a field that may not be rendered yet (a line that was just added).
export function focusFieldAfterRender(injector: Injector, id: string): void {
  afterNextRender(() => {
    const field = document.getElementById(id) as HTMLInputElement | null;
    field?.focus();
    field?.select?.();
  }, { injector });
}
