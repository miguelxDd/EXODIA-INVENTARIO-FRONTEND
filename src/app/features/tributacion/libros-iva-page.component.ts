import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { LIBROS_IVA_UI, LIQUIDACIONES_UI, TRIBUTACION_UI } from '@core/constants';
import { DocumentoFiscal, LibroFiscal, LibroIva, Liquidacion } from '@core/models';
import { SessionService, TributacionService } from '@core/services';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { command, resource } from '@shared/utils/resource';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';
import { toIsoDate } from '../compras/ordenes/orden-utils';
import { businessNow } from '@core/utils/business-date';

@Component({
  selector: 'app-libros-iva-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, SelectModule,
    SelectButtonModule, TableModule, TagModule, ToastModule, LoadErrorComponent, RequiereDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'tributacion.liquidacion.calcular'" [label]="ui.SYNC" icon="pi pi-sync" severity="secondary"
        [outlined]="true" [loading]="syncing.busy()" (onClick)="sync()" />
    </div>
    <section class="surface-panel">
      <form class="page-toolbar" [formGroup]="filters" (ngSubmit)="load()">
        <p-selectbutton [options]="ui.BOOKS" formControlName="libro" optionLabel="label" optionValue="value" [allowEmpty]="false"
          [attr.aria-label]="ui.BOOK" />
        <label>{{ common.PERIOD }} <input pInputText type="month" formControlName="periodo" /></label>
        @if (versions().length > 1) {
          <p-select formControlName="version" [options]="versions()" optionLabel="label" optionValue="value" [ariaLabel]="ui.VERSION" />
        }
        <p-button type="submit" [label]="ui.QUERY" icon="pi pi-search" />
      </form>
      @if (syncing.error()) { <p-message severity="error" role="alert" [text]="syncing.error()!" /> }
    </section>

    @if (book.error()) {
      <app-load-error [message]="book.error()!" (retry)="load()" />
    } @else {
      <section class="surface-panel">
        @if (book.data()?.congelado) { <p-tag [value]="ui.FROZEN(book.data()!.version)" severity="info" icon="pi pi-lock" /> }
        <p-table [value]="book.data()?.filas ?? []" [loading]="book.loading()" styleClass="p-datatable-sm" [scrollable]="true"
          [paginator]="(book.data()?.filas?.length ?? 0) > 50" [rows]="50">
          <ng-template #header>
            <tr><th>{{ ui.DATE }}</th><th>{{ ui.DOCUMENT }}</th><th>{{ ui.THIRD_PARTY }}</th><th class="num">{{ ui.TAXED }}</th>
              <th class="num">{{ ui.EXEMPT }}</th><th class="num">{{ ui.NOT_SUBJECT }}</th><th class="num">{{ ui.EXPORT }}</th>
              <th class="num">{{ ui.VAT }}</th><th class="num">{{ ui.PERCEPTION }}</th><th class="num">{{ ui.WITHHELD }}</th>
              <th class="num">{{ ui.TOTAL }}</th><th>{{ common.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.fecha | isoDate }}</td>
              <td class="wide">{{ documentName(row) }} <span class="muted">{{ row.tipo }}</span></td>
              <td>{{ row.terceroNombre }} @if (row.terceroNrc) { <span class="muted">{{ ui.NRC }} {{ row.terceroNrc }}</span> }</td>
              @for (key of amounts; track key) { <td class="num">{{ row[key] | currency: 'USD' : 'symbol' : '1.2-2' }}</td> }
              <td>
                <p-tag [value]="stateName(row)" [severity]="severity(row)" />
                @if (!row.deducible && filters.controls.libro.value === 'compras') { <p-tag [value]="ui.NOT_DEDUCTIBLE" severity="warn" /> }
                @if (row.observacion) { <span class="muted">{{ row.observacion }}</span> }
              </td>
            </tr>
          </ng-template>
          <ng-template #footer>
            @if (book.data()?.filas?.length) {
              <tr><td colspan="3">{{ ui.TOTALS }}</td>
                @for (key of amounts; track key) { <td class="num">{{ book.data()!.totales[key] | currency: 'USD' : 'symbol' : '1.2-2' }}</td> }
                <td></td></tr>
            }
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="12" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      </section>

      @if (book.data()?.resumenDiario?.length) {
        <section class="surface-panel" aria-labelledby="diario">
          <h2 id="diario">{{ ui.DAILY }}</h2>
          <p-table [value]="book.data()!.resumenDiario" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr><th>{{ ui.DATE }}</th><th>{{ ui.RANGE }}</th><th class="num">{{ ui.DOCUMENTS }}</th><th class="num">{{ ui.TAXED }}</th>
                <th class="num">{{ ui.VAT }}</th><th class="num">{{ ui.TOTAL }}</th></tr>
            </ng-template>
            <ng-template #body let-day>
              <tr><td>{{ day.fecha | isoDate }}</td><td class="wide">{{ day.desdeNumero }} – {{ day.hastaNumero }}</td>
                <td class="num">{{ day.documentos }}</td>
                <td class="num">{{ day.totales.gravada | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td class="num">{{ day.totales.iva | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td class="num">{{ day.totales.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td></tr>
            </ng-template>
          </p-table>
        </section>
      }
    }
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); font-size: 0.85rem; display: block; }
    .wide { min-width: 13rem; overflow-wrap: anywhere; }
    h2 { font-size: 1.1rem; }
  `,
})
export class LibrosIvaPageComponent {
  private readonly api = inject(TributacionService);
  private readonly session = inject(SessionService);
  private readonly toast = inject(MessageService);

  readonly ui = LIBROS_IVA_UI;
  readonly common = TRIBUTACION_UI;
  readonly amounts = ['gravada', 'exenta', 'noSujeta', 'exportacion', 'iva', 'percepcion', 'retencion', 'total'] as const;
  readonly book = resource<LibroFiscal>();
  private readonly settlements = resource<Liquidacion[]>();
  readonly syncing = command();

  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly filters = new FormGroup({
    libro: new FormControl<LibroIva>('ventas-contribuyentes', { nonNullable: true }),
    periodo: new FormControl(this.params.get('periodo') ?? toIsoDate(businessNow()).slice(0, 7), {
      nonNullable: true, validators: [Validators.required],
    }),
    version: new FormControl<number | null>(null),
  });

  private readonly period = computed(() => this.book.data()?.periodo);
  readonly versions = computed(() => [
    { value: null as number | null, label: LIBROS_IVA_UI.CURRENT },
    ...(this.settlements.data() ?? []).filter(s => s.periodo === this.period() && s.estado !== 'BORRADOR')
      .map(s => ({ value: s.id as number | null, label: LIBROS_IVA_UI.VERSION_OPTION(s.numeroVersion, LIQUIDACIONES_UI.STATES[s.estado]) })),
  ]);

  constructor() {
    this.filters.controls.libro.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    this.filters.controls.periodo.valueChanges.pipe(takeUntilDestroyed())
      .subscribe(() => this.filters.controls.version.setValue(null, { emitEvent: false }));
    if (this.session.can('tributacion.liquidacion.consultar')) this.settlements.load(this.api.liquidaciones());
    this.load();
  }

  documentName(row: DocumentoFiscal): string {
    return row.numeroControl ?? row.numeroDocumento ?? row.codigoGeneracion ?? '—';
  }

  stateName(row: DocumentoFiscal): string { return LIBROS_IVA_UI.STATES[row.estado]; }
  severity(row: DocumentoFiscal) { return LIBROS_IVA_UI.SEVERITY[row.estado]; }

  load(): void {
    const { libro, periodo, version } = this.filters.getRawValue();
    if (periodo) this.book.load(this.api.libro(libro, periodo, version ?? undefined));
  }

  sync(): void {
    const periodo = this.filters.controls.periodo.value;
    if (!periodo) return;
    this.syncing.run(this.api.sincronizar(periodo), count => {
      this.toast.add({ severity: 'success', summary: this.ui.SYNCED(count) });
      this.load();
    });
  }
}
