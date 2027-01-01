import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { CONTA_UI, CONSULTAS_UI } from '@core/constants';
import { Balanza, ContaPagina, CuentaContable, Libro, Mayor, Partida } from '@core/models';
import { ContabilidadService } from '@core/services';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { resource } from '@shared/utils/resource';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { toIsoDate } from '../../compras/ordenes/orden-utils';
import { accountLabel } from '../plan/plan-tree';
import { CONTA_STYLES } from '../conta-styles';
import { businessNow } from '@core/utils/business-date';

type Vista = 'balanza' | 'mayor' | 'diario';

@Component({
  selector: 'app-consultas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, SelectModule,
    SelectButtonModule, TableModule, LoadErrorComponent],
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    <section class="surface-panel">
      <form class="page-toolbar" [formGroup]="filters" (ngSubmit)="search()">
        <p-selectbutton [options]="ui.VIEWS" formControlName="vista" optionLabel="label" optionValue="value" [allowEmpty]="false"
          [attr.aria-label]="ui.VIEW" />
        <p-select formControlName="libroId" [options]="bookOptions()" optionLabel="label" optionValue="value" [ariaLabel]="common.BOOK" />
        @if (view() === 'mayor') {
          <p-select formControlName="cuentaId" [options]="accountOptions()" optionLabel="label" optionValue="value" [filter]="true"
            [placeholder]="ui.ACCOUNT" [ariaLabel]="ui.ACCOUNT" />
        }
        <label>{{ common.FROM }} <input pInputText type="date" formControlName="desde" /></label>
        <label>{{ common.TO }} <input pInputText type="date" formControlName="hasta" /></label>
        <p-button type="submit" [label]="common.APPLY" icon="pi pi-search" />
      </form>
      @if (hint()) { <p-message severity="info" [text]="hint()!" /> }

      @if (view() === 'balanza') {
        @if (balance.error()) { <app-load-error [message]="balance.error()!" (retry)="search()" /> }
        @else {
          <p-table [value]="balance.data()?.cuentas ?? []" [loading]="balance.loading()" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr><th>{{ ui.ACCOUNT }}</th><th class="num">{{ ui.OPENING }}</th><th class="num">{{ ui.DEBIT }}</th>
                <th class="num">{{ ui.CREDIT }}</th><th class="num">{{ ui.CLOSING }}</th></tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td>
                  @if (row.imputable) {
                    <p-button [link]="true" [label]="row.codigo + ' · ' + row.nombre" [ariaLabel]="ui.OPEN_LEDGER(row.nombre)"
                      [style]="{ padding: '0', textAlign: 'left' }" (onClick)="openLedger(row.cuentaId)" />
                  } @else { <strong>{{ row.codigo }} · {{ row.nombre }}</strong> }
                </td>
                <td class="num">{{ row.saldoInicial | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td class="num">{{ row.debe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td class="num">{{ row.haber | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td class="num">{{ row.saldoFinal | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              </tr>
            </ng-template>
            <ng-template #footer>
              @if (balance.data(); as b) {
                <tr><td>{{ ui.TOTALS }}</td><td></td><td class="num">{{ b.totalDebe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                  <td class="num">{{ b.totalHaber | currency: 'USD' : 'symbol' : '1.2-2' }}</td><td></td></tr>
              }
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="5" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
          </p-table>
        }
      } @else if (view() === 'mayor') {
        @if (ledger.error()) { <app-load-error [message]="ledger.error()!" (retry)="search()" /> }
        @else {
          @if (ledger.data(); as m) {
            <dl class="facts">
              <div><dt>{{ ui.OPENING }}</dt><dd>{{ m.saldoInicial | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
              <div><dt>{{ ui.CLOSING }}</dt><dd>{{ m.saldoFinal | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            </dl>
          }
          <p-table [value]="ledger.data()?.movimientos?.contenido ?? []" [loading]="ledger.loading()" [lazy]="true" (onLazyLoad)="page($event)"
            [paginator]="(ledger.data()?.movimientos?.total ?? 0) > size" [rows]="size" [first]="first()"
            [totalRecords]="ledger.data()?.movimientos?.total ?? 0" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr><th>{{ common.DATE }}</th><th>{{ ui.ENTRY }}</th><th>{{ ui.CONCEPT }}</th><th class="num">{{ ui.DEBIT }}</th>
                <th class="num">{{ ui.CREDIT }}</th><th class="num">{{ ui.BALANCE }}</th></tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td>{{ row.fechaContable | isoDate }}</td>
                <td><a [routerLink]="['/contabilidad/partidas', row.partidaId]">{{ row.numero }}</a></td>
                <td>{{ row.concepto }} @if (row.referencia) { <span class="muted block">{{ row.referencia }}</span> }</td>
                <td class="num">{{ row.debe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td class="num">{{ row.haber | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td class="num">{{ row.saldo | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              </tr>
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
          </p-table>
        }
      } @else {
        @if (journal.error()) { <app-load-error [message]="journal.error()!" (retry)="search()" /> }
        @else {
          <p-table [value]="journal.data()?.contenido ?? []" [loading]="journal.loading()" [lazy]="true" (onLazyLoad)="page($event)"
            [paginator]="(journal.data()?.total ?? 0) > size" [rows]="size" [first]="first()" [totalRecords]="journal.data()?.total ?? 0"
            styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr><th>{{ ui.ACCOUNT }}</th><th class="num">{{ ui.DEBIT }}</th><th class="num">{{ ui.CREDIT }}</th></tr>
            </ng-template>
            <ng-template #body let-entry>
              <tr>
                <th colspan="3" scope="rowgroup">
                  <a [routerLink]="['/contabilidad/partidas', entry.cabecera.id]">{{ entry.cabecera.numero }}</a>
                  · {{ entry.cabecera.fechaContable | isoDate }} · {{ entry.cabecera.concepto }}
                </th>
              </tr>
              @for (line of entry.lineas; track line.linea) {
                <tr>
                  <td>{{ line.cuentaCodigo }} · {{ line.cuentaNombre }}</td>
                  <td class="num">@if (line.sentido === 'DEBE') { {{ line.importe | currency: 'USD' : 'symbol' : '1.2-2' }} }</td>
                  <td class="num">@if (line.sentido === 'HABER') { {{ line.importe | currency: 'USD' : 'symbol' : '1.2-2' }} }</td>
                </tr>
              }
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="3" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
          </p-table>
        }
      }
    </section>
  `,
  styles: CONTA_STYLES,
})
export class ConsultasPageComponent {
  private readonly api = inject(ContabilidadService);

  readonly ui = CONSULTAS_UI;
  readonly common = CONTA_UI;
  readonly size = 20;
  readonly first = signal(0);
  readonly hint = signal<string | null>(null);
  readonly balance = resource<Balanza>();
  readonly ledger = resource<Mayor>();
  readonly journal = resource<ContaPagina<Partida>>();
  private readonly books = resource<Libro[]>();
  private readonly accounts = resource<CuentaContable[]>();

  private readonly today = toIsoDate(businessNow());
  readonly filters = new FormGroup({
    vista: new FormControl<Vista>((inject(ActivatedRoute).snapshot.queryParamMap.get('vista') as Vista) || 'balanza', { nonNullable: true }),
    libroId: new FormControl<number | null>(null),
    cuentaId: new FormControl<number | null>(null),
    desde: new FormControl(`${this.today.slice(0, 4)}-01-01`, { nonNullable: true }),
    hasta: new FormControl(this.today, { nonNullable: true }),
  });
  readonly view = toSignal(this.filters.controls.vista.valueChanges, { initialValue: this.filters.controls.vista.value });
  readonly bookOptions = computed(() => (this.books.data() ?? []).map(b => ({ value: b.id, label: `${b.codigo} · ${b.nombre}` })));
  readonly accountOptions = computed(() => (this.accounts.data() ?? []).filter(c => c.imputable)
    .map(c => ({ value: c.id, label: accountLabel(c) })));

  constructor() {
    this.filters.controls.vista.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.search());
    this.accounts.load(this.api.cuentas());
    this.books.load(this.api.libros(), books => {
      this.filters.controls.libroId.setValue((books.find(b => b.principal) ?? books[0])?.id ?? null);
      if (books.length) this.search();
      else this.hint.set(CONTA_UI.NO_BOOKS);
    });
  }

  openLedger(cuentaId: number): void {
    this.filters.controls.cuentaId.setValue(cuentaId);
    this.filters.controls.vista.setValue('mayor');
  }

  page(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    if (first === this.first()) return;
    this.first.set(first);
    this.load();
  }

  search(): void {
    this.first.set(0);
    this.load();
  }

  private load(): void {
    const { vista, libroId, cuentaId, desde, hasta } = this.filters.getRawValue();
    this.hint.set(null);
    if (libroId === null || !hasta || (vista === 'diario' && !desde)) return this.hint.set(this.ui.RANGE_REQUIRED);
    const page = this.first() / this.size;
    if (vista === 'balanza') this.balance.load(this.api.balanza(libroId, hasta, desde));
    else if (vista === 'diario') this.journal.load(this.api.diario(libroId, desde, hasta, page, this.size));
    else if (cuentaId === null) this.hint.set(this.ui.PICK_ACCOUNT);
    else this.ledger.load(this.api.mayor(libroId, cuentaId, hasta, desde, page, this.size));
  }
}
