import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { Observable, catchError, map, of } from 'rxjs';
import { MERMA_UI, RESPALDO_UI } from '@core/constants';
import { ApartadoMerma, ContenedorLeido, EvaluacionMerma, MotivoMerma, ScanScopeVerdict } from '@core/models';
import { MermaService, UnidadService, WarehouseCacheService } from '@core/services';
import { ScanScopeService } from '@core/services/scan/scan-scope.service';
import { CommandKey } from '@core/utils/command-key';
import { formatQuantity } from '@core/utils/format-quantity';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { replacedLabelText } from '@core/utils/replaced-label';
import { ContenedorPickerComponent } from '@shared/components/contenedor-picker/contenedor-picker.component';
import { DocumentoRespaldoComponent } from '@shared/components/documento-respaldo/documento-respaldo.component';
import { respaldoForm, respaldoRequest } from '@shared/components/documento-respaldo/respaldo-form';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { MermaMode, allowedModes, maxQuantity } from './merma-register';

import { serverFieldErrors } from '@core/utils/server-field-errors';
import { DestinationLocationComponent } from '../../inventario/movimientos/destination-location.component';

const UI = MERMA_UI.REGISTER_DIALOG;

/** Create it when needed and destroy it on `closed`. */
@Component({
  selector: 'app-merma-register-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, RouterLink, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule,
    ProgressSpinnerModule, SelectModule, SelectButtonModule, TextareaModule, ContenedorPickerComponent, DocumentoRespaldoComponent,
    FormFieldComponent, LocationLabelComponent, ProductoLabelComponent, ScanInputDirective, DestinationLocationComponent,
  ],
  templateUrl: './merma-register-dialog.component.html',
  styles: `
    p { margin: 0; }
    .find { display: flex; flex-direction: column; gap: 0.75rem; }
    .scan { display: flex; gap: 0.5rem; align-items: flex-end; }
    .scan app-form-field { flex: 1; min-width: 0; }
    .card { padding: 0.85rem; border: 1px solid var(--p-content-border-color); border-radius: 8px; }
    dl { display: flex; flex-direction: column; gap: 0.35rem; margin: 0; }
    dl div { display: flex; flex-wrap: wrap; gap: 0.25rem 0.75rem; }
    dt { min-width: 9rem; color: var(--p-text-muted-color); }
    dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
    summary { cursor: pointer; font-weight: 600; }
    details app-documento-respaldo { display: flex; margin-top: 0.75rem; }
  `,
})
export class MermaRegisterDialogComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly service = inject(MermaService);
  private readonly scanScopes = inject(ScanScopeService);
  readonly warehouses = inject(WarehouseCacheService);
  private readonly key = new CommandKey();

  readonly apartado = input<ApartadoMerma | null>(null);
  readonly done = output<{ message: string; setApart: boolean }>();
  readonly closed = output<void>();

  readonly ui = UI;
  readonly mermaUi = MERMA_UI;
  readonly respaldoUi = RESPALDO_UI;
  readonly wasteZone = [{ tipoZona: 'MERMA' }];
  readonly reasons = Object.entries(MERMA_UI.REASONS).map(([value, label]) => ({ value: value as MotivoMerma, label }));
  readonly codeControl = new FormControl('', { nonNullable: true });
  readonly warehouseControl = new FormControl<number | null>(null);
  readonly containerControl = new FormControl<number | null>(null);
  readonly modeControl = new FormControl<MermaMode>('baja', { nonNullable: true });
  readonly respaldo = respaldoForm();
  readonly form = new FormGroup({
    cantidad: new FormControl<number | null>(null, [Validators.required]),
    ubicacionId: new FormControl<number | null>(null),
    motivoCodigo: new FormControl<MotivoMerma | null>(null, [Validators.required]),
    comentarios: new FormControl('', { nonNullable: true }),
  });

  readonly errors = serverFieldErrors([this.form, this.respaldo], { cantidadMerma: 'cantidad' });
  readonly evaluation = signal<EvaluacionMerma | null>(null);
  readonly evaluating = signal(false);
  readonly findError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  private readonly warehouseId = toSignal(this.warehouseControl.valueChanges, { initialValue: null });
  readonly bodegaId = computed(() => this.warehouseId());
  private readonly mode = toSignal(this.modeControl.valueChanges, { initialValue: this.modeControl.value });
  readonly setApart = computed(() => this.mode() === 'apartar');
  private readonly unitNames = signal<ReadonlyMap<number, string>>(new Map());

  readonly modes = computed(() => {
    const evaluation = this.evaluation();
    return (evaluation ? allowedModes(evaluation) : [])
      .map(value => ({ value, label: value === 'apartar' ? UI.SET_APART : UI.WRITE_OFF }));
  });
  readonly max = computed(() => {
    const evaluation = this.evaluation();
    return evaluation ? maxQuantity(evaluation, this.mode()) : 0;
  });
  readonly view = computed(() => {
    const e = this.evaluation();
    if (!e) return null;
    const unit = this.unitNames().get(e.unidadId) ?? '';
    const quantity = (value: number) => `${formatQuantity(value)} ${unit}`.trim();
    const percent = e.porcentajeMaximo != null ? UI.LIMIT_PERCENT(formatQuantity(e.porcentajeMaximo)) : '';
    return {
      available: quantity(e.disponible),
      limit: e.cantidadMaxima != null ? `${quantity(e.cantidadMaxima)} ${percent}`.trim() : UI.NO_LIMIT,
      apart: e.pendienteApartado > 0 ? quantity(e.pendienteApartado) : null,
      recent: e.bloqueadaPorMermaDe ? UI.RECENT(formatDate(e.bloqueadaPorMermaDe, 'dd/MM/yyyy', 'en-US')) : null,
      maxHint: UI.QUANTITY_MAX(quantity(this.max())),
    };
  });
  constructor() {
    this.warehouses.loadBodegas();
    inject(UnidadService).listar().pipe(takeUntilDestroyed()).subscribe({
      next: units => this.unitNames.set(new Map(units.map(u => [u.id, u.abreviatura || u.nombre]))),
      error: () => undefined,
    });
    this.containerControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => {
      if (id != null) this.evaluate({ contenedorId: id }).subscribe();
    });
    this.scanScopes.bind({ handle: code => this.scanned(code) });
  }

  ngOnInit(): void {
    const apartado = this.apartado();
    if (apartado) this.evaluate({ contenedorId: apartado.contenedorId }).subscribe();
  }

  search(code = this.codeControl.value): void {
    if (code.trim()) this.evaluate({ codigoBarras: code.trim() }).subscribe();
  }

  reset(): void {
    this.evaluation.set(null);
    this.error.set(null);
    this.codeControl.setValue('');
    this.containerControl.setValue(null);
    this.form.reset();
  }

  submit(): void {
    const evaluation = this.evaluation();
    if (!evaluation || this.saving()) return;
    this.error.set(null);
    this.respaldo.markAllAsTouched();
    if (this.form.invalid || (!this.setApart() && this.respaldo.invalid)) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const { cantidad, ubicacionId, motivoCodigo, comentarios } = this.form.getRawValue();
    const base = {
      contenedorId: evaluation.contenedorId,
      motivoCodigo: motivoCodigo!,
      ...(comentarios.trim() && { comentarios: comentarios.trim() }),
    };
    const setApart = this.setApart();
    this.errors.clear();
    const request: Observable<unknown> = setApart
      ? this.send({ ...base, cantidad: cantidad!, ...(ubicacionId != null && { ubicacionId }) }, (body, key) => this.service.setApart(body, key))
      : this.send({ ...base, cantidadMerma: cantidad!, ...respaldoRequest(this.respaldo) }, (body, key) => this.service.register(body, key));
    this.saving.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.done.emit({ message: setApart ? UI.DONE_SET_APART : UI.DONE_WRITE_OFF, setApart });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(codedErrorMessage(err, UI.ERROR));
        if (this.errors.show(err)) focusFirstError(this.injector);
      },
    });
  }

  private send<T>(body: T, command: (body: T, key: string) => Observable<unknown>): Observable<unknown> {
    return command(body, this.key.for(body));
  }

  // A reading that is not a container stays in the code box with its explanation.
  private scanned(code: string): Observable<ScanScopeVerdict> {
    this.codeControl.setValue(code);
    return this.evaluate({ codigoBarras: code }).pipe(map(() => 'handled' as const));
  }

  private evaluate(contenedor: ContenedorLeido): Observable<void> {
    this.evaluating.set(true);
    this.findError.set(null);
    this.error.set(null);
    return this.service.evaluate(contenedor).pipe(
      takeUntilDestroyed(this.destroyRef),
      map(evaluation => this.show(evaluation)),
      catchError((err: unknown) => {
        this.evaluating.set(false);
        this.evaluation.set(null);
        const notFound = (err as { status?: number }).status === 404 && contenedor.codigoBarras;
        this.findError.set(replacedLabelText(err)
          ?? (notFound ? UI.NOT_FOUND(contenedor.codigoBarras!) : codedErrorMessage(err, UI.EVALUATE_ERROR)));
        return of(undefined);
      }),
    );
  }

  private show(evaluation: EvaluacionMerma): void {
    this.evaluating.set(false);
    this.evaluation.set(evaluation);
    const apartado = this.apartado();
    const fromList = apartado?.contenedorId === evaluation.contenedorId ? apartado : null;
    this.modeControl.setValue(allowedModes(evaluation)[0]);
    this.form.reset({ cantidad: fromList?.pendiente ?? null, motivoCodigo: fromList?.motivoCodigo ?? null, comentarios: fromList?.comentarios ?? '', ubicacionId: null });
  }
}
