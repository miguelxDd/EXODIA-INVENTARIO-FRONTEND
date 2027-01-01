import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { Observable } from 'rxjs';
import { VENTAS_COMISION_UI } from '@core/constants';
import { LiquidacionComision, ReglaComision } from '@core/models';
import { SessionService, VentaGestionService } from '@core/services';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { UiError, errorText, toIsoDate } from '../ventas/venta-utils';
import { ReglaComisionDialogComponent } from './regla-comision-dialog.component';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

type Tab = 'rules' | 'settlements' | 'mine';

@Component({
  selector: 'app-comisiones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [ApprovalNoteComponent, CurrencyPipe, DecimalPipe, FormsModule, ButtonModule, ConfirmDialogModule, DatePickerModule, FechaInicialDirective, DialogModule, MessageModule,
    TableModule, TabsModule, TagModule, LoadErrorComponent, RequiereDirective, RequiereDeshabilitarDirective, ReglaComisionDialogComponent],
  template: `
    <div class="page-header"><h1>{{ ui.TITLE }}</h1></div>
    @if (loadError()) { <app-load-error [message]="loadError()!" (retry)="load()" /> }
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }

    <div class="surface-panel">
    <p-tabs [value]="tab()" (valueChange)="select($event)">
      <p-tablist>
        @for (item of tabs(); track item.value) { <p-tab [value]="item.value">{{ item.label }}</p-tab> }
      </p-tablist>
      <p-tabpanels>
        <p-tabpanel value="rules">
          <div class="page-toolbar">
            <p-button *appRequiere="'ventas.comision.gestionar'" [label]="ui.NEW_RULE" icon="pi pi-plus" (onClick)="edit(null)" />
          </div>
          <p-table [value]="ruleRows()" [loading]="loading()" [scrollable]="true">
            <ng-template #header>
              <tr><th>{{ ui.NAME }}</th><th>{{ ui.BASE }}</th><th>{{ ui.GROUP }}</th><th>{{ ui.SELLER }}</th><th>{{ ui.TIERS }}</th>
                <th>{{ ui.STATE }}</th><th></th></tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td>{{ row.nombre }}@if (row.categoriaNombre) { <small class="block muted">{{ row.categoriaNombre }}</small> }</td>
                <td>{{ row.baseLabel }}</td>
                <td>{{ row.grupo }} · {{ row.prioridad }}</td>
                <td>{{ row.vendedorNombre ?? ui.ALL_SELLERS }}</td>
                <td>{{ row.tierText }}</td>
                <td><p-tag [value]="row.activa ? ui.ACTIVE : ui.INACTIVE" [severity]="row.activa ? 'success' : 'secondary'" /></td>
                <td>
                  <p-button *appRequiere="'ventas.comision.gestionar'" icon="pi pi-pencil" [text]="true" [ariaLabel]="ui.EDIT_ARIA(row.nombre)"
                    (onClick)="edit(row)" />
                </td>
              </tr>
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="7">{{ ui.NO_RULES }}</td></tr></ng-template>
          </p-table>
        </p-tabpanel>

        <p-tabpanel value="settlements">
          <div class="page-toolbar">
            <label for="com-periodo">{{ ui.PERIOD }}</label>
            <p-datepicker appFechaInicial inputId="com-periodo" view="month" dateFormat="mm/yy" [ngModel]="period()" (ngModelChange)="period.set($event)" />
            <p-button *appRequiere="'ventas.comision.gestionar'" [label]="ui.CALCULATE" icon="pi pi-calculator" [loading]="busy()"
              [disabled]="!period()" (onClick)="calculate()" />
          </div>
          <p-table [value]="settlementRows()" [loading]="loading()" [scrollable]="true">
            <ng-template #header>
              <tr><th>{{ ui.PERIOD }}</th><th>{{ ui.STATE }}</th><th class="num">{{ ui.TOTAL }}</th><th></th></tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td>{{ row.periodo }}@if (row.ventasSinCosto) { <small class="block muted">{{ ui.WITHOUT_COST(row.ventasSinCosto) }}</small> }</td>
                <td><p-tag [value]="row.label" [severity]="row.severity" /><app-approval-note [note]="row.notaAprobacion" /></td>
                <td class="num">{{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td class="actions">
                  <p-button [label]="ui.VIEW" size="small" [text]="true" [ariaLabel]="ui.VIEW_ARIA(row.periodo)" (onClick)="open(row)" />
                  @if (row.estado === 'CALCULADA') {
                    <p-button appRequiereDeshabilitar="ventas.comision.aprobar" [label]="ui.APPROVE" size="small" (onClick)="ask(row, 'aprobar')" />
                  }
                  @if (row.estado === 'APROBADA') {
                    <p-button appRequiereDeshabilitar="ventas.comision.aprobar" [label]="ui.PAY" size="small" (onClick)="ask(row, 'pagar')" />
                  }
                </td>
              </tr>
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="4">{{ ui.NO_SETTLEMENTS }}</td></tr></ng-template>
          </p-table>
        </p-tabpanel>

        <p-tabpanel value="mine">
          <p-table [value]="mineRows()" [loading]="loading()" [scrollable]="true">
            <ng-template #header>
              <tr><th>{{ ui.PERIOD }}</th><th>{{ ui.STATE }}</th><th class="num">{{ ui.COMMISSION }}</th><th></th></tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td>{{ row.periodo }}</td>
                <td><p-tag [value]="row.label" [severity]="row.severity" /><app-approval-note [note]="row.notaAprobacion" /></td>
                <td class="num">{{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td><p-button [label]="ui.VIEW" size="small" [text]="true" [ariaLabel]="ui.VIEW_ARIA(row.periodo)" (onClick)="detail.set(row)" /></td>
              </tr>
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="4">{{ ui.NO_MINE }}</td></tr></ng-template>
          </p-table>
        </p-tabpanel>
      </p-tabpanels>
    </p-tabs>
    </div>

    @if (detail(); as d) {
      <p-dialog [header]="ui.DETAIL_TITLE(d.periodo)" [visible]="true" (visibleChange)="detail.set(null)" [modal]="true" styleClass="dialog-lg">
        <h3>{{ ui.BY_SELLER }}</h3>
        <ul>
          @for (seller of d.vendedores; track seller.vendedorId) {
            <li>{{ seller.vendedorNombre ?? ui.NO_NAME }}: {{ seller.comision | currency: 'USD' : 'symbol' : '1.2-2' }}</li>
          }
        </ul>
        <h3>{{ ui.BY_SALE }}</h3>
        <p-table [value]="d.lineas" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.SALE }}</th><th>{{ ui.RULE }}</th><th class="num">{{ ui.BASE_AMOUNT }}</th><th class="num">{{ ui.TIER_PERCENT }}</th>
              <th class="num">{{ ui.COMMISSION }}</th></tr>
          </ng-template>
          <ng-template #body let-line>
            <tr>
              <td>{{ line.ventaNumero }}</td>
              <td>{{ line.reglaNombre }}</td>
              <td class="num">{{ line.importeBase | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num">{{ line.porcentaje | number: '1.0-4' }} %</td>
              <td class="num">{{ line.comision | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
            </tr>
          </ng-template>
        </p-table>
      </p-dialog>
    }
    @if (editing(); as e) {
      <app-regla-comision-dialog [rule]="e.rule" (closed)="editing.set(null)" (saved)="ruleSaved()" />
    }
    <p-confirmDialog />
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .block { display: block; }
    .muted { color: var(--p-text-muted-color); }
    h3 { font-size: 1rem; margin: 0.5rem 0; }
  `,
})
export class ComisionesPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaGestionService);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmationService);

  readonly ui = VENTAS_COMISION_UI;
  readonly tabs = computed(() => {
    const all: { value: Tab; label: string; shown: boolean }[] = [
      { value: 'rules', label: VENTAS_COMISION_UI.TABS.RULES, shown: this.session.can('ventas.comision.consultar') },
      { value: 'settlements', label: VENTAS_COMISION_UI.TABS.SETTLEMENTS, shown: this.session.can('ventas.comision.consultar') },
      { value: 'mine', label: VENTAS_COMISION_UI.TABS.MINE, shown: this.session.can('ventas.comision.consultar_propia') },
    ];
    return all.filter(t => t.shown);
  });
  readonly tab = signal<Tab>('rules');
  private readonly rules = signal<ReglaComision[]>([]);
  private readonly settlements = signal<LiquidacionComision[]>([]);
  private readonly mine = signal<LiquidacionComision[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly busy = signal(false);
  readonly period = signal<Date | null>(businessNow());
  readonly editing = signal<{ rule: ReglaComision | null } | null>(null);
  readonly detail = signal<LiquidacionComision | null>(null);

  readonly ruleRows = computed(() => this.rules().map(rule => ({
    ...rule,
    baseLabel: VENTAS_COMISION_UI.BASES[rule.base],
    tierText: rule.tramos.map(t => `${t.porcentaje} % desde ${t.desde}`).join(', '),
  })));
  readonly settlementRows = computed(() => this.settlements().map(withState));
  readonly mineRows = computed(() => this.mine().map(withState));

  constructor() {
    this.tab.set(this.tabs()[0]?.value ?? 'mine');
    this.load();
  }

  select(value: string | number | undefined): void {
    this.tab.set(value as Tab);
    this.load();
  }

  load(): void {
    const tab = this.tab();
    this.loading.set(true);
    this.loadError.set(null);
    const request: Observable<ReglaComision[] | LiquidacionComision[]> = tab === 'rules' ? this.ventas.reglas()
      : tab === 'settlements' ? this.ventas.liquidaciones() : this.ventas.misLiquidaciones();
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.loading.set(false);
        if (tab === 'rules') this.rules.set(list as ReglaComision[]);
        else (tab === 'settlements' ? this.settlements : this.mine).set(list as LiquidacionComision[]);
      },
      error: (err: UiError) => {
        this.loading.set(false);
        this.loadError.set(errorText(err, this.ui.LOAD_ERROR));
      },
    });
  }

  edit(rule: ReglaComision | null): void { this.editing.set({ rule }); }

  ruleSaved(): void {
    this.editing.set(null);
    this.notice.set(this.ui.SAVED);
    this.load();
  }

  calculate(): void {
    const period = this.period();
    if (!period) return;
    this.run(this.ventas.calcularLiquidacion(toIsoDate(period).slice(0, 7)), this.ui.CALCULATED);
  }

  open(settlement: LiquidacionComision): void {
    this.ventas.liquidacion(settlement.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: full => this.detail.set(full),
      error: (err: UiError) => this.error.set(errorText(err, this.ui.ERROR)),
    });
  }

  ask(settlement: LiquidacionComision, step: 'aprobar' | 'pagar'): void {
    const approving = step === 'aprobar';
    this.confirm.confirm({
      header: this.ui.CONFIRM_TITLE,
      message: approving ? this.ui.APPROVE_CONFIRM(settlement.periodo) : this.ui.PAY_CONFIRM(settlement.periodo),
      acceptLabel: approving ? this.ui.APPROVE : this.ui.PAY,
      rejectLabel: this.ui.CANCEL,
      accept: () => this.run(this.ventas.avanzarLiquidacion(settlement.id, step), approving ? this.ui.APPROVED : this.ui.PAID),
    });
  }

  private run(command: Observable<unknown>, done: string): void {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.notice.set(done);
        this.load();
      },
      error: (err: UiError) => {
        this.busy.set(false);
        this.error.set(errorText(err, this.ui.ERROR));
        this.load();
      },
    });
  }
}

function withState(settlement: LiquidacionComision) {
  return {
    ...settlement,
    label: VENTAS_COMISION_UI.STATES[settlement.estado],
    severity: VENTAS_COMISION_UI.SEVERITY[settlement.estado],
  };
}
