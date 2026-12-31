import { Injector, afterNextRender } from '@angular/core';

/** After a rejected submit, scrolls to and focuses the first field showing an error. */
export function focusFirstError(injector: Injector): void {
  afterNextRender(() => {
    const field = document.querySelector<HTMLElement>('.form-field--invalid');
    field?.closest('details')?.setAttribute('open', '');
    const control = field?.querySelector<HTMLElement>('input, textarea, [role="combobox"]');
    control?.focus({ preventScroll: true });
    // Focusing a date opens its calendar over the error; Escape closes it without reaching an enclosing dialog.
    if (control?.closest('p-datepicker')) control.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27 }));
    field?.scrollIntoView({ block: 'center' });
  }, { injector });
}
