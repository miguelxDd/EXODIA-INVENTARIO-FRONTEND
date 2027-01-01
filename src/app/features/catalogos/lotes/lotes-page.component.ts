import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { Subject, catchError, map, of, switchMap, tap } from 'rxjs';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { RouterLink } from '@angular/router';
import { ExistenciasLoteService, LoteService, SessionService } from '@core/services';
import { AUTHOR_UI, ALMACENES_UI, EXISTENCIAS_LOTE_UI, INVENTARIO_UI, UI_MESSAGES } from '@core/constants';
import { availableByLot } from '../../inventario/lotes/lot-view';
import { LoteResponse } from '@core/models';
import { InventorySettingsService } from '@core/services/inventory-settings.service';
import { notBlank } from '@shared/forms/form-validators';
import { lotChange } from './lot-change';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { businessNow } from '@core/utils/business-date';

type TagSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary';

type LoteRow = LoteResponse & {
  estadoSeverity: TagSeverity;
  estadoLabel: string;
  fechaVencimientoLabel: string;
  proximoAVencer: boolean;
};

type EditForm = FormGroup<{
  estado: FormControl<string>;
  notas: FormControl<string>;
  numeroLote: FormControl<string>;
  fechaVencimiento: FormControl<string>;
  motivo: FormControl<string>;
}>;

const PAGE_SIZE = 20;

const SEVERITY_MAP: Record<string, TagSeverity> = {
  ACTIVO: 'success',
  CUARENTENA: 'warn',
  BLOQUEADO: 'danger',
  VENCIDO: 'secondary',
  CONSUMIDO: 'secondary',
};


@Component({
  selector: 'app-lotes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [RequiereDeshabilitarDirective, LoadErrorComponent, UsuarioNombreComponent, FormFieldComponent, ProductoLabelComponent, ProductoPickerComponent,
    ReactiveFormsModule,
    TableModule, TagModule, ButtonModule, SelectModule, DialogModule,
    ConfirmDialogModule, InputTextModule, TextareaModule,
    MessageModule, ToastModule, TooltipModule, RouterLink,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <div class="header-actions">
        <p-button
          [label]="soloVencer() ? ui.SHOW_ALL : ui.EXPIRING(alertDays())"
          [icon]="soloVencer() ? 'pi pi-list' : 'pi pi-clock'"
          [severity]="soloVencer() ? 'secondary' : 'warn'"
          [outlined]="true"
          (onClick)="toggleFiltroVencer()"
          [pTooltip]="ui.EXPIRING_TOOLTIP(alertDays())"
          tooltipPosition="left"
        />
        <p-button
          icon="pi pi-refresh"
          [text]="true"
          [rounded]="true"
          severity="secondary"
          [pTooltip]="common.RELOAD"
          [ariaLabel]="common.RELOAD"
          tooltipPosition="left"
          (onClick)="cargar(); loadBalances()"
        />
      </div>
    </div>

    @if (balancesFailed()) {
      <div class="balance-note" role="alert">
        <p-message severity="warn" [text]="stockUi.ERROR" />
        <p-button type="button" [label]="retryLabel" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="loadBalances()" />
      </div>
    }

    @if (!soloVencer()) {
      <form class="page-toolbar" role="search" [formGroup]="filterForm" (ngSubmit)="search()" [attr.aria-label]="ui.FILTERS_ARIA">
        <input pInputText class="search" formControlName="texto" [placeholder]="ui.SEARCH_PLACEHOLDER"
          [attr.aria-label]="ui.SEARCH_PLACEHOLDER" autocomplete="off" />
        <p-select formControlName="estado" [options]="stateOptions" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.STATE_FILTER" [ariaLabel]="ui.STATE_FILTER" (onChange)="search()" />
        @if (canReadCatalog) {
          <app-producto-picker class="product" formControlName="productoId" [placeholder]="ui.PRODUCT_FILTER" />
        }
        <p-button type="submit" [label]="ui.SEARCH" icon="pi pi-search" severity="secondary" [outlined]="true" />
      </form>
    }

    @if (error()) {
      <app-load-error [message]="error()!" (retry)="cargar()" />
    } @else if (cargando() && soloVencer()) {
      <div class="loading-center">
        <span class="pi pi-spin pi-spinner" style="font-size: 2rem; color: var(--p-primary-color)"></span>
      </div>
    } @else if (soloVencer() && rows().length === 0) {
      <p-message severity="info" [text]="ui.EMPTY_EXPIRING(alertDays())" />
    } @else {
      <div class="surface-panel">
        <p-table
          [value]="rows()"
          [rowHover]="true"
          styleClass="p-datatable-sm"
          [lazy]="!soloVencer()"
          [paginator]="!soloVencer()"
          [rows]="pageSize"
          [first]="page() * pageSize"
          [totalRecords]="total()"
          [loading]="cargando()"
          (onLazyLoad)="onPageChange($event)"
        >
          <ng-template pTemplate="header">
            <tr>
              <th>{{ ui.NUMBER_COLUMN }}</th>
              <th>{{ ui.PRODUCT_COLUMN }}</th>
              <th>{{ ui.EXPIRY_COLUMN }}</th>
              <th>{{ stockUi.COLUMN }}</th>
              <th>{{ ui.STATUS }}</th>
              <th>{{ ui.NOTES }}</th>
              <th>{{ authorUi.REGISTERED_BY }}</th>
              <th style="width: 5rem"></th>
            </tr>
          </ng-template>
          <ng-template pTemplate="body" let-l>
            <tr [class.row-alert]="l.proximoAVencer">
              <td class="nowrap"><code>{{ l.numeroLote }}</code></td>
              <td><app-producto-label [id]="l.productoId" /></td>
              <td>
                <span [class.text-warn]="l.proximoAVencer">
                  {{ l.fechaVencimientoLabel }}
                  @if (l.proximoAVencer) {
                    <i class="pi pi-exclamation-triangle" style="margin-left: 0.3rem; color: var(--p-orange-500)"></i>
                  }
                </span>
              </td>
              <td>
                @if (balances(); as known) {
                  <a [routerLink]="['/inventario', 'lotes', l.id]" [attr.aria-label]="stockUi.OPEN(l.numeroLote)">{{ known.get(l.id) ?? stockUi.NONE }}</a>
                } @else {
                  <a [routerLink]="['/inventario', 'lotes', l.id]" [attr.aria-label]="stockUi.OPEN(l.numeroLote)">—</a>
                }
              </td>
              <td>
                <p-tag [value]="l.estadoLabel" [severity]="l.estadoSeverity" />
              </td>
              <td class="notes-cell">{{ l.notas || '—' }}</td>
              <td><app-usuario-nombre [id]="l.creadoPor" /></td>
              <td>
                <p-button appRequiereDeshabilitar="inventario.lote.cambiar_estado"
                  icon="pi pi-pencil"
                  [text]="true"
                  [rounded]="true"
                  severity="secondary"
                  [requiereAyuda]="ui.EDIT_ACTION"
                  [ariaLabel]="ui.EDIT_ACTION"
                 
                  (onClick)="abrirEdicion(l)"
                />
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="emptymessage">
            <tr><td colspan="8" class="empty-msg">{{ filtered() ? ui.EMPTY_FILTERED : ui.EMPTY }}</td></tr>
          </ng-template>
        </p-table>
      </div>
    }

    <p-dialog
      [header]="ui.EDIT_TITLE"
      [(visible)]="dialogoVisible"
      [modal]="true"
      [draggable]="false"
      styleClass="dialog-sm"
      (onHide)="resetDialog()"
    >
      <form class="form" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        @if (saveError()) {
          <p-message class="form-alert" severity="error" [text]="saveError()!" />
        }
        <div class="form-grid form-grid--1">
          <app-form-field [error]="fieldErrors.of('numeroLote')" [label]="ui.NUMBER_LABEL" for="lote-numero" [control]="form.controls.numeroLote">
            <input id="lote-numero" pInputText formControlName="numeroLote" maxlength="100" autocomplete="off" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('fechaVencimiento')" [label]="ui.EXPIRY_LABEL" for="lote-vence" [control]="form.controls.fechaVencimiento">
            <input id="lote-vence" pInputText type="date" formControlName="fechaVencimiento" />
          </app-form-field>
          <app-form-field [label]="ui.REASON" for="lote-motivo" [control]="form.controls.motivo" [hint]="ui.REASON_HINT"
            [error]="fieldErrors.of('motivo') ?? (reasonMissing() ? ui.REASON_REQUIRED : null)">
            <textarea id="lote-motivo" pTextarea formControlName="motivo" rows="2" maxlength="500"></textarea>
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('estado')" [label]="ui.STATUS" for="lote-estado" [control]="form.controls.estado"
            [hint]="ui.STATUS_HELP">
            <p-select inputId="lote-estado" formControlName="estado" [options]="estadoOpciones" optionLabel="label"
              optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('notas')" [label]="ui.NOTES" for="lote-notas">
            <textarea id="lote-notas" pTextarea formControlName="notas" rows="3" maxlength="500"
              [placeholder]="ui.NOTES_PLACEHOLDER"></textarea>
          </app-form-field>
        </div>
      </form>
      <ng-template pTemplate="footer">
        <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="dialogoVisible = false" />
        <p-button [label]="common.SAVE" icon="pi pi-check" (onClick)="guardar()" [loading]="guardando()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .nowrap { white-space: nowrap; }
    .search { max-width: 18rem; }
    .product { min-width: 16rem; }
    .header-actions { display: flex; gap: 0.5rem; align-items: center; }
    .balance-note { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 1rem; }
    .notes-cell { max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.85rem; color: var(--p-text-muted-color); }
    .text-warn { color: var(--p-orange-500); font-weight: 600; }
    :host ::ng-deep .row-alert td { background: color-mix(in srgb, var(--p-orange-500) 12%, transparent) !important; }
    @media (max-width: 768px) {
        .header-actions { width: 100%; justify-content: flex-end; }
    }
  `],
})
export class LotesPageComponent implements OnInit {
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = ALMACENES_UI.LOTES;
  readonly common = ALMACENES_UI.COMMON;
  private readonly loteService = inject(LoteService);
  private readonly messageService = inject(MessageService);
  private readonly stock = inject(ExistenciasLoteService);
  readonly stockUi = EXISTENCIAS_LOTE_UI.CATALOG;
  readonly retryLabel = INVENTARIO_UI.COMMON.RETRY;
  readonly balances = signal<ReadonlyMap<number, string> | null>(null);
  readonly balancesFailed = signal(false);

  // The company's own threshold; 90 is the server default until it arrives.
  readonly alertDays = signal(90);
  readonly reasonMissing = signal(false);
  private readonly settings = inject(InventorySettingsService);
  readonly estadoOpciones = [...ALMACENES_UI.LOTES.STATUS_OPTIONS];

  readonly lotes = signal<LoteResponse[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly editingLote = signal<LoteRow | null>(null);
  readonly soloVencer = signal(false);
  readonly pageSize = PAGE_SIZE;
  readonly page = signal(0);
  readonly total = signal(0);
  readonly filtered = signal(false);
  readonly canReadCatalog = inject(SessionService).can('catalogo.producto.consultar');
  readonly stateOptions = Object.entries(ALMACENES_UI.LOTES.STATE_LABELS).map(([value, label]) => ({ value, label }));
  readonly filterForm = new FormGroup({
    texto: new FormControl('', { nonNullable: true }),
    estado: new FormControl<string | null>(null),
    productoId: new FormControl<number | null>(null),
  });
  private readonly requests = new Subject<void>();

  readonly rows = computed<LoteRow[]>(() =>
    this.lotes().map(l => {
      const hoy = businessNow();
      const limiteAlerta = new Date(hoy.getTime() + this.alertDays() * 86_400_000);
      const fechaVenc = l.fechaVencimiento ? new Date(l.fechaVencimiento) : null;
      const proximoAVencer = !!fechaVenc && fechaVenc <= limiteAlerta && l.estado !== 'VENCIDO' && l.estado !== 'CONSUMIDO';

      return {
        ...l,
        estadoSeverity: SEVERITY_MAP[l.estado] ?? 'secondary',
        estadoLabel: this.ui.STATE_LABELS[l.estado] ?? l.estado,
        fechaVencimientoLabel: l.fechaVencimiento?.split('-').reverse().join('/') ?? '—',
        proximoAVencer,
      };
    }),
  );

  dialogoVisible = false;

  constructor() {
    this.requests.pipe(
      tap(() => {
        this.cargando.set(true);
        this.error.set(null);
      }),
      switchMap(() => this.request().pipe(catchError((err: { userMessage?: string }) => {
        this.error.set(err?.userMessage ?? UI_MESSAGES.LOAD_LOTES);
        return of(null);
      }))),
      takeUntilDestroyed(),
    ).subscribe(result => {
      if (result) {
        this.lotes.set(result.contenido);
        this.total.set(result.totalElementos);
      }
      this.cargando.set(false);
    });
    this.filterForm.controls.productoId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.search());
  }

  readonly form: EditForm = new FormGroup({
    estado: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    notas: new FormControl('', { nonNullable: true }),
    numeroLote: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(100)] }),
    fechaVencimiento: new FormControl('', { nonNullable: true }),
    motivo: new FormControl('', { nonNullable: true }),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.filterForm, this.form]);

  ngOnInit(): void {
    this.settings.settings().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => {
        this.alertDays.set(settings.diasAlertaVencimiento);
        if (this.soloVencer()) this.cargar();
      },
      // The filter keeps the server default.
      error: () => undefined,
    });
    this.cargar();
    this.loadBalances();
  }

  loadBalances(): void {
    this.balancesFailed.set(false);
    this.stock.allWithStock().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => this.balances.set(availableByLot(rows)),
      error: () => this.balancesFailed.set(true),
    });
  }

  cargar(): void {
    this.requests.next();
  }

  search(): void {
    const { texto, estado, productoId } = this.filterForm.getRawValue();
    this.filtered.set(!!texto.trim() || estado !== null || productoId !== null);
    this.page.set(0);
    this.cargar();
  }

  onPageChange(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? PAGE_SIZE));
    if (page === this.page()) return;
    this.page.set(page);
    this.cargar();
  }

  toggleFiltroVencer(): void {
    this.soloVencer.update(v => !v);
    this.page.set(0);
    this.cargar();
  }

  private request() {
    if (this.soloVencer()) {
      return this.loteService.listarPorVencer()
        .pipe(map(data => ({ contenido: data, totalElementos: data.length })));
    }
    const { texto, estado, productoId } = this.filterForm.getRawValue();
    return this.loteService.buscar({
      texto: texto.trim() || undefined, estado: estado ?? undefined, productoId: productoId ?? undefined,
      pagina: this.page(), tamanio: PAGE_SIZE,
    });
  }

  abrirEdicion(lote: LoteRow): void {
    this.resetDialog();
    this.editingLote.set(lote);
    this.form.patchValue({
      estado: lote.estado,
      notas: lote.notas ?? '',
      numeroLote: lote.numeroLote,
      fechaVencimiento: lote.fechaVencimiento ?? '',
    });
    this.dialogoVisible = true;
  }

  guardar(): void {
    this.saveError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const id = this.editingLote()?.id;
    if (!id) { return; }

    const v = this.form.getRawValue();
    const request = lotChange(v, this.editingLote()!);
    this.reasonMissing.set(!!(request.numeroLote || request.fechaVencimiento) && !request.motivo);
    if (this.reasonMissing()) return;
    this.guardando.set(true);

    this.loteService.actualizarEstado(id, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.dialogoVisible = false;
        this.guardando.set(false);
        this.messageService.add({ severity: 'success', summary: this.ui.UPDATED, detail: this.ui.UPDATED_DETAIL });
        this.resetDialog();
        this.cargar();
      },
      error: (err: { userMessage?: string }) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saveError.set(err?.userMessage ?? this.ui.UPDATE_ERROR);
        this.guardando.set(false);
      },
    });
  }

  resetDialog(): void {
    this.form.reset({ estado: '', notas: '', numeroLote: '', fechaVencimiento: '', motivo: '' });
    this.reasonMissing.set(false);
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.saveError.set(null);
    this.editingLote.set(null);
  }
}
