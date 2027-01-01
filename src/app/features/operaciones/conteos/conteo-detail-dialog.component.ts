import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TagModule } from 'primeng/tag';
import { AUTHOR_UI, INVENTARIO_UI, SCAN_UI, SCOPE_TYPE_LABELS } from '@core/constants';
import { ConteoFisicoResponse, ConteoLineaResponse, ScanScopeVerdict } from '@core/models';
import { Observable, Subject, catchError, concatMap, from, map, of, switchMap, takeWhile } from 'rxjs';
import { ConteoFisicoService, ExistenciasService, ScanHandlerService, ScanScopeService, SessionService, UnidadService } from '@core/services';
import { segmentName } from '@core/utils/location-path';
import { focusFieldAfterRender } from '@shared/utils/focus-field';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { quantityText, roundQuantity } from '@core/utils/unidad-opcion';
import { gs1Summary } from '@core/utils/gs1-summary';
import { ContenedorPickerComponent } from '@shared/components/contenedor-picker/contenedor-picker.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { countersOf } from './conteo-counters';
import { CountScanService } from './conteo-scan.service';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

const UI = INVENTARIO_UI.CONTEOS;

interface PendingCount {
  readonly containerId: number;
  readonly code: string;
  readonly quantity: number;
}

@Component({
  selector: 'app-conteo-detail-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ApprovalNoteComponent, UsuarioNombreComponent, BodegaLabelComponent, LocationLabelComponent, ProductoLabelComponent, TagModule, FormFieldComponent, ReactiveFormsModule, FormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, TableModule, ContenedorPickerComponent,
    ScanScopeBarComponent, ScanInputDirective],
  template: `
    <p-dialog [header]="title()" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-lg">
      @if (conteo(); as c) {
        <div class="form">
          <p class="muted heading"><app-bodega-label [id]="c.bodegaId" /> · {{ stateLabel() }}
            @if (c.ciego) { <p-tag [value]="ui.BLIND_TAG" severity="info" /> }
          </p>
          @if (scopeName(); as scope) { <p class="muted">{{ ui.SCOPE_OF(scope) }}</p> }
          <p class="muted">{{ authorUi.REGISTERED_BY }}: <app-usuario-nombre [id]="c.creadoPor" [detail]="true" /></p>
          <app-approval-note [note]="c.notaAprobacion" />
          @if (c.alcanceTipo && editable()) {
            @if (!exempt()) { <p-message severity="info" [text]="ui.OTHER_APPROVER" /> }
            @if (counters().length) {
              <p class="muted">{{ ui.COUNTED_BY }}:
                @for (id of counters(); track id; let last = $last) { <app-usuario-nombre [id]="id" />@if (!last) {, } }
              </p>
            }
          }
          <h3 class="section-title">{{ ui.LINES }}</h3>
          @if (editable() && c.lineas.length > 0) { <p class="muted" role="status">{{ ui.REMAINING(remaining(), c.lineas.length) }}</p> }
          <p-table [value]="lines()" styleClass="p-datatable-sm" dataKey="id">
            <ng-template pTemplate="header">
              <tr>
                <th>{{ ui.LINE_COLUMNS.CONTAINER }}</th>
                <th class="num">{{ ui.LINE_COLUMNS.SYSTEM }}</th>
                <th class="num">{{ ui.LINE_COLUMNS.COUNTED }}</th>
                <th class="num">{{ ui.LINE_COLUMNS.DIFF }}</th>
                <th>{{ ui.COUNTED_BY }}</th>
                <th></th>
              </tr>
            </ng-template>
            <ng-template pTemplate="body" let-l>
              <tr>
                <td>
                  <div class="container">
                    <code>{{ l.codigoBarras }}</code>
                    @if (l.productoId) { <app-producto-label [id]="l.productoId" /> }
                    @if (l.unidadId && unitCodes().get(l.unidadId); as unit) { <small>{{ ui.UNIT_OF(unit) }}</small> }
                    @if (l.numeroLote) { <small>{{ containerUi.LOT }} {{ l.numeroLote }}</small> }
                    @if (l.ubicacionId) { <app-location-label [bodegaId]="c.bodegaId" [ubicacionId]="l.ubicacionId" [compact]="true" /> }
                  </div>
                </td>
                <td class="num">{{ l.system }}</td>
                <td class="num">{{ l.counted }}</td>
                <td class="num">{{ l.difference }}</td>
                <td>
                  <app-usuario-nombre [id]="l.contadoPor" />
                  @if (l.contadoPorMi) { <small>&ngsp;{{ authorUi.YOU }}</small> }
                </td>
                <td class="num">
                  @if (l.canCount) {
                    <p-button type="button" [label]="ui.COUNT_LINE" [ariaLabel]="ui.COUNT_LINE_ARIA(l.codigoBarras)" size="small"
                      severity="secondary" [outlined]="true" (onClick)="chooseLine(l)" />
                  }
                </td>
              </tr>
            </ng-template>
            <ng-template pTemplate="emptymessage">
              <tr><td colspan="6" class="empty-msg">{{ ui.NO_LINES }}</td></tr>
            </ng-template>
          </p-table>

          @if (editable()) {
            <app-scan-scope-bar [message]="scanUi.COUNT" />
            @if (pending().length > 0) {
              <section class="pending" [attr.aria-label]="scanUi.COUNT_PENDING_TITLE">
                <h3 class="section-title">{{ scanUi.COUNT_PENDING_TITLE }}</h3>
                <p class="muted">{{ scanUi.COUNT_PENDING_HINT }}</p>
                <p-table [value]="pending()" styleClass="p-datatable-sm" dataKey="containerId">
                  <ng-template pTemplate="header">
                    <tr><th>{{ ui.LINE_COLUMNS.CONTAINER }}</th><th class="num">{{ ui.LINE_COLUMNS.COUNTED }}</th><th></th></tr>
                  </ng-template>
                  <ng-template pTemplate="body" let-item>
                    <tr>
                      <td><code>{{ item.code }}</code></td>
                      <td class="num">
                        <p-inputNumber [ngModel]="item.quantity" (ngModelChange)="setPending(item.containerId, $event)"
                          [ngModelOptions]="{ standalone: true }" [min]="0" [maxFractionDigits]="4"
                          [inputId]="'cd-pending-' + item.containerId" [ariaLabel]="ui.COUNTED_QUANTITY" />
                      </td>
                      <td class="num">
                        <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                          [ariaLabel]="scanUi.COUNT_REMOVE + ' ' + item.code" (onClick)="removePending(item.containerId)" />
                      </td>
                    </tr>
                  </ng-template>
                </p-table>
                <div class="pending-actions">
                  <p-button type="button" icon="pi pi-check" [label]="scanUi.COUNT_REGISTER_ALL" [loading]="saving()"
                    (onClick)="registerPending()" />
                </div>
              </section>
            }
            <form [formGroup]="form" (ngSubmit)="register()" class="register" scanInput scanEditableOnly
              (scanned)="scanHandler.handle($event)" novalidate>
              <div class="form-grid">
                @if (chosen(); as line) {
                  <div class="form-field">
                    <span class="muted">{{ ui.CHOSEN }}</span>
                    <span class="chosen"><code>{{ line.code }}</code>
                      <p-button type="button" [label]="ui.CHANGE_CONTAINER" size="small" [text]="true" (onClick)="clearChosen()" />
                    </span>
                  </div>
                } @else {
                  <app-form-field [error]="fieldErrors.of('contenedorId')" [label]="form_.CONTAINER" for="cd-cont" [control]="form.controls.contenedorId">
                    <app-contenedor-picker inputId="cd-cont" formControlName="contenedorId" [bodegaId]="c.bodegaId" />
                  </app-form-field>
                }
                <app-form-field [error]="fieldErrors.of('cantidadContada')" [label]="ui.COUNTED_QUANTITY" for="cd-qty" [control]="form.controls.cantidadContada">
                  <p-inputNumber inputId="cd-qty" formControlName="cantidadContada" [min]="0" [maxFractionDigits]="4" />
                </app-form-field>
              </div>
              <div class="form-actions">
                <p-button type="submit" [label]="ui.REGISTER" icon="pi pi-plus" [loading]="saving()" />
              </div>
            </form>
          }
          @if (message()) { <p-message [severity]="message()!.severity" [text]="message()!.text" /> }
        </div>
      }
      <ng-template #footer>
        <p-button type="button" [label]="form_.CLOSE" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .section-title { margin: 0; font-size: 1rem; }
    .muted { margin: 0; color: var(--p-text-muted-color); }
    .num { text-align: right; }
    .heading { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
    .container { display: flex; flex-direction: column; align-items: flex-start; gap: 0.2rem; }
    .chosen { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .pending { display: flex; flex-direction: column; gap: 0.5rem; }
    .pending-actions { display: flex; justify-content: flex-end; }
    .register { display: grid; gap: var(--form-gap); border-top: 1px solid var(--p-content-border-color); padding-top: var(--form-gap); }
  `],
})
export class ConteoDetailDialogComponent {
  private readonly session = inject(SessionService);
  readonly exempt = computed(() => this.session.sinSegundaFirma());
  readonly authorUi = AUTHOR_UI;
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly conteos = inject(ConteoFisicoService);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly counting = inject(CountScanService);
  readonly scanHandler = inject(ScanHandlerService);
  readonly scanUi = SCAN_UI.SCOPE;

  readonly visible = model(false);
  readonly conteo = input<ConteoFisicoResponse | null>(null);
  readonly updated = output<ConteoFisicoResponse>();

  readonly ui = UI;
  readonly form_ = INVENTARIO_UI.FORM;
  readonly saving = signal(false);
  readonly pending = signal<PendingCount[]>([]);
  readonly chosen = signal<{ id: number; code: string } | null>(null);
  readonly scopeName = signal<string | null>(null);
  readonly unitCodes = toSignal(
    inject(SessionService).can('catalogo.producto.consultar')
      ? inject(UnidadService).listar().pipe(
        map(units => new Map(units.map(u => [u.id, u.codigo]))),
        catchError(() => of(new Map<number, string>())))
      : of(new Map<number, string>()),
    { initialValue: new Map<number, string>() });
  readonly message = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  readonly editable = computed(() => this.conteo()?.estado === 'EN_PROGRESO' && this.session.can('inventario.conteo.registrar'));
  readonly title = computed(() => `${UI.COUNT_TITLE} ${this.conteo()?.numeroConteo ?? ''}`.trim());
  readonly stateLabel = computed(() => UI.STATE_LABELS[this.conteo()?.estado ?? ''] ?? this.conteo()?.estado ?? '');

  readonly containerUi = INVENTARIO_UI.CONTENEDOR_PICKER;
  readonly lines = computed(() => {
    const conteo = this.conteo();
    if (!conteo) return [];
    const hidden = !!conteo.ciego && conteo.estado === 'EN_PROGRESO';
    const expected = (value: number | null | undefined) => value ?? (hidden ? UI.HIDDEN : INVENTARIO_UI.COMMON.EMPTY_VALUE);
    return conteo.lineas.map(line => ({
      ...line,
      system: expected(line.cantidadSistema),
      difference: line.cantidadContada == null ? INVENTARIO_UI.COMMON.EMPTY_VALUE : expected(line.diferencia),
      counted: line.cantidadContada ?? UI.NOT_COUNTED,
      canCount: this.editable() && line.cantidadContada == null,
    }));
  });
  readonly counters = computed(() => {
    const conteo = this.conteo();
    return conteo ? countersOf(conteo) : [];
  });
  readonly remaining = computed(() => (this.conteo()?.lineas ?? []).filter(l => l.cantidadContada == null).length);
  private readonly scopes = new Subject<ConteoFisicoResponse | null>();

  readonly form = this.fb.group({
    contenedorId: new FormControl<number | null>(null, Validators.required),
    cantidadContada: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.scanScopes.bind({ handle: code => this.onScan(code) }, () => this.visible() && this.editable());
    const existencias = inject(ExistenciasService);
    this.scopes.pipe(
      switchMap(conteo => !conteo?.alcanceTipo || !conteo.alcanceId ? of(null) : existencias.scope(
        { tipo: conteo.alcanceTipo, id: conteo.alcanceId }, { page: 0, size: 1, productPage: 0, productSize: 1 },
      ).pipe(
        map(({ alcance }) => `${SCOPE_TYPE_LABELS[alcance.tipo]} ${segmentName({ type: alcance.tipo, id: alcance.id, code: alcance.codigo, name: alcance.nombre })}`),
        // The type alone still says what kind of count this is.
        catchError(() => of(SCOPE_TYPE_LABELS[conteo.alcanceTipo!])),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(name => this.scopeName.set(name));
    const scopeKey = computed(() => this.visible() ? this.conteo()?.id ?? null : null);
    effect(() => {
      const id = scopeKey();
      untracked(() => {
        this.scopeName.set(null);
        this.scopes.next(id === null ? null : this.conteo());
      });
    });
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.chosen.set(null);
        this.pending.set([]);
        this.form.reset();
        this.message.set(null);
      });
    });
  }

  chooseLine(line: ConteoLineaResponse): void {
    this.chosen.set({ id: line.contenedorId, code: line.codigoBarras ?? '' });
    this.form.reset({ contenedorId: line.contenedorId });
    focusFieldAfterRender(this.injector, 'cd-qty');
  }

  clearChosen(): void {
    this.chosen.set(null);
    this.form.controls.contenedorId.setValue(null);
  }

  register(): void {
    const conteo = this.conteo();
    if (!conteo || this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.message.set(null);
    this.conteos.registrarLinea(conteo.id, { contenedorId: v.contenedorId!, cantidadContada: v.cantidadContada! })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: updated => {
          this.saving.set(false);
          this.form.reset();
          this.chosen.set(null);
          this.message.set({ severity: 'success', text: UI.REGISTERED });
          this.updated.emit(updated);
        },
        error: err => {
          if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
          this.saving.set(false);
          this.message.set({ severity: 'error', text: inventarioErrorMessage(err, UI.REGISTER_ERROR) });
        },
      });
  }

  setPending(containerId: number, quantity: number | null): void {
    this.pending.update(list => list.map(item => item.containerId === containerId ? { ...item, quantity: quantity ?? 0 } : item));
  }

  removePending(containerId: number): void {
    this.pending.update(list => list.filter(item => item.containerId !== containerId));
  }

  registerPending(): void {
    const conteo = this.conteo();
    const items = this.pending();
    if (!conteo || this.saving() || items.length === 0) return;
    this.saving.set(true);
    this.message.set(null);
    // Sequential and stopping at the first failure: each registered line leaves the pending list.
    from(items).pipe(
      concatMap(item => this.conteos.registrarLinea(conteo.id, { contenedorId: item.containerId, cantidadContada: item.quantity }).pipe(
        map(updated => ({ item, updated, failed: false })),
        catchError(err => of({ item, updated: null, failed: true as const, err })),
      )),
      takeWhile(step => !step.failed, true),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: step => {
        if (step.updated) {
          this.removePending(step.item.containerId);
          this.updated.emit(step.updated);
        } else if ('err' in step) {
          this.message.set({ severity: 'error', text: `${SCAN_UI.SCOPE.COUNT_PARTIAL_ERROR(step.item.code)} ${inventarioErrorMessage(step.err, UI.REGISTER_ERROR)}` });
        }
      },
      complete: () => {
        this.saving.set(false);
        if (this.pending().length === 0) this.message.set({ severity: 'success', text: SCAN_UI.SCOPE.COUNT_ALL_REGISTERED });
      },
    });
  }

  private onScan(code: string): Observable<ScanScopeVerdict> {
    const conteo = this.conteo();
    if (!conteo) return of('handled');
    return this.counting.read(code, conteo).pipe(map((reading): ScanScopeVerdict => {
      const notify = (severity: 'success' | 'warn' | 'error', text: string): void => this.scanScopes.notify(severity, text);
      switch (reading.status) {
        case 'container': {
          const current = this.pending().find(item => item.containerId === reading.containerId);
          const { presentation } = reading;
          const quantity = roundQuantity((current?.quantity ?? 0) + (presentation?.factor ?? 1));
          this.pending.update(list => current
            ? list.map(item => item === current ? { ...item, quantity } : item)
            : [...list, { containerId: reading.containerId, code: reading.code, quantity }]);
          const added = presentation ? quantityText(presentation.factor, presentation.unit) : '';
          const text = !presentation ? SCAN_UI.SCOPE.COUNT_ADDED(reading.code, quantity)
            : presentation.name ? SCAN_UI.SCOPE.COUNT_PRESENTATION(reading.code, presentation.name, added, quantity)
              : SCAN_UI.SCOPE.COUNT_QUANTITY(reading.code, added, quantity);
          const lot = gs1Summary(reading.data && { batch: reading.data.batch, expiry: reading.data.expiry });
          this.scanScopes.notify('success', lot ? `${text} ${lot}.` : text);
          break;
        }
        case 'other-unit': notify('warn', SCAN_UI.SCOPE.COUNT_OTHER_UNIT(reading.code, reading.presentation)); break;
        case 'inactive': notify('warn', SCAN_UI.SCOPE.INACTIVE(reading.label)); break;
        case 'registered': notify('warn', SCAN_UI.SCOPE.COUNT_REGISTERED(reading.code)); break;
        case 'other-warehouse': notify('warn', SCAN_UI.SCOPE.COUNT_OTHER_WAREHOUSE(reading.code)); break;
        case 'no-stock': notify('warn', SCAN_UI.SCOPE.COUNT_NO_STOCK(reading.sku)); break;
        case 'no-batch': notify('warn', SCAN_UI.SCOPE.COUNT_NO_BATCH(reading.sku, reading.batch)); break;
        case 'many': notify('warn', SCAN_UI.SCOPE.COUNT_MANY(reading.sku, reading.total)); break;
        case 'unsupported': notify('warn', SCAN_UI.SCOPE.COUNT_UNSUPPORTED(code)); break;
        case 'failed': notify('error', SCAN_UI.SCOPE.FAILED(code)); break;
      }
      return 'handled';
    }));
  }
}
