import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DatePickerModule } from 'primeng/datepicker';
import { FechaInicialDirective } from './fecha-inicial.directive';

@Component({
  imports: [ReactiveFormsModule, DatePickerModule, FechaInicialDirective],
  template: '<p-datepicker appFechaInicial [formControl]="date" dateFormat="dd/mm/yy" />',
})
class HostComponent {
  readonly date = new FormControl(new Date(2026, 11, 31));
}

describe('FechaInicialDirective', () => {
  it('muestra la fecha que el formulario ya traía al pintarse', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('input')?.value).toBe('31/12/2026');
  });
});
