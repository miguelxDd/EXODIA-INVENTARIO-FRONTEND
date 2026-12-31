import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { debounceTime, distinctUntilChanged, startWith } from 'rxjs';
import { COBRAR_UI, CUENTAS_UI } from '@core/constants';
import { EstadoCobrar, FiltroCobrar, TramoAntiguedad } from '@core/models';
import { CuentaPorCobrarService, SessionService } from '@core/services';
import { resourceError } from '@core/utils/money-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';

type Scope = (typeof COBRAR_UI.SCOPES)[number]['value'];

@Component({
  selector: 'app-cobrar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, SelectModule, SelectButtonModule, TableModule, TagModule,
    LoadErrorComponent, TerceroPickerComponent, RequiereDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'finanzas.cobro.registrar'" [label]="ui.COLLECT" icon="pi pi-plus" routerLink="/finanzas/cobros/nuevo" />
    </div>
    <div class="surface-panel">
      <div class="page-toolbar">
        <p-selectbutton [options]="$any(ui.VIEWS)" [formControl]="view" optionLabel="label" optionValue="value" [allowEmpty]="false"
          [attr.aria-label]="ui.VIEW" />
        @if (showing() === 'documentos') {
          <p-select [options]="$any(ui.SCOPES)" [formControl]="scope" optionLabel="label" optionValue="value" [ariaLabel]="ui.SCOPE"
            appendTo="body" />
          <input pInputText type="search" [formControl]="search" [placeholder]="ui.SEARCH" [attr.aria-label]="ui.SEARCH" maxlength="80" />
          @if (canPickClient()) {
            <app-tercero-picker [formControl]="client" partyRole="CLIENTE" [placeholder]="ui.CLIENT_FILTER" />
          }
        }
      </div>

      @if (error()) {
        <app-load-error [message]="error()" (retry)="reload()" />
      } @else if (showing() === 'documentos') {
        <p-table [value]="rows()" [loading]="list.isLoading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.REFERENCE }}</th><th>{{ ui.CLIENT }}</th><th>{{ ui.DOCUMENT }}</th><th>{{ ui.DUE }}</th>
              <th class="num">{{ ui.TOTAL }}</th><th class="num">{{ ui.BALANCE }}</th><th>{{ ui.STATE }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/finanzas/cuentas-por-cobrar', row.id]">{{ row.referencia }}</a></td>
              <td><a [routerLink]="['/finanzas/clientes', row.clienteId]">{{ row.clienteCodigo }} · {{ row.clienteNombre }}</a></td>
              <td class="wrap">{{ row.numeroDocumento }}</td>
              <td>
                {{ row.vencimiento | isoDay }}
                @if (row.diasVencido > 0 && row.saldo > 0) { <span class="late">{{ days(row.diasVencido) }}</span> }
              </td>
              <td class="num">{{ row.total | usd }}</td>
              <td class="num">{{ row.saldo | usd }}</td>
              <td><p-tag [value]="ui.STATES[state(row.estado)]" [severity]="ui.SEVERITY[state(row.estado)]" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="7" class="empty">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      } @else {
        @if (portfolio(); as p) {
          <dl class="facts">
            <div><dt>{{ ui.TOTAL_BALANCE }}</dt><dd>{{ p.total.saldo | usd }}</dd></div>
            <div><dt>{{ ui.OVERDUE }}</dt><dd>{{ p.total.vencido | usd }}</dd></div>
            @for (bucket of buckets; track bucket) { <div><dt>{{ aging[bucket] }}</dt><dd>{{ p.total.tramos[bucket] | usd }}</dd></div> }
          </dl>
        }
        <p-table [value]="clients()" [loading]="cartera.isLoading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.CLIENT }}</th><th class="num">{{ ui.DOCUMENTS }}</th><th>{{ ui.NEXT_DUE }}</th><th class="num">{{ ui.LIMIT }}</th>
              <th class="num">{{ ui.BALANCE }}</th><th class="num">{{ ui.OVERDUE }}</th>
              @for (bucket of buckets; track bucket) { <th class="num">{{ aging[bucket] }}</th> }
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/finanzas/clientes', row.clienteId]">{{ row.codigo }} · {{ row.nombre }}</a></td>
              <td class="num">{{ row.saldo.documentos }}</td>
              <td>{{ row.proximoVencimiento | isoDay }}</td>
              <td class="num">{{ row.limite | usd }}</td>
              <td class="num">{{ row.saldo.saldo | usd }}</td>
              <td class="num">{{ row.saldo.vencido | usd }}</td>
              @for (bucket of buckets; track bucket) { <td class="num">{{ row.saldo.tramos[bucket] | usd }}</td> }
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="11" class="empty">{{ ui.EMPTY_CLIENTS }}</td></tr></ng-template>
        </p-table>
      }
    </div>
  `,
})
export class CobrarPageComponent {
  private readonly api = inject(CuentaPorCobrarService);
  private readonly session = inject(SessionService);

  readonly ui = COBRAR_UI;
  readonly aging = CUENTAS_UI.AGING;
  readonly days = CUENTAS_UI.DAYS_LATE;
  readonly buckets = Object.keys(CUENTAS_UI.AGING) as TramoAntiguedad[];
  readonly size = 20;
  readonly view = new FormControl<'documentos' | 'clientes'>('documentos', { nonNullable: true });
  readonly scope = new FormControl<Scope>('saldo', { nonNullable: true });
  readonly search = new FormControl('', { nonNullable: true });
  readonly client = new FormControl<number | null>(null);
  readonly first = signal(0);
  readonly showing = toSignal(this.view.valueChanges, { initialValue: this.view.value });
  readonly canPickClient = computed(() => this.session.can('catalogo.tercero.consultar'));
  private readonly scopeValue = toSignal(this.scope.valueChanges, { initialValue: this.scope.value });
  private readonly text = toSignal(this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), startWith('')));
  private readonly clientId = toSignal(this.client.valueChanges, { initialValue: null });

  readonly filter = computed<FiltroCobrar>(() => {
    const scope = this.scopeValue();
    return {
      conSaldo: scope === 'saldo' || undefined,
      vencidos: scope === 'vencidas' || undefined,
      estado: scope === 'ANULADO' ? 'ANULADO' : undefined,
      clienteId: this.clientId() ?? undefined,
      texto: this.text()?.trim() || undefined,
    };
  });

  readonly list = rxResource({
    params: () => this.showing() === 'documentos' ? { filter: this.filter(), page: this.first() / this.size } : undefined,
    stream: ({ params }) => this.api.listar(params.filter, params.page, this.size),
  });
  readonly cartera = rxResource({
    params: () => this.showing() === 'clientes' ? true : undefined,
    stream: () => this.api.cartera(),
  });
  readonly rows = computed(() => this.list.hasValue() ? this.list.value().contenido : []);
  readonly total = computed(() => this.list.hasValue() ? this.list.value().total : 0);
  readonly portfolio = computed(() => this.cartera.hasValue() ? this.cartera.value() : null);
  readonly clients = computed(() => this.portfolio()?.clientes ?? []);
  readonly error = computed(() => resourceError(this.showing() === 'documentos' ? this.list : this.cartera, this.ui.LOAD_ERROR));

  constructor() {
    for (const control of [this.scope, this.search, this.client] as FormControl<unknown>[]) {
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.first.set(0));
    }
  }

  state(value: unknown): EstadoCobrar { return value as EstadoCobrar; }

  page(event: TableLazyLoadEvent): void { this.first.set(event.first ?? 0); }

  reload(): void {
    this.list.reload();
    this.cartera.reload();
  }
}
