import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { ADJUSTMENT_REASONS_UI, ALMACENES_UI } from '@core/constants';
import { MotivoAjuste } from '@core/models';
import { AjusteService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { serverFieldErrors } from '@core/utils/server-field-errors';

@Component({
  selector: 'app-adjustment-reasons-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [RequiereDeshabilitarDirective, LoadErrorComponent,
    ReactiveFormsModule, ButtonModule, ConfirmDialogModule, DialogModule, InputTextModule, MessageModule, TableModule,
    TagModule, TextareaModule, TooltipModule, FormFieldComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button appRequiereDeshabilitar="inventario.parametro.gestionar" type="button" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open()" />
    </div>

    <section class="surface-panel">
      <div aria-live="polite">
        @if (feedback(); as f) { <p-message [severity]="f.severity" [text]="f.text" /> }
      </div>

      @if (loadError()) {
        <app-load-error [message]="loadError()!" (retry)="load()" />
      } @else {
      <p-table [value]="reasons()" [loading]="loading()" dataKey="id" responsiveLayout="scroll" styleClass="p-datatable-sm">
        <ng-template pTemplate="header">
          <tr>
            <th>{{ ui.CODE }}</th>
            <th>{{ ui.NAME }}</th>
            <th>{{ ui.DESCRIPTION }}</th>
            <th>{{ ui.STATE }}</th>
            <th></th>
          </tr>
        </ng-template>
        <ng-template pTemplate="body" let-r>
          <tr>
            <td><code>{{ r.codigo }}</code></td>
            <td>{{ r.nombre }}</td>
            <td>{{ r.descripcion || '—' }}</td>
            <td><p-tag [value]="r.activo === false ? ui.INACTIVE : ui.ACTIVE" [severity]="r.activo === false ? 'secondary' : 'success'" /></td>
            <td class="action-buttons">
              @if (r.activo === false) {
                <p-button appRequiereDeshabilitar="inventario.parametro.gestionar" type="button" icon="pi pi-replay" [text]="true" [rounded]="true" severity="secondary" [requiereAyuda]="ui.REACTIVATE(r.nombre)"
                  [ariaLabel]="ui.REACTIVATE(r.nombre)" [disabled]="busy()" (onClick)="reactivate(r)" />
              } @else {
                <p-button appRequiereDeshabilitar="inventario.parametro.gestionar" type="button" icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary" [requiereAyuda]="ui.EDIT(r.nombre)"
                  [ariaLabel]="ui.EDIT(r.nombre)" (onClick)="open(r)" />
                <p-button appRequiereDeshabilitar="inventario.parametro.gestionar" type="button" icon="pi pi-ban" [text]="true" [rounded]="true" severity="danger" [requiereAyuda]="ui.DEACTIVATE(r.nombre)"
                  [ariaLabel]="ui.DEACTIVATE(r.nombre)" [disabled]="busy()" (onClick)="askDeactivate(r)" />
              }
            </td>
          </tr>
        </ng-template>
        <ng-template pTemplate="emptymessage">
          <tr><td colspan="5" class="empty-msg">{{ ui.EMPTY }}</td></tr>
        </ng-template>
      </p-table>
      }
    </section>

    <p-dialog [header]="editing() ? ui.EDIT_TITLE : ui.NEW" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-sm">
      <form class="form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" /> }
        <div class="form-grid form-grid--1">
          <app-form-field [error]="fieldErrors.of('codigo')" [label]="ui.CODE" for="reason-code" [control]="form.controls.codigo" [hint]="ui.CODE_HINT">
            <input pInputText id="reason-code" formControlName="codigo" maxlength="30" autocomplete="off" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('nombre')" [label]="ui.NAME" for="reason-name" [control]="form.controls.nombre">
            <input pInputText id="reason-name" formControlName="nombre" maxlength="100" autocomplete="off" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('descripcion')" [label]="ui.DESCRIPTION" for="reason-description">
            <textarea pTextarea id="reason-description" formControlName="descripcion" rows="3" maxlength="500"></textarea>
          </app-form-field>
        </div>
      </form>
      <ng-template pTemplate="footer">
        <p-button type="button" [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="visible = false" />
        <p-button type="button" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>

    <p-confirmdialog />
  `,
})
export class AdjustmentReasonsPageComponent {
  private readonly service = inject(AjusteService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly ui = ADJUSTMENT_REASONS_UI;
  readonly common = ALMACENES_UI.COMMON;

  readonly reasons = signal<MotivoAjuste[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly busy = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly editing = signal<MotivoAjuste | null>(null);
  readonly feedback = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  visible = false;

  readonly form = this.fb.group({
    codigo: ['', [Validators.required, notBlank, Validators.maxLength(30)]],
    nombre: ['', [Validators.required, notBlank, Validators.maxLength(100)]],
    descripcion: ['', Validators.maxLength(500)],
  });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.motivos(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: reasons => {
        this.reasons.set(reasons);
        this.loading.set(false);
      },
      error: error => {
        this.loading.set(false);
        this.loadError.set(inventarioErrorMessage(error, ADJUSTMENT_REASONS_UI.LOAD_ERROR));
      },
    });
  }

  open(reason: MotivoAjuste | null = null): void {
    this.editing.set(reason);
    this.saveError.set(null);
    this.form.reset({ codigo: reason?.codigo ?? '', nombre: reason?.nombre ?? '', descripcion: reason?.descripcion ?? '' });
    if (reason) this.form.controls.codigo.disable();
    else this.form.controls.codigo.enable();
    this.visible = true;
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const { codigo, nombre, descripcion } = this.form.getRawValue();
    const editing = this.editing();
    const request = editing
      ? this.service.actualizarMotivo(editing.id, { nombre: nombre.trim(), descripcion: descripcion.trim() })
      : this.service.crearMotivo({ codigo: codigo.trim(), nombre: nombre.trim(), descripcion: descripcion.trim() || undefined });
    this.saving.set(true);
    this.saveError.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.visible = false;
        this.feedback.set({ severity: 'success', text: ADJUSTMENT_REASONS_UI.SAVED });
        this.load();
      },
      error: error => {
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.saveError.set(inventarioErrorMessage(error, ADJUSTMENT_REASONS_UI.SAVE_ERROR));
      },
    });
  }

  askDeactivate(reason: MotivoAjuste): void {
    this.confirmation.confirm({
      header: ADJUSTMENT_REASONS_UI.DEACTIVATE_HEADER,
      message: ADJUSTMENT_REASONS_UI.DEACTIVATE_CONFIRM(reason.nombre),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: ADJUSTMENT_REASONS_UI.YES,
      rejectLabel: ADJUSTMENT_REASONS_UI.NO,
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.change(this.service.desactivarMotivo(reason.id), ADJUSTMENT_REASONS_UI.DEACTIVATED),
    });
  }

  reactivate(reason: MotivoAjuste): void {
    this.change(this.service.reactivarMotivo(reason.id), ADJUSTMENT_REASONS_UI.REACTIVATED);
  }

  private change(request: Observable<unknown>, success: string): void {
    this.busy.set(true);
    this.feedback.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.feedback.set({ severity: 'success', text: success });
        this.load();
      },
      error: error => {
        this.busy.set(false);
        this.feedback.set({ severity: 'error', text: inventarioErrorMessage(error, ADJUSTMENT_REASONS_UI.ACTION_ERROR) });
      },
    });
  }
}
