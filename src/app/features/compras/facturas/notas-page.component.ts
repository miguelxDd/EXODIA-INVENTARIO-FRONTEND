import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { NOTA_UI } from '@core/constants';
import { businessNow } from '@core/utils/business-date';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { toIsoDate } from '../ordenes/orden-utils';
import { NotasListaComponent } from './notas-lista.component';

const firstOfMonth = () => {
  const now = businessNow();
  return new Date(now.getFullYear(), now.getMonth(), 1);
};

@Component({
  selector: 'app-notas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DatePickerModule, FechaInicialDirective, FormFieldComponent, NotasListaComponent],
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    <form class="page-toolbar" [formGroup]="form" (ngSubmit)="search()">
      <app-form-field [label]="ui.FROM" for="np-desde" [control]="form.controls.desde" [messages]="{ required: ui.PERIOD_REQUIRED }">
        <p-datepicker appFechaInicial inputId="np-desde" formControlName="desde" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
      </app-form-field>
      <app-form-field [label]="ui.TO" for="np-hasta" [control]="form.controls.hasta" [messages]="{ required: ui.PERIOD_REQUIRED }">
        <p-datepicker appFechaInicial inputId="np-hasta" formControlName="hasta" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
      </app-form-field>
      <p-button type="submit" [label]="ui.SEARCH" icon="pi pi-search" />
    </form>
    <section class="surface-panel"><app-notas-lista [period]="period()" /></section>
  `,
})
export class NotasPageComponent {
  readonly ui = NOTA_UI;
  readonly form = new FormGroup({
    desde: new FormControl<Date | null>(firstOfMonth(), Validators.required),
    hasta: new FormControl<Date | null>(businessNow(), Validators.required),
  });
  readonly period = signal<{ desde: string; hasta: string } | undefined>(this.read());

  search(): void {
    this.form.markAllAsTouched();
    const period = this.read();
    if (period) this.period.set(period);
  }

  private read(): { desde: string; hasta: string } | undefined {
    const { desde, hasta } = this.form.getRawValue();
    return desde && hasta ? { desde: toIsoDate(desde), hasta: toIsoDate(hasta) } : undefined;
  }
}
