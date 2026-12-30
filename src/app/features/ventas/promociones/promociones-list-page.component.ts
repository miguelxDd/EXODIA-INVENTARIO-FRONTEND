import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { debounceTime } from 'rxjs';
import { COTIZACIONES_VENTA_UI,
  PROMOCIONES_UI, PROMOCION_SITUACION_LABELS, PROMOCION_SITUACION_SEVERITY, PROMOCION_TIPO_LABELS, VENTAS_UI,
} from '@core/constants';
import { NumeracionVentas, Promocion, TipoPromocion } from '@core/models';
import { PromocionService, SessionService } from '@core/services';
import { UiError, serverDetail } from '../ventas/venta-utils';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-promociones-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    ReactiveFormsModule, ButtonModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, SelectButtonModule, TableModule,
    TagModule, ToastModule, DatePipe, RequiereDeshabilitarDirective,
  ],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button appRequiereDeshabilitar="ventas.promocion.gestionar" [label]="ui.NEW" icon="pi pi-plus" (onClick)="create()" />
    </div>

    <div class="filters" role="search">
      <input pInputText type="search" [formControl]="search" [placeholder]="ui.SEARCH" [attr.aria-label]="ui.SEARCH" />
      <p-select [formControl]="type" [options]="types" optionLabel="label" optionValue="value" [showClear]="true"
        [placeholder]="ui.ALL_TYPES" [ariaLabel]="ui.TYPE" />
    </div>

    @if (loadError()) {
      <div class="stack" role="alert">
        <p-message severity="error" [text]="loadError()!" />
        <div><p-button [label]="retry" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
      </div>
    }

    <p-table [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize"
      [first]="first()" [totalRecords]="total()" [loading]="loading()" [scrollable]="true" styleClass="p-datatable-sm">
      <ng-template #header>
        <tr>
          <th>{{ ui.NAME }}</th><th>{{ ui.TYPE }}</th><th>{{ ui.VALIDITY }}</th><th class="num">{{ ui.USES }}</th>
          <th>{{ ui.STATE }}</th><th><span class="sr-only">{{ ui.ACTIONS }}</span></th>
        </tr>
      </ng-template>
      <ng-template #body let-row>
        <tr>
          <td>
            <strong>{{ row.nombre }}</strong>
            @if (row.codigoCupon) { <small class="muted block">{{ ui.COUPON(row.codigoCupon) }}</small> }
          </td>
          <td>{{ typeLabels[asType(row)] }}</td>
          <td>
            {{ row.vigenteDesde | date: 'dd/MM/yy HH:mm' }} –
            {{ row.vigenteHasta ? (row.vigenteHasta | date: 'dd/MM/yy HH:mm') : ui.OPEN_END }}
          </td>
          <td class="num">{{ row.usos }}{{ row.limiteUsos ? ' / ' + row.limiteUsos : '' }}</td>
          <td><p-tag [value]="stateLabel(row)" [severity]="stateSeverity(row)" /></td>
          <td class="actions">
            <p-button appRequiereDeshabilitar="ventas.promocion.gestionar" icon="pi pi-pencil" [text]="true" [rounded]="true"
              [requiereAyuda]="ui.EDIT" [ariaLabel]="ui.EDIT + ' ' + row.nombre" (onClick)="edit(row)" />
            <p-button appRequiereDeshabilitar="ventas.promocion.gestionar" [icon]="row.activa ? 'pi pi-pause' : 'pi pi-play'"
              [text]="true" [rounded]="true" severity="secondary" [requiereAyuda]="row.activa ? ui.DEACTIVATE : ui.ACTIVATE"
              [ariaLabel]="(row.activa ? ui.DEACTIVATE : ui.ACTIVATE) + ' ' + row.nombre" (onClick)="toggle(row)" />
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td colspan="6" class="empty-msg">{{ loadError() ? '' : ui.EMPTY }}</td></tr>
      </ng-template>
    </p-table>

    @if (canConfigure()) {
      <section class="limit" aria-labelledby="pr-limit">
        <h2 id="pr-limit">{{ limitUi.TITLE }}</h2>
        @switch (configState()) {
          @case ('loading') { <p class="muted" role="status">{{ limitUi.LOADING }}</p> }
          @case ('failed') {
            <div class="stack" role="alert">
              <p-message severity="error" [text]="limitUi.LOAD_ERROR" />
              <div><p-button [label]="retry" icon="pi pi-refresh" severity="secondary" (onClick)="loadConfig()" /></div>
            </div>
          }
          @default {
            <div class="settings">
              <div class="form-field">
                <label for="pr-max">{{ limitUi.LABEL }}</label>
                <p-inputNumber inputId="pr-max" ariaDescribedBy="pr-max-hint" [formControl]="limit" [min]="0" [max]="100" [maxFractionDigits]="2" />
                <small class="muted" id="pr-max-hint">{{ limitUi.HINT }}</small>
              </div>
              <div class="form-field">
                <label for="pr-days">{{ limitUi.DAYS_LABEL }}</label>
                <p-inputNumber inputId="pr-days" ariaDescribedBy="pr-days-hint" [formControl]="days" [min]="1" [max]="90"
                  [maxFractionDigits]="0" [useGrouping]="false" />
                <small class="muted" id="pr-days-hint">{{ limitUi.DAYS_HINT }}</small>
                @if (days.invalid && days.touched) { <small class="field-error" role="alert">{{ limitUi.DAYS_REQUIRED }}</small> }
              </div>
              <div class="form-field">
                <label for="pr-quote-days">{{ quoteUi.VALIDITY_DAYS }}</label>
                <p-inputNumber inputId="pr-quote-days" ariaDescribedBy="pr-quote-days-hint" [formControl]="quoteDays" [min]="1" [max]="365"
                  [maxFractionDigits]="0" [useGrouping]="false" />
                <small class="muted" id="pr-quote-days-hint">{{ quoteUi.VALIDITY_HINT }}</small>
              </div>
              <div class="form-field">
                <span class="field-label" id="pr-numbering">{{ limitUi.NUMBERING_LABEL }}</span>
                <p-selectButton [options]="numberingOptions" [formControl]="numbering" optionLabel="label" optionValue="value"
                  [allowEmpty]="false" ariaLabelledBy="pr-numbering" />
                <small class="muted" role="status">{{ limitUi.NUMBERING_HINT[numbering.value] }} {{ limitUi.NUMBERING_NOTE }}</small>
              </div>
            </div>
            <div><p-button [label]="limitUi.SAVE" icon="pi pi-check" severity="secondary" [loading]="savingConfig()" (onClick)="saveConfig()" /></div>
          }
        }
      </section>
    }
  `,
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1rem; }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1rem; }
    .muted { color: var(--p-text-muted-color); }
    .block { display: block; }
    .num { text-align: right; white-space: nowrap; }
    .actions { white-space: nowrap; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
    .limit { margin-top: 2rem; }
    .limit h2 { margin: 0 0 0.75rem; font-size: 1.15rem; }
    .settings { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 28rem)); gap: 1rem; margin-bottom: 0.75rem; }
  `,
})
export class PromocionesListPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly promociones = inject(PromocionService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private readonly session = inject(SessionService);
  readonly canConfigure = computed(() => this.session.can('ventas.configuracion.gestionar'));

  readonly ui = PROMOCIONES_UI.LIST;
  readonly limitUi = PROMOCIONES_UI.LIMIT;
  readonly retry = VENTAS_UI.COMMON.RETRY;
  readonly typeLabels = PROMOCION_TIPO_LABELS;
  readonly types = (Object.keys(PROMOCION_TIPO_LABELS) as TipoPromocion[])
    .map(value => ({ value, label: PROMOCION_TIPO_LABELS[value] }));
  readonly pageSize = PAGE_SIZE;

  readonly rows = signal<Promocion[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly search = new FormControl('', { nonNullable: true });
  readonly type = new FormControl<TipoPromocion | null>(null);
  readonly limit = new FormControl<number | null>(null);
  readonly days = new FormControl<number | null>(null, Validators.required);
  readonly quoteDays = new FormControl<number | null>(null);
  readonly quoteUi = COTIZACIONES_VENTA_UI;
  readonly numbering = new FormControl<NumeracionVentas>('EMPRESA', { nonNullable: true });
  readonly numberingOptions = [...PROMOCIONES_UI.LIMIT.NUMBERING];
  readonly configState = signal<'loading' | 'failed' | 'ready'>('loading');
  readonly savingConfig = signal(false);

  constructor() {
    this.search.valueChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.restart());
    this.type.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.restart());
    if (this.canConfigure()) { this.loadConfig(); }
  }

  loadConfig(): void {
    this.configState.set('loading');
    this.promociones.configuracion().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: config => {
        this.limit.setValue(config.descuentoMaximo);
        this.days.setValue(config.diasReserva);
        this.quoteDays.setValue(config.diasVigenciaCotizacion ?? null);
        this.numbering.setValue(config.numeracion ?? 'EMPRESA');
        this.configState.set('ready');
      },
      error: () => this.configState.set('failed'),
    });
  }

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.promociones.listar({
      tipo: this.type.value, q: this.search.value, pagina: this.first() / PAGE_SIZE, tamano: PAGE_SIZE,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.rows.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  create(): void { void this.router.navigate(['/ventas/promociones/nueva']); }
  edit(row: Promocion): void { void this.router.navigate(['/ventas/promociones', row.id]); }
  asType(row: Promocion): TipoPromocion { return row.tipo; }
  stateLabel(row: Promocion): string { return PROMOCION_SITUACION_LABELS[row.situacion]; }
  stateSeverity(row: Promocion) { return PROMOCION_SITUACION_SEVERITY[row.situacion]; }

  toggle(row: Promocion): void {
    this.promociones.cambiarEstado(row.id, row.version, !row.activa).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.load(),
      error: (err: UiError) => {
        this.toast.add({ severity: 'error', summary: serverDetail(err) || this.ui.STATE_ERROR });
        this.load();
      },
    });
  }

  saveConfig(): void {
    this.days.markAsTouched();
    const days = this.days.value;
    if (days === null) return;
    this.savingConfig.set(true);
    this.promociones.guardarConfiguracion(this.limit.value, days, this.numbering.value, this.quoteDays.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.savingConfig.set(false); this.toast.add({ severity: 'success', summary: this.limitUi.SAVED }); },
      error: (err: UiError) => {
        this.savingConfig.set(false);
        this.toast.add({ severity: 'error', summary: serverDetail(err) || this.limitUi.ERROR });
      },
    });
  }

  private restart(): void {
    this.first.set(0);
    this.load();
  }
}
