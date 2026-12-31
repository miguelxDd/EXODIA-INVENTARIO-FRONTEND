import { AfterViewInit, Directive, inject } from '@angular/core';
import { DatePicker } from 'primeng/datepicker';

// PrimeNG drops a value written before its input exists, as reactive forms do on first render.
@Directive({ selector: 'p-datepicker[appFechaInicial]' })
export class FechaInicialDirective implements AfterViewInit {
  private readonly picker = inject(DatePicker);

  ngAfterViewInit(): void {
    this.picker.updateInputfield();
  }
}
