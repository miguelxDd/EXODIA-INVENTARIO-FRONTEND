import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { CONTA_UI, ESTADOS_UI } from '@core/constants';
import { EstadoFinanciero, Libro } from '@core/models';
import { ContabilidadService } from '@core/services';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { resource } from '@shared/utils/resource';
import { toIsoDate } from '../../compras/ordenes/orden-utils';
import { CONTA_STYLES } from '../conta-styles';
import { businessNow } from '@core/utils/business-date';

@Component({
  selector: 'app-estados-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule,
    SelectButtonModule, LoadErrorComponent],
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    <section class="surface-panel">
      <form class="page-toolbar" [formGroup]="filters" (ngSubmit)="load()">
        <p-selectbutton [options]="ui.VIEWS" formControlName="vista" optionLabel="label" optionValue="value" [allowEmpty]="false"
          [attr.aria-label]="ui.VIEW" />
        <p-select formControlName="libroId" [options]="bookOptions()" optionLabel="label" optionValue="value" [ariaLabel]="common.BOOK" />
        @if (view() === 'balance') {
          <label>{{ ui.CUT }} <input pInputText type="date" formControlName="hasta" /></label>
          <label>{{ ui.COMPARE }} <input pInputText type="date" formControlName="comparativo" /></label>
        } @else {
          <label>{{ common.FROM }} <input pInputText type="date" formControlName="desde" /></label>
          <label>{{ common.TO }} <input pInputText type="date" formControlName="hasta" /></label>
          <label>{{ ui.COMPARE_FROM }} <input pInputText type="date" formControlName="comparativoDesde" /></label>
          <label>{{ ui.COMPARE_TO }} <input pInputText type="date" formControlName="comparativo" /></label>
        }
        <p-button type="submit" [label]="common.APPLY" icon="pi pi-search" />
      </form>
      @if (hint()) { <p-message severity="info" [text]="hint()!" /> }

      @if (statement.error()) {
        <app-load-error [message]="statement.error()!" (retry)="load()" />
      } @else if (statement.loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (statement.data(); as s) {
        @if (s.preliminar) { <p-message severity="warn" [text]="ui.PRELIMINARY" /> }
        @if (s.cuadra === true) { <p-message severity="success" [text]="ui.BALANCED" /> }
        @if (s.cuadra === false) { <p-message severity="error" [text]="ui.UNBALANCED" /> }
        <div class="scroll">
          <table>
            <thead>
              <tr><th scope="col">{{ ui.TITLE }}</th><th scope="col" class="num">{{ ui.AMOUNT }}</th>
                @if (compared()) { <th scope="col" class="num">{{ ui.COMPARISON }}</th><th scope="col" class="num">{{ ui.VARIATION }}</th> }</tr>
            </thead>
            @for (section of s.secciones; track section.clase) {
              <tbody>
                <tr class="section"><th scope="rowgroup">{{ common.CLASSES[section.clase] }}</th>
                  <td class="num">{{ section.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                  @if (compared()) { <td class="num">{{ section.totalComparativo | currency: 'USD' : 'symbol' : '1.2-2' }}</td><td></td> }</tr>
                @for (line of section.lineas; track line.cuentaId) {
                  <tr [class.group]="!line.imputable">
                    <td [style.padding-left.rem]="line.nivel">{{ line.codigo }} · {{ line.nombre }}</td>
                    <td class="num">{{ line.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                    @if (compared()) {
                      <td class="num">{{ line.comparativo | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                      <td class="num">{{ line.variacion | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                    }
                  </tr>
                } @empty { <tr><td class="muted">{{ ui.EMPTY }}</td></tr> }
              </tbody>
            }
            <tfoot>
              <tr><th scope="row">{{ ui.RESULT }}</th><td class="num">{{ s.resultado | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                @if (compared()) { <td class="num">{{ s.resultadoComparativo | currency: 'USD' : 'symbol' : '1.2-2' }}</td><td></td> }</tr>
            </tfoot>
          </table>
        </div>
      }
    </section>
  `,
  styles: [CONTA_STYLES, `
    .scroll { overflow-x: auto; margin-top: 1rem; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--p-content-border-color); }
    th.num, td.num { text-align: right; }
    .section th, .section td, .group td, tfoot th, tfoot td { font-weight: 700; }
    .section th, .section td { background: var(--p-content-hover-background); }
  `],
})
export class EstadosPageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly today = toIsoDate(businessNow());

  readonly ui = ESTADOS_UI;
  readonly common = CONTA_UI;
  readonly hint = signal<string | null>(null);
  readonly statement = resource<EstadoFinanciero>();
  private readonly books = resource<Libro[]>();
  readonly filters = new FormGroup({
    vista: new FormControl<'balance' | 'resultados'>('balance', { nonNullable: true }),
    libroId: new FormControl<number | null>(null),
    desde: new FormControl(`${this.today.slice(0, 4)}-01-01`, { nonNullable: true }),
    hasta: new FormControl(this.today, { nonNullable: true }),
    comparativoDesde: new FormControl('', { nonNullable: true }),
    comparativo: new FormControl('', { nonNullable: true }),
  });
  readonly view = toSignal(this.filters.controls.vista.valueChanges, { initialValue: 'balance' as const });
  readonly bookOptions = computed(() => (this.books.data() ?? []).map(b => ({ value: b.id, label: `${b.codigo} · ${b.nombre}` })));
  readonly compared = computed(() => !!(this.statement.data()?.comparativoHasta));

  constructor() {
    this.filters.controls.vista.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.statement.data.set(null);
      this.load();
    });
    this.books.load(this.api.libros(), books => {
      this.filters.controls.libroId.setValue((books.find(b => b.principal) ?? books[0])?.id ?? null);
      if (books.length) this.load();
      else this.hint.set(CONTA_UI.NO_BOOKS);
    });
  }

  load(): void {
    const f = this.filters.getRawValue();
    this.hint.set(null);
    if (f.libroId === null || !f.hasta || (f.vista === 'resultados' && !f.desde)) return this.hint.set(this.ui.RANGE_REQUIRED);
    this.statement.load(f.vista === 'balance'
      ? this.api.balanceGeneral(f.libroId, f.hasta, f.comparativo)
      : this.api.resultados(f.libroId, f.desde, f.hasta, f.comparativoDesde, f.comparativo));
  }
}
