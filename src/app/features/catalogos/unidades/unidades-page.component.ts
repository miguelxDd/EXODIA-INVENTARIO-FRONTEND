import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { UnidadService } from '@core/services';
import { ALMACENES_UI, UI_MESSAGES } from '@core/constants';
import { UnidadResponse, CrearUnidadRequest, ActualizarUnidadRequest } from '@core/models';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';

type UnidadForm = FormGroup<{
  codigo: FormControl<string>;
  nombre: FormControl<string>;
  abreviatura: FormControl<string>;
}>;

type UnidadRow = UnidadResponse & {
  abreviaturaLabel: string;
};

@Component({
  selector: 'app-unidades-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [FormFieldComponent, 
    ReactiveFormsModule, TableModule, ButtonModule, ConfirmDialogModule,
    DialogModule, InputTextModule, ProgressSpinnerModule, MessageModule, ToastModule, TooltipModule,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.NEW" icon="pi pi-plus" (onClick)="abrirDialogo()" />
    </div>

    @if (cargando()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="3" /></div>
    } @else if (error()) {
      <p-message severity="error" [text]="error()!" />
    } @else {
      <p-table [value]="rows()" [rowHover]="true" styleClass="p-datatable-sm" >
        <ng-template pTemplate="header">
          <tr>
            <th>{{ common.CODE }}</th>
            <th>{{ common.NAME }}</th>
            <th>{{ ui.ABBREVIATION }}</th>
            <th style="width: 6rem"></th>
          </tr>
        </ng-template>
        <ng-template pTemplate="body" let-u>
          <tr>
            <td><code>{{ u.codigo }}</code></td>
            <td>{{ u.nombre }}</td>
            <td>{{ u.abreviaturaLabel }}</td>
            <td>
              <div class="action-buttons">
                <p-button
                  icon="pi pi-pencil"
                  [text]="true"
                  [rounded]="true"
                  severity="secondary"
                  [pTooltip]="common.EDIT"
                  tooltipPosition="top"
                  (onClick)="abrirEdicion(u)"
                />
                <p-button
                  icon="pi pi-trash"
                  [text]="true"
                  [rounded]="true"
                  severity="danger"
                  [pTooltip]="common.DEACTIVATE"
                  tooltipPosition="top"
                  (onClick)="confirmarDesactivar(u)"
                />
              </div>
            </td>
          </tr>
        </ng-template>
        <ng-template pTemplate="emptymessage">
          <tr><td colspan="4" class="empty-msg">{{ ui.EMPTY }}</td></tr>
        </ng-template>
      </p-table>
    }

    <p-dialog
      [header]="editingId() ? ui.EDIT_TITLE : ui.NEW_TITLE"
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
          <app-form-field [label]="common.CODE" for="unidad-codigo" [control]="form.controls.codigo"
            [hint]="editingId() ? common.CODE_LOCKED : ui.CODE_HELP">
            <input id="unidad-codigo" pInputText formControlName="codigo" [readonly]="!!editingId()" maxlength="20" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="common.NAME" for="unidad-nombre" [control]="form.controls.nombre">
            <input id="unidad-nombre" pInputText formControlName="nombre" maxlength="100" [placeholder]="ui.PLACEHOLDERS.NAME" />
          </app-form-field>
          <app-form-field [label]="ui.ABBREVIATION" for="unidad-abreviatura" [control]="form.controls.abreviatura"
            [hint]="ui.ABBREVIATION_HELP">
            <input id="unidad-abreviatura" pInputText formControlName="abreviatura" maxlength="10" [placeholder]="ui.PLACEHOLDERS.ABBREVIATION" />
          </app-form-field>
        </div>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{{ common.SAVE }}</button>
      </form>
      <ng-template pTemplate="footer">
        <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="dialogoVisible = false" />
        <p-button [label]="editingId() ? common.SAVE : common.CREATE" icon="pi pi-check" (onClick)="guardar()" [loading]="guardando()" />
      </ng-template>
    </p-dialog>
  `,
})
export class UnidadesPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = ALMACENES_UI.UNIDADES;
  readonly common = ALMACENES_UI.COMMON;
  private readonly injector = inject(Injector);
  private readonly unidadService = inject(UnidadService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  readonly unidades = signal<UnidadResponse[]>([]);
  readonly rows = computed<UnidadRow[]>(() =>
    this.unidades().map(item => ({
      ...item,
      abreviaturaLabel: item.abreviatura || this.emptyValue,
    })),
  );
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly submitted = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly editingId = signal<number | null>(null);

  dialogoVisible = false;

  readonly form: UnidadForm = new FormGroup({
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    abreviatura: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.unidadService.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        this.unidades.set(data);
        this.cargando.set(false);
      },
      error: (err: any) => {
        this.error.set(err?.userMessage ?? UI_MESSAGES.LOAD_UNIDADES);
        this.cargando.set(false);
      },
    });
  }

  abrirDialogo(): void {
    this.resetDialog();
    this.editingId.set(null);
    this.dialogoVisible = true;
  }

  abrirEdicion(unidad: UnidadResponse): void {
    this.resetDialog();
    this.editingId.set(unidad.id);
    this.form.patchValue({
      codigo: unidad.codigo,
      nombre: unidad.nombre,
      abreviatura: unidad.abreviatura ?? '',
    });
    this.dialogoVisible = true;
  }

  guardar(): void {
    this.submitted.set(true);
    this.saveError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }

    this.guardando.set(true);
    const id = this.editingId();

    if (id) {
      this.unidadService.actualizar(id, this.buildUpdateRequest()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.dialogoVisible = false;
          this.guardando.set(false);
          this.messageService.add({ severity: 'success', summary: this.ui.UPDATED, detail: UI_MESSAGES.UPDATE_UNIDAD_SUCCESS });
          this.resetDialog();
          this.cargar();
        },
        error: (err: any) => {
          this.saveError.set(err?.userMessage ?? UI_MESSAGES.UPDATE_UNIDAD);
          this.guardando.set(false);
        },
      });
    } else {
      this.unidadService.crear(this.buildCreateRequest()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.dialogoVisible = false;
          this.guardando.set(false);
          this.messageService.add({ severity: 'success', summary: this.ui.CREATED, detail: UI_MESSAGES.CREATE_UNIDAD_SUCCESS });
          this.resetDialog();
          this.cargar();
        },
        error: (err: any) => {
          this.saveError.set(err?.userMessage ?? UI_MESSAGES.CREATE_UNIDAD);
          this.guardando.set(false);
        },
      });
    }
  }

  confirmarDesactivar(unidad: UnidadResponse): void {
    this.confirmationService.confirm({
      message: this.ui.DEACTIVATE_CONFIRM,
      header: this.common.DEACTIVATE_TITLE(unidad.nombre),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.common.DEACTIVATE,
      rejectLabel: this.common.CANCEL,
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.desactivar(unidad.id),
    });
  }

  resetDialog(): void {
    this.form.reset({ codigo: '', nombre: '', abreviatura: '' });
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.submitted.set(false);
    this.saveError.set(null);
    this.editingId.set(null);
  }

  private desactivar(id: number): void {
    this.unidadService.desactivar(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: this.ui.DEACTIVATED, detail: this.ui.DEACTIVATED_DETAIL });
        this.cargar();
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: this.common.ERROR, detail: err?.userMessage ?? this.ui.DEACTIVATE_ERROR });
      },
    });
  }

  private buildCreateRequest(): CrearUnidadRequest {
    const v = this.form.getRawValue();
    return {
      codigo: v.codigo.trim(),
      nombre: v.nombre.trim(),
      abreviatura: this.opt(v.abreviatura),
    };
  }

  private buildUpdateRequest(): ActualizarUnidadRequest {
    const v = this.form.getRawValue();
    return {
      nombre: v.nombre.trim(),
      abreviatura: this.opt(v.abreviatura),
    };
  }

  private opt(value: string): string | undefined {
    const t = value.trim();
    return t || undefined;
  }
}
