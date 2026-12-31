import { Directive, afterNextRender, inject } from '@angular/core';
import { DatePicker } from 'primeng/datepicker';

// PrimeNG drops a value written before its input exists, as reactive forms do on first render.
@Directive({ selector: 'p-datepicker[appFechaInicial]' })
export class FechaInicialDirective {
  constructor() {
    const picker = inject(DatePicker);
    afterNextRender(() => picker.updateInputfield());
  }
}
