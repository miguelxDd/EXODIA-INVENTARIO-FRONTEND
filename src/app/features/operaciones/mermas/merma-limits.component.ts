import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { MERMA_UI } from '@core/constants';
import { ActualizarConfigMermaRequest, ConfigMerma, TipoMerma } from '@core/models';
import { MermaService, SessionService, WarehouseCacheService } from '@core/services';
import { formatQuantity } from '@core/utils/format-quantity';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = MERMA_UI.LIMITS;
const OPTIONAL = ['porcentajeMerma', 'cantidadFijaMerma', 'frecuenciaDias'] as const;

@Component({
  selector: 'app-merma-limits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [RequiereDeshabilitarDirective, 
    ReactiveFormsModule, ButtonModule, ConfirmDialogModule, DialogModule, InputNumberModule, MessageModule, SelectModule, TableModule,
    BodegaLabelComponent, FormFieldComponent, ProductoLabelComponent, ProductoPickerComponent,
  ],
  templateUrl: './merma-limits.component.html',
  styles: `
    .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; }
    .help { margin: 0; max-width: 48rem; color: var(--p-text-muted-color); }
    .num { text-align: right; }
  `,
})
export class MermaLimitsComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly service = inject(MermaService);
  private readonly confirmation = inject(ConfirmationService);
  readonly warehouses = inject(WarehouseCacheService);
  readonly catalogReadable = inject(SessionService).can('catalogo.producto.consultar');

  readonly ui = UI;
  readonly mermaUi = MERMA_UI;
  readonly types = Object.entries(MERMA_UI.TYPES).map(([value, label]) => ({ value: value as TipoMerma, label }));
  readonly limits = signal<ConfigMerma[] | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly dialogOpen = signal(false);
  readonly editing = signal<ConfigMerma | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);

  readonly form = new FormGroup({
    productoId: new FormControl<number | null>(null),
    bodegaId: new FormControl<number | null>(null),
    tipoMerma: new FormControl<TipoMerma>('MANUAL', { nonNullable: true, validators: [Validators.required] }),
    porcentajeMerma: new FormControl<number | null>(null, [Validators.min(0), Validators.max(100)]),
    cantidadFijaMerma: new FormControl<number | null>(null, [Validators.min(0)]),
    frecuenciaDias: new FormControl<number | null>(null, [Validators.min(0)]),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  readonly rows = computed(() => (this.limits() ?? []).map((limit, index) => ({
    limit,
    percent: limit.porcentajeMerma == null ? MERMA_UI.EMPTY_VALUE : `${formatQuantity(limit.porcentajeMerma)} %`,
    fixed: limit.cantidadFijaMerma == null ? MERMA_UI.EMPTY_VALUE : formatQuantity(limit.cantidadFijaMerma),
    frequency: limit.frecuenciaDias ? UI.DAYS(limit.frecuenciaDias) : MERMA_UI.EMPTY_VALUE,
    type: MERMA_UI.TYPES[limit.tipoMerma],
    editAria: UI.EDIT_ARIA(index + 1),
    deactivateAria: UI.DEACTIVATE_ARIA(index + 1),
  })));

  constructor() {
    this.warehouses.loadBodegas();
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.limits().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: limits => { this.limits.set(limits); this.loading.set(false); },
      error: (err: unknown) => { this.error.set(codedErrorMessage(err, UI.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  open(limit: ConfigMerma | null): void {
    this.editing.set(limit);
    this.saveError.set(null);
    this.notice.set(null);
    this.form.reset({
      productoId: limit?.productoId ?? null, bodegaId: limit?.bodegaId ?? null, tipoMerma: limit?.tipoMerma ?? 'MANUAL',
      porcentajeMerma: limit?.porcentajeMerma ?? null, cantidadFijaMerma: limit?.cantidadFijaMerma ?? null,
      frecuenciaDias: limit?.frecuenciaDias ?? null,
    });
    this.dialogOpen.set(true);
  }

  save(): void {
    if (this.saving()) return;
    this.saveError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    const editing = this.editing();
    let request;
    if (editing) {
      const change: ActualizarConfigMermaRequest = { tipoMerma: value.tipoMerma };
      OPTIONAL.forEach(field => {
        if (value[field] != null) change[field] = value[field]!;
        else if (editing[field] != null) (change.limpiar ??= []).push(field);
      });
      request = this.service.updateLimit(editing.id, change);
    } else {
      request = this.service.createLimit(JSON.parse(JSON.stringify(value, (_, v) => v ?? undefined)));
    }
    this.saving.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.dialogOpen.set(false);
        this.notice.set(UI.SAVED);
        this.load();
      },
      error: (err: unknown) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.saveError.set(codedErrorMessage(err, UI.ERROR));
      },
    });
  }

  deactivate(limit: ConfigMerma): void {
    this.confirmation.confirm({
      header: UI.DEACTIVATE_HEADER,
      message: UI.DEACTIVATE_CONFIRM,
      acceptLabel: UI.DEACTIVATE,
      rejectLabel: MERMA_UI.CANCEL,
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.service.deactivateLimit(limit.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.notice.set(UI.DEACTIVATED); this.load(); },
        error: (err: unknown) => this.error.set(codedErrorMessage(err, UI.DEACTIVATE_ERROR)),
      }),
    });
  }
}
