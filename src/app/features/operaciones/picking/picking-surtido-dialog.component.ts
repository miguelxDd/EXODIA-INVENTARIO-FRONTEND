import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { OrdenPickingResponse, PickingLineaResponse, ScanScopeVerdict } from '@core/models';
import { InventoryScanService, PickingService, ScanHandlerService, ScanScopeService, UnidadService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { ContenedorPickerComponent } from '@shared/components/contenedor-picker/contenedor-picker.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { focusFieldAfterRender } from '@shared/utils/focus-field';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = INVENTARIO_UI.PICKING;

interface ScannedContainer {
  readonly id: number;
  readonly code: string;
}

const isPending = (line: PickingLineaResponse): boolean => line.cantidadPendiente > 0;

@Component({
  selector: 'app-picking-surtido-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, TagModule, ContenedorPickerComponent,
    FormFieldComponent, ProductoLabelComponent, ScanScopeBarComponent, ScanInputDirective],
  template: `
    <p-dialog [header]="title()" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false" styleClass="dialog-lg">
      @if (orden(); as order) {
        <div class="form">
          <h3 class="section-title">{{ ui.PICK_LINES }}</h3>
          <ul class="lines">
            @for (line of lines(); track line.id; let i = $index) {
              <li [class.selected]="line.id === lineId()">
                <div class="line-info">
                  <app-producto-label [id]="line.productoId" />
                  <small>{{ ui.LINE_COLUMNS.REQUESTED }} {{ line.cantidadSolicitada }} {{ line.unit }} ·
                    {{ ui.LINE_COLUMNS.PICKED }} {{ line.cantidadPickeada ?? 0 }} {{ line.unit }} ·
                    {{ ui.LINE_COLUMNS.PENDING }} {{ line.cantidadPendiente }} {{ line.unit }}</small>
                </div>
                @if (!line.pending) {
                  <p-tag [value]="ui.PICK_LINE_DONE" severity="success" />
                } @else if (line.id === lineId()) {
                  <p-tag [value]="ui.PICK_LINE_SELECTED" severity="info" />
                } @else {
                  <p-button type="button" [label]="ui.PICK_LINE" [ariaLabel]="ui.PICK_LINE_ARIA(i + 1)" size="small"
                    severity="secondary" [outlined]="true" [disabled]="saving()" (onClick)="selectLine(line.id)" />
                }
              </li>
            }
          </ul>

          @if (line(); as current) {
            <app-scan-scope-bar [message]="ui.PICK_SCAN" />
            <form [formGroup]="form" (ngSubmit)="submit()" class="capture" scanInput scanEditableOnly
              (scanned)="scanHandler.handle($event)" novalidate>
              <div class="form-grid">
                @if (scanned(); as read) {
                  <div class="form-field">
                    <span class="scanned-label">{{ ui.PICK_SCANNED }}</span>
                    <span class="scanned"><code>{{ read.code }}</code>
                      <p-button type="button" [label]="ui.PICK_CHANGE_CONTAINER" size="small" [text]="true" (onClick)="clearScanned()" />
                    </span>
                  </div>
                } @else {
                  <app-form-field [error]="fieldErrors.of('contenedorId')" [label]="ui.PICK_CONTAINER" for="ps-cont" [control]="form.controls.contenedorId">
                    <app-contenedor-picker inputId="ps-cont" formControlName="contenedorId" [bodegaId]="order.bodegaId"
                      [purpose]="order.tipoReferencia ? 'order' : 'picking'"
                      [productoId]="current.productoId" />
                  </app-form-field>
                }
                <app-form-field [error]="fieldErrors.of('cantidad')" [label]="ui.PICK_QUANTITY(current.unit)" for="ps-qty" [control]="form.controls.cantidad"
                  [hint]="ui.PICK_PENDING(current.cantidadPendiente, current.unit)"
                  [messages]="{ required: common.POSITIVE, min: common.POSITIVE }">
                  <p-inputNumber inputId="ps-qty" formControlName="cantidad" [min]="0" [maxFractionDigits]="6" />
                </app-form-field>
              </div>
              <div class="form-actions">
                <p-button type="submit" [label]="ui.PICK_SUBMIT" icon="pi pi-check" [loading]="saving()" />
              </div>
            </form>
          }
          <div aria-live="polite">
            @if (message(); as m) { <p-message [severity]="m.severity" [text]="m.text" /> }
          </div>
        </div>
      }
      <ng-template #footer>
        <p-button type="button" [label]="formUi.CLOSE" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .section-title { margin: 0; font-size: 1rem; }
    .lines { display: flex; flex-direction: column; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
    .lines li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem;
      padding: 0.6rem 0.75rem; border: 1px solid var(--p-content-border-color); border-radius: 6px; }
    .lines li.selected { border-color: var(--p-primary-color); }
    .line-info { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; }
    .line-info small, .scanned-label { color: var(--p-text-muted-color); }
    .scanned { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .capture { display: grid; gap: var(--form-gap); }
  `,
})
export class PickingSurtidoDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly picking = inject(PickingService);
  private readonly scanner = inject(InventoryScanService);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly submission = new IdempotentSubmission();
  readonly scanHandler = inject(ScanHandlerService);

  readonly visible = model(false);
  readonly orden = input<OrdenPickingResponse | null>(null);
  readonly updated = output<OrdenPickingResponse>();

  readonly ui = UI;
  readonly formUi = INVENTARIO_UI.FORM;
  readonly common = INVENTARIO_UI.COMMON;
  readonly saving = signal(false);
  readonly lineId = signal<number | null>(null);
  readonly scanned = signal<ScannedContainer | null>(null);
  readonly message = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  private readonly units = signal<ReadonlyMap<number, string>>(new Map());

  readonly title = computed(() => UI.PICK_TITLE(this.orden()?.numeroOrden ?? ''));
  readonly lines = computed(() => (this.orden()?.lineas ?? []).map(line => ({
    ...line, pending: isPending(line), unit: this.units().get(line.unidadId) ?? '',
  })));
  readonly line = computed(() => this.lines().find(l => l.id === this.lineId() && l.pending) ?? null);

  readonly form = this.fb.group({
    contenedorId: new FormControl<number | null>(null, Validators.required),
    cantidad: new FormControl<number | null>(null),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    inject(UnidadService).listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.units.set(new Map(list.map(u => [u.id, u.codigo]))),
      // Without unit codes the quantities still read correctly.
      error: () => undefined,
    });
    this.scanScopes.bind({ handle: code => this.onScan(code) }, () => this.visible() && this.line() !== null);
    effect(() => {
      if (!this.visible()) return;
      untracked(() => this.open());
    });
  }

  selectLine(id: number): void {
    this.lineId.set(id);
    this.scanned.set(null);
    this.message.set(null);
    const pending = this.line()?.cantidadPendiente ?? null;
    const quantity = this.form.controls.cantidad;
    quantity.setValidators([Validators.required, Validators.min(0.000001), Validators.max(pending ?? 0)]);
    this.form.reset({ cantidad: pending });
  }

  clearScanned(): void {
    this.scanned.set(null);
    this.form.controls.contenedorId.setValue(null);
  }

  submit(): void {
    const order = this.orden();
    const line = this.line();
    if (!order || !line || this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    const body = { contenedorId: value.contenedorId!, cantidad: value.cantidad! };
    const code = this.scanned()?.code ?? null;
    this.saving.set(true);
    this.message.set(null);
    this.picking.surtir(order.id, line.id, body, this.submission.keyFor([order.id, line.id, body]))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: updated => {
          this.saving.set(false);
          // Taking the same quantity from the same container again is a new pick.
          this.submission.reset();
          this.updated.emit(updated);
          const next = updated.lineas.find(l => l.id === line.id && isPending(l)) ?? updated.lineas.find(isPending);
          if (next) {
            this.selectLineOf(updated, next);
            this.message.set({ severity: 'success', text: UI.PICK_DONE(code) });
          }
        },
        error: err => {
          if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
          this.saving.set(false);
          this.message.set({ severity: 'error', text: inventarioErrorMessage(err, UI.PICK_ERROR) });
        },
      });
  }

  // The parent hands the updated order back through the input, so the limits come from the response.
  private selectLineOf(order: OrdenPickingResponse, line: PickingLineaResponse): void {
    this.lineId.set(line.id);
    this.scanned.set(null);
    this.form.controls.cantidad.setValidators([Validators.required, Validators.min(0.000001), Validators.max(line.cantidadPendiente)]);
    this.form.reset({ cantidad: line.cantidadPendiente });
  }

  private open(): void {
    this.submission.reset();
    this.message.set(null);
    this.scanned.set(null);
    this.saving.set(false);
    const first = this.orden()?.lineas.find(isPending);
    if (first) this.selectLine(first.id);
    else this.lineId.set(null);
  }

  private onScan(code: string): Observable<ScanScopeVerdict> {
    const order = this.orden();
    if (!order || this.saving()) return of('handled');
    const warn = (text: string): void => this.scanScopes.notify('warn', text);
    return this.scanner.read(code).pipe(
      tap(reading => {
        if (reading.tipo !== 'CONTENEDOR') return warn(UI.PICK_SCAN_NOT_CONTAINER(reading.codigo));
        if (reading.bodegaId !== undefined && reading.bodegaId !== order.bodegaId) {
          return warn(UI.PICK_SCAN_OTHER_WAREHOUSE(reading.codigo));
        }
        const current = this.line();
        const target = reading.productoId === undefined || current?.productoId === reading.productoId
          ? current
          : this.lines().find(l => l.pending && l.productoId === reading.productoId);
        if (!target) return warn(UI.PICK_SCAN_NOT_IN_ORDER(reading.codigo));
        if (target.id !== current?.id) this.selectLine(target.id);
        this.scanned.set({ id: reading.id, code: reading.codigo });
        this.form.controls.contenedorId.setValue(reading.id);
        this.scanScopes.notify('success', UI.PICK_SCAN_READ(reading.codigo));
        focusFieldAfterRender(this.injector, 'ps-qty');
      }),
      map((): ScanScopeVerdict => 'handled'),
      catchError(() => {
        warn(UI.PICK_SCAN_UNKNOWN(code));
        return of<ScanScopeVerdict>('handled');
      }),
    );
  }
}
