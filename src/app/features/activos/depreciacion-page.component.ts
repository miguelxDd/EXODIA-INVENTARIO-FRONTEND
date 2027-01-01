import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { DEPRECIACION_UI, ACTIVOS_UI } from '@core/constants';
import { CorridaDepreciacion, Depreciacion } from '@core/models';
import { ActivosService } from '@core/services';
import { toIsoDay } from '@core/utils/iso-day';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { command, resource } from '@shared/utils/resource';
import { businessNow } from '@core/utils/business-date';

@Component({
  selector: 'app-depreciacion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [UsdPipe],
  imports: [FormFieldComponent, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, TableModule, LoadErrorComponent,
    RequiereDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    <section class="surface-panel">
      <form class="page-toolbar" (submit)="$event.preventDefault(); load()">
        <app-form-field [label]="assets.PERIOD" for="periodo" [control]="period" [error]="running.of('periodo')">
          <input pInputText type="month" id="periodo" [formControl]="period" />
        </app-form-field>
        <p-button type="submit" [label]="ui.QUERY" icon="pi pi-search" severity="secondary" [outlined]="true" />
        <p-button *appRequiere="'activos.depreciacion.ejecutar'" [label]="ui.RUN" icon="pi pi-play" [loading]="running.busy()"
          (onClick)="run()" />
      </form>
      @if (running.error()) { <p-message severity="error" role="alert" [text]="running.error()!" /> }
      @if (result(); as r) {
        <p-message severity="success" [text]="summary()" />
        @if (r.omitidos.length) {
          <section aria-labelledby="skipped"><h2 id="skipped">{{ ui.SKIPPED }}</h2>
            <ul>@for (o of r.omitidos; track o.activoId) { <li><a [routerLink]="['/activos/registro', o.activoId]">{{ o.codigo }}</a>: {{ o.motivo }}</li> }</ul>
          </section>
        }
      }
    </section>
    <section class="surface-panel">
      @if (items.error()) {
        <app-load-error [message]="items.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="items.data() ?? []" [loading]="items.loading()" styleClass="p-datatable-sm" [paginator]="(items.data()?.length ?? 0) > 50"
          [rows]="50">
          <ng-template #header>
            <tr><th>{{ assets.CODE }}</th><th>{{ assets.NAME }}</th><th class="num">{{ assets.AMOUNT }}</th><th class="num">{{ assets.NET }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr><td><a [routerLink]="['/activos/registro', row.activoId]">{{ row.codigo }}</a></td><td class="wrap">{{ row.nombre }}</td>
              <td class="num">{{ row.importe | usd }}</td><td class="num">{{ row.valorNeto | usd }}</td></tr>
          </ng-template>
          <ng-template #footer>
            @if (items.data()?.length) { <tr><td colspan="2">{{ ui.TOTAL }}</td><td class="num">{{ total() | usd }}</td><td></td></tr> }
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
  `,
})
export class DepreciacionPageComponent {
  private readonly api = inject(ActivosService);
  private readonly money = inject(UsdPipe);

  readonly ui = DEPRECIACION_UI;
  readonly assets = ACTIVOS_UI;
  readonly items = resource<Depreciacion[]>();
  readonly result = signal<CorridaDepreciacion | null>(null);
  readonly period = new FormControl(toIsoDay(businessNow()).slice(0, 7), { nonNullable: true, validators: [Validators.required] });

  readonly total = computed(() => (this.items.data() ?? []).reduce((sum, row) => sum + Math.round(row.importe * 100), 0) / 100);
  readonly summary = computed(() => {
    const r = this.result();
    return r ? `${DEPRECIACION_UI.RAN(r.depreciados, this.money.transform(r.importe))} ${DEPRECIACION_UI.ALREADY(r.yaDepreciados)}` : '';
  });

  readonly running = command(['periodo'], this.period);

  constructor() {
    this.load();
  }

  load(): void {
    if (this.period.invalid) return;
    this.result.set(null);
    this.items.load(this.api.depreciacionesDelPeriodo(this.period.value));
  }

  run(): void {
    if (this.period.invalid) return;
    this.running.run(this.api.depreciar(this.period.value), result => {
      this.result.set(result);
      this.items.load(this.api.depreciacionesDelPeriodo(result.periodo));
    });
  }
}
