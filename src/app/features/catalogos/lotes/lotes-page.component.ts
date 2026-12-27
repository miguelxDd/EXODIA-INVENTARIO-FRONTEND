import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { RouterLink } from '@angular/router';
import { ExistenciasLoteService, LoteService } from '@core/services';
import { ALMACENES_UI, EXISTENCIAS_LOTE_UI, INVENTARIO_UI, UI_MESSAGES } from '@core/constants';
import { availableByLot } from '../../inventario/lotes/lot-view';
import { LoteResponse } from '@core/models';
import { InventorySettingsService } from '@core/services/inventory-settings.service';
import { notBlank } from '@shared/forms/form-validators';
import { lotChange } from './lot-change';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';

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
  imports: [FormFieldComponent, ProductoLabelComponent, 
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

    @if (error()) {
      <p-message severity="error" [text]="error()!" />
    }

    @if (balancesFailed()) {
      <div class="balance-note" role="alert">
        <p-message severity="warn" [text]="stockUi.ERROR" />
        <p-button type="button" [label]="retryLabel" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="loadBalances()" />
      </div>
    }

    @if (cargando()) {
      <div class="loading-center">
        <span class="pi pi-spin pi-spinner" style="font-size: 2rem; color: var(--p-primary-color)"></span>
      </div>
    } @else if (rows().length === 0 && !error()) {
      <p-message
        severity="info"
        [text]="soloVencer() ? ui.EMPTY_EXPIRING(alertDays()) : ui.EMPTY"
      />
    } @else {
      <div class="surface-panel">
        <p-table
          [value]="rows()"
          [rowHover]="true"
          styleClass="p-datatable-sm"
          sortField="fechaVencimiento"
          [sortOrder]="1"
        >
          <ng-template pTemplate="header">
            <tr>
              <th pSortableColumn="numeroLote">{{ ui.NUMBER_COLUMN }} <p-sortIcon field="numeroLote" /></th>
              <th>{{ ui.PRODUCT_COLUMN }}</th>
              <th pSortableColumn="fechaVencimiento">{{ ui.EXPIRY_COLUMN }} <p-sortIcon field="fechaVencimiento" /></th>
              <th>{{ stockUi.COLUMN }}</th>
              <th>{{ ui.STATUS }}</th>
              <th>{{ ui.NOTES }}</th>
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
              <td>
                <p-button
                  icon="pi pi-pencil"
                  [text]="true"
                  [rounded]="true"
                  severity="secondary"
                  [pTooltip]="ui.EDIT_ACTION"
                  [ariaLabel]="ui.EDIT_ACTION"
                  tooltipPosition="top"
                  (onClick)="abrirEdicion(l)"
                />
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="emptymessage">
            <tr><td colspan="7" class="empty-msg">{{ ui.EMPTY }}</td></tr>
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
          <app-form-field [label]="ui.NUMBER_LABEL" for="lote-numero" [control]="form.controls.numeroLote">
            <input id="lote-numero" pInputText formControlName="numeroLote" maxlength="100" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="ui.EXPIRY_LABEL" for="lote-vence" [control]="form.controls.fechaVencimiento">
            <input id="lote-vence" pInputText type="date" formControlName="fechaVencimiento" />
          </app-form-field>
          <app-form-field [label]="ui.REASON" for="lote-motivo" [control]="form.controls.motivo" [hint]="ui.REASON_HINT"
            [error]="reasonMissing() ? ui.REASON_REQUIRED : null">
            <textarea id="lote-motivo" pTextarea formControlName="motivo" rows="2" maxlength="500"></textarea>
          </app-form-field>
          <app-form-field [label]="ui.STATUS" for="lote-estado" [control]="form.controls.estado"
            [hint]="ui.STATUS_HELP">
            <p-select inputId="lote-estado" formControlName="estado" [options]="estadoOpciones" optionLabel="label"
              optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.NOTES" for="lote-notas">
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

  readonly rows = computed<LoteRow[]>(() =>
    this.lotes().map(l => {
      const hoy = new Date();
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

  readonly form: EditForm = new FormGroup({
    estado: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    notas: new FormControl('', { nonNullable: true }),
    numeroLote: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(100)] }),
    fechaVencimiento: new FormControl('', { nonNullable: true }),
    motivo: new FormControl('', { nonNullable: true }),
  });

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
    this.cargando.set(true);
    this.error.set(null);

    const request$ = this.soloVencer()
      ? this.loteService.listarPorVencer(this.alertDays())
      : this.loteService.listarPorEmpresa();

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        this.lotes.set(data);
        this.cargando.set(false);
      },
      error: (err: any) => {
        this.error.set(err?.userMessage ?? UI_MESSAGES.LOAD_LOTES);
        this.cargando.set(false);
      },
    });
  }

  toggleFiltroVencer(): void {
    this.soloVencer.update(v => !v);
    this.cargar();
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
      error: (err: any) => {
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
