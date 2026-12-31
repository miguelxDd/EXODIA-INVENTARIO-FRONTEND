import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { INVENTARIO_UI } from '@core/constants';
import { MotivoAjuste, TransferenciaResponse } from '@core/models';
import { AjusteService, TransferenciaService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { roundQuantity } from '@core/utils/unidad-opcion';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = INVENTARIO_UI.TRANSFERENCIAS;

@Component({
  selector: 'app-transferencia-shortage-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, SelectModule, TextareaModule, FormFieldComponent,
    ProductoLabelComponent],
  template: `
    <p-dialog [header]="title()" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="submit()" class="form" novalidate>
        <p-message severity="warn" [text]="ui.CLOSE_SHORT_HELP" />
        @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
        <table class="missing">
          <thead><tr><th>{{ formUi.PRODUCT }}</th><th class="num">{{ ui.CLOSE_SHORT_MISSING }}</th></tr></thead>
          <tbody>
            @for (line of missing(); track line.id) {
              <tr><td><app-producto-label [id]="line.productoId" /></td><td class="num">{{ line.quantity }}</td></tr>
            } @empty {
              <tr><td colspan="2">{{ ui.CLOSE_SHORT_NOTHING }}</td></tr>
            }
          </tbody>
        </table>
        <app-form-field [error]="fieldErrors.of('motivo')" [label]="ui.CLOSE_SHORT_REASON" for="ts-motivo" [control]="form.controls.motivo"
          [messages]="{ required: ui.CLOSE_SHORT_REASON_REQUIRED }">
          <textarea pTextarea id="ts-motivo" formControlName="motivo" rows="3" maxlength="2000"></textarea>
        </app-form-field>
        <app-form-field [error]="fieldErrors.of('motivoAjusteId')" [label]="ui.CLOSE_SHORT_ADJUSTMENT_REASON" for="ts-catalogo"
          [hint]="!reasonsFailed() && !loadingReasons() && reasons().length === 0 ? ui.CLOSE_SHORT_NO_REASONS : null">
          <p-select inputId="ts-catalogo" formControlName="motivoAjusteId" [options]="reasonOptions()" optionLabel="label" optionValue="id"
            [placeholder]="ui.CLOSE_SHORT_ADJUSTMENT_PLACEHOLDER" [loading]="loadingReasons()" [showClear]="true" [filter]="true"
            filterBy="label" appendTo="body" />
        </app-form-field>
        @if (reasonsFailed()) {
          <p-message severity="warn" [text]="ui.CLOSE_SHORT_REASONS_ERROR" />
          <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="loadReasons()" />
        }
        <button type="submit" class="sr-only">{{ ui.CLOSE_SHORT }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.CLOSE_SHORT" severity="danger" [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .missing { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .missing th, .missing td { text-align: left; padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--p-content-border-color); }
    .missing .num { text-align: right; }
  `,
})
export class TransferenciaShortageDialogComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly transferencias = inject(TransferenciaService);
  private readonly ajustes = inject(AjusteService);
  private readonly submission = new IdempotentSubmission();

  readonly visible = model(false);
  readonly transferencia = input<TransferenciaResponse | null>(null);
  readonly closed = output<TransferenciaResponse>();

  readonly ui = UI;
  readonly formUi = INVENTARIO_UI.FORM;
  readonly common = INVENTARIO_UI.COMMON;
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly reasons = signal<MotivoAjuste[]>([]);
  readonly loadingReasons = signal(false);
  readonly reasonsFailed = signal(false);

  readonly title = computed(() => UI.CLOSE_SHORT_TITLE(this.transferencia()?.numeroTransferencia ?? ''));
  readonly reasonOptions = computed(() => this.reasons().map(r => ({ id: r.id, label: `${r.codigo} · ${r.nombre}` })));
  readonly missing = computed(() => (this.transferencia()?.lineas ?? [])
    .map(l => ({ id: l.id, productoId: l.productoId, quantity: roundQuantity((l.cantidadDespachada ?? 0) - (l.cantidadRecibida ?? 0)) }))
    .filter(l => l.quantity > 0));

  readonly form = new FormGroup({
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    motivoAjusteId: new FormControl<number | null>(null),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.submission.reset();
        this.form.reset();
        this.submitError.set(null);
        this.loadReasons();
      });
    });
  }

  loadReasons(): void {
    this.loadingReasons.set(true);
    this.reasonsFailed.set(false);
    this.ajustes.motivos().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.reasons.set(list); this.loadingReasons.set(false); },
      error: () => { this.reasonsFailed.set(true); this.loadingReasons.set(false); },
    });
  }

  submit(): void {
    const transfer = this.transferencia();
    if (!transfer || this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    const body = { motivo: value.motivo.trim(), motivoAjusteId: value.motivoAjusteId ?? undefined };
    this.saving.set(true);
    this.submitError.set(null);
    this.transferencias.cerrarConFaltantes(transfer.id, body, this.submission.keyFor([transfer.id, body]))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: updated => {
          this.saving.set(false);
          this.visible.set(false);
          this.closed.emit(updated);
        },
        error: err => {
          if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
          this.saving.set(false);
          this.submitError.set(inventarioErrorMessage(err, UI.CLOSE_SHORT_ERROR));
        },
      });
  }
}
