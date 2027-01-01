import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { DEUDA_UI, PRESTAMOS_UI } from '@core/constants';
import { CorridaDevengo, PorcionDeuda } from '@core/models';
import { FinanciamientoService } from '@core/services';
import { toIsoDay } from '@core/utils/iso-day';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { command, resource } from '@shared/utils/resource';
import { businessNow } from '@core/utils/business-date';

@Component({
  selector: 'app-deuda-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [UsdPipe],
  imports: [FormFieldComponent, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, TableModule, LoadErrorComponent,
    RequiereDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    <section class="surface-panel">
      <form *appRequiere="'financiamiento.devengo.ejecutar'" class="page-toolbar" (submit)="$event.preventDefault(); accrue()">
        <app-form-field [label]="loans.PERIOD" for="periodo" [control]="period" [error]="running.of('periodo')">
          <input pInputText type="month" id="periodo" [formControl]="period" />
        </app-form-field>
        <p-button type="submit" [label]="ui.ACCRUE" icon="pi pi-play" [loading]="running.busy()" />
      </form>
      @if (running.error()) { <p-message severity="error" role="alert" [text]="running.error()!" /> }
      @if (result(); as r) {
        <p-message severity="success" [text]="summary()" />
        @if (r.omitidos.length) {
          <section aria-labelledby="skipped"><h2 id="skipped">{{ ui.SKIPPED }}</h2>
            <ul>@for (o of r.omitidos; track o.contratoId) {
              <li><a [routerLink]="['/financiamiento/contratos', o.contratoId]">{{ o.numero }}</a>: {{ o.motivo }}</li> }</ul>
          </section>
        }
      }
    </section>
    <section class="surface-panel" aria-labelledby="portion">
      <h2 id="portion">{{ ui.AS_OF }}</h2>
      <form class="page-toolbar" (submit)="$event.preventDefault(); load()">
        <input pInputText type="date" [formControl]="date" [attr.aria-label]="ui.AS_OF" />
        <p-button type="submit" [label]="ui.QUERY" icon="pi pi-search" severity="secondary" [outlined]="true" />
      </form>
      @if (portion.error()) {
        <app-load-error [message]="portion.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="portion.data()?.contratos ?? []" [loading]="portion.loading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ loans.NUMBER }}</th><th class="num">{{ ui.BALANCE }}</th><th class="num">{{ ui.CURRENT }}</th>
              <th class="num">{{ ui.NON_CURRENT }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr><td><a [routerLink]="['/financiamiento/contratos', row.contratoId]">{{ row.numero }}</a></td>
              <td class="num">{{ row.saldo | usd }}</td><td class="num">{{ row.corriente | usd }}</td>
              <td class="num">{{ row.noCorriente | usd }}</td></tr>
          </ng-template>
          <ng-template #footer>
            @if (portion.data()?.contratos?.length) {
              <tr><td colspan="2">{{ loans.TOTAL }}</td><td class="num">{{ portion.data()!.corriente | usd }}</td>
                <td class="num">{{ portion.data()!.noCorriente | usd }}</td></tr>
            }
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
  `,
})
export class DeudaPageComponent {
  private readonly api = inject(FinanciamientoService);
  private readonly money = inject(UsdPipe);

  readonly ui = DEUDA_UI;
  readonly loans = PRESTAMOS_UI;
  readonly portion = resource<PorcionDeuda>();
  readonly result = signal<CorridaDevengo | null>(null);
  readonly period = new FormControl(toIsoDay(businessNow()).slice(0, 7), { nonNullable: true, validators: [Validators.required] });
  readonly date = new FormControl(toIsoDay(businessNow()), { nonNullable: true, validators: [Validators.required] });

  readonly summary = computed(() => {
    const r = this.result();
    return r ? `${DEUDA_UI.ACCRUED(r.devengados, this.money.transform(r.importe))} ${DEUDA_UI.ALREADY(r.yaDevengados)}` : '';
  });

  readonly running = command(['periodo'], this.period);

  constructor() {
    this.load();
  }

  load(): void {
    if (this.date.valid) this.portion.load(this.api.porciones(this.date.value));
  }

  accrue(): void {
    if (this.period.invalid) return;
    this.running.run(this.api.devengar(this.period.value), result => {
      this.result.set(result);
      this.load();
    });
  }
}
