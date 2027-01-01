import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { LIQUIDACIONES_UI, TRIBUTACION_UI } from '@core/constants';
import { Liquidacion } from '@core/models';
import { TributacionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { command, resource } from '@shared/utils/resource';
import { toIsoDate } from '../compras/ordenes/orden-utils';
import { businessNow } from '@core/utils/business-date';
import { secondSignatureText } from '@core/utils/second-signature';

@Component({
  selector: 'app-liquidaciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, CurrencyPipe, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, TableModule, TagModule,
    LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ subtitle() }}</p></div></div>
    <p-message severity="info" [text]="common.NEVER_SENDS" />
    <section class="surface-panel">
      <form *appRequiere="'tributacion.liquidacion.calcular'" class="page-toolbar" (submit)="$event.preventDefault(); calculate()">
        <app-form-field [label]="common.PERIOD" for="periodo" [control]="period" [error]="calculating.of('periodo')">
          <input pInputText type="month" id="periodo" [formControl]="period" />
        </app-form-field>
        <p-button type="submit" [label]="ui.CALCULATE" icon="pi pi-calculator" [loading]="calculating.busy()" />
      </form>
      @if (calculating.error()) { <p-message severity="error" role="alert" [text]="calculating.error()!" /> }
    </section>
    <section class="surface-panel">
      @if (items.error()) {
        <app-load-error [message]="items.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="items.data() ?? []" [loading]="items.loading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ common.PERIOD }}</th><th>{{ ui.VERSION }}</th><th class="num">{{ ui.TOTAL_TO_PAY }}</th><th class="num">{{ ui.CARRY }}</th>
              <th>{{ common.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="[row.id]">{{ row.periodo }}</a></td>
              <td>{{ row.numeroVersion }}</td>
              <td class="num">{{ row.totalPagar | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num">{{ row.remanente | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td><p-tag [value]="stateName(row)" [severity]="severity(row)" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `.num { text-align: right; white-space: nowrap; }`,
})
export class LiquidacionesPageComponent {
  private readonly api = inject(TributacionService);
  private readonly router = inject(Router);

  readonly ui = LIQUIDACIONES_UI;
  readonly subtitle = secondSignatureText(this.ui.SUBTITLE, this.ui.SUBTITLE_EXEMPT);
  readonly common = TRIBUTACION_UI;
  readonly items = resource<Liquidacion[]>();
  readonly period = new FormControl(toIsoDate(businessNow()).slice(0, 7), { nonNullable: true, validators: [Validators.required] });

  readonly calculating = command(['periodo'], this.period);

  constructor() {
    this.load();
  }

  stateName(row: Liquidacion): string { return LIQUIDACIONES_UI.STATES[row.estado]; }
  severity(row: Liquidacion) { return LIQUIDACIONES_UI.SEVERITY[row.estado]; }

  load(): void {
    this.items.load(this.api.liquidaciones());
  }

  calculate(): void {
    if (this.period.invalid) return;
    this.calculating.run(this.api.calcular(this.period.value), result =>
      void this.router.navigate(['/tributacion/liquidaciones', result.id]));
  }
}
