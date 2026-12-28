import { Injector, afterNextRender } from '@angular/core';

/** After a rejected submit, scrolls to and focuses the first field showing an error. */
export function focusFirstError(injector: Injector): void {
  afterNextRender(() => {
    const field = document.querySelector<HTMLElement>('.form-field--invalid');
    field?.closest('details')?.setAttribute('open', '');
    field?.querySelector<HTMLElement>('input, textarea, [role="combobox"]')?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: 'center' });
  }, { injector });
}
