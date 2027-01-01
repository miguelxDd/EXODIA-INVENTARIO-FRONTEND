import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Observable, Subject, catchError, of, switchMap, tap, debounceTime, map } from 'rxjs';
import { INVENTARIO_UI, SCOPE_TYPE_LABELS } from '@core/constants';
import { ConteoFisicoResponse, LoteResponse, ScanScopeVerdict, ScopeQuery, ScopeSheet, ScopeType } from '@core/models';
import {
  ConteoFisicoService, ExistenciasService, LoteService, ScanHandlerService, ScanScopeService, SessionService, WarehouseCacheService,
} from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { segmentName } from '@core/utils/location-path';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { StructureNodePickerComponent } from '@shared/components/structure-node-picker/structure-node-picker.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { secondSignatureText } from '@core/utils/second-signature';
import { DestinationLocationComponent } from '../../inventario/movimientos/destination-location.component';

const UI = INVENTARIO_UI.CONTEOS;
const FORM = INVENTARIO_UI.FORM;

type Mode = 'SCOPE' | 'MANUAL';
type ScopeField = 'tipo' | 'bodega' | 'product' | 'item';

const NODE_TYPES: readonly ScopeType[] = ['ZONA', 'PASILLO', 'ESTANTE', 'NIVEL'];
const LOT_PAGE = 100;
const CHOOSABLE: readonly ScopeType[] = ['BODEGA', ...NODE_TYPES, 'UBICACION', 'LOTE', 'PRODUCTO'];
const PREVIEW_PAGE = { page: 0, size: 1, productPage: 0, productSize: 1 };

export interface CountScopePreset {
  readonly tipo: ScopeType;
  readonly id: number;
}

interface ChosenScope {
  readonly tipo: ScopeType;
  readonly id: number;
  readonly title: string;
  readonly containers: number;
}

const toChosen = ({ alcance, totales }: ScopeSheet): ChosenScope => ({
  tipo: alcance.tipo,
  id: alcance.id,
  title: `${SCOPE_TYPE_LABELS[alcance.tipo]} ${segmentName({ type: alcance.tipo, id: alcance.id, code: alcance.codigo, name: alcance.nombre })}`,
  containers: totales.contenedores,
});

@Component({
  selector: 'app-conteo-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule,
    SelectButtonModule, SelectModule, TextareaModule, ProductoPickerComponent, StructureNodePickerComponent, ScanScopeBarComponent,
    ScanInputDirective, DestinationLocationComponent],
  template: `
    <p-dialog [header]="ui.NEW_TITLE" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false"
      styleClass="dialog-md">
      @if (warehouses.bodegasFailed()) {
        <p-message severity="error" [text]="form_.LOAD_OPTIONS_ERROR" />
        <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="warehouses.loadBodegas(true)" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" id="conteo-form" class="form" novalidate
          scanInput scanEditableOnly (scanned)="scanHandler.handle($event)">
          @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
          <app-form-field [label]="ui.MODE" for="ct-modo" [hint]="mode() === 'SCOPE' ? scopeHint() : ui.MODE_HINT_MANUAL">
            <p-selectbutton id="ct-modo" formControlName="mode" [options]="modes" optionLabel="label" optionValue="value"
              [allowEmpty]="false" [ariaLabel]="ui.MODE" />
          </app-form-field>

          @if (mode() === 'MANUAL') {
            <app-form-field [label]="form_.BODEGA" for="ct-bodega" [error]="errors.of('bodegaId')" [control]="form.controls.bodegaId">
              <p-select inputId="ct-bodega" formControlName="bodegaId" [options]="warehouses.bodegaOptions()" [filter]="true" filterBy="label" optionLabel="label" optionValue="id"
                [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="warehouses.bodegasLoading()" [emptyMessage]="form_.NO_BODEGAS" appendTo="body" />
            </app-form-field>
          } @else {
            <app-scan-scope-bar [message]="ui.SCOPE_SCAN" />
            <app-form-field [label]="ui.SCOPE_CODE" for="ct-codigo">
              <div class="code-row">
                <input pInputText id="ct-codigo" formControlName="code" [placeholder]="ui.SCOPE_CODE_PLACEHOLDER"
                  (keydown.enter)="$event.preventDefault(); searchCode()" />
                <p-button type="button" icon="pi pi-search" severity="secondary" [ariaLabel]="ui.SCOPE_CODE_SUBMIT" (onClick)="searchCode()" />
              </div>
            </app-form-field>
            <div class="form-grid">
              <app-form-field [label]="ui.SCOPE_TYPE" for="ct-tipo" [error]="errors.of('tipo') ?? missingAt('tipo')">
                <p-select inputId="ct-tipo" formControlName="scopeType" [options]="types" optionLabel="label" optionValue="value"
                  [placeholder]="ui.SCOPE_TYPE_PLACEHOLDER" appendTo="body" />
              </app-form-field>
              @if (needsWarehouse()) {
                <app-form-field [label]="form_.BODEGA" for="ct-bodega" [error]="errors.of('bodegaId') ?? missingAt('bodega')">
                  <p-select inputId="ct-bodega" formControlName="bodegaId" [options]="warehouses.bodegaOptions()" [filter]="true" filterBy="label" optionLabel="label" optionValue="id"
                    [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="warehouses.bodegasLoading()" [emptyMessage]="form_.NO_BODEGAS" appendTo="body" />
                </app-form-field>
              }
              @if (isNodeType()) {
                <app-form-field [label]="ui.SCOPE_ITEM" for="ct-nodo" [error]="errors.of('id') ?? missingAt('item')">
                  <app-structure-node-picker inputId="ct-nodo" formControlName="nodeId" [bodegaId]="warehouseId()" [nodeType]="scopeType()" />
                </app-form-field>
              }
              @if (scopeType() === 'UBICACION') {
                <app-form-field [label]="ui.SCOPE_ITEM" for="ct-ubicacion" [error]="errors.of('id') ?? missingAt('item')">
                  <app-destination-location inputId="ct-ubicacion" [control]="form.controls.locationId" [bodegaId]="warehouseId()"
                    [label]="ui.SCOPE_ITEM" [placeholder]="ui.SCOPE_LOCATION_PLACEHOLDER" [needsWarehouse]="ui.SCOPE_LOCATION_PLACEHOLDER"
                    [emptyText]="ui.SCOPE_NO_LOCATIONS" />
                </app-form-field>
              }
              @if (canReadCatalog && (scopeType() === 'PRODUCTO' || scopeType() === 'LOTE')) {
                <app-form-field [label]="scopeType() === 'LOTE' ? ui.SCOPE_LOT_PRODUCT : ui.SCOPE_ITEM" for="ct-producto" [error]="errors.of('id') ?? missingAt('product')">
                  <app-producto-picker inputId="ct-producto" formControlName="productId" />
                </app-form-field>
              }
              @if (scopeType() === 'LOTE') {
                <app-form-field [label]="ui.SCOPE_LOT" for="ct-lote" [error]="errors.of('id') ?? missingAt('item')">
                  <p-select inputId="ct-lote" formControlName="lotId" [options]="lots()" optionLabel="numeroLote" optionValue="id" [filter]="true"
                    filterBy="numeroLote" (onFilter)="searchLots($event.filter)" [placeholder]="ui.SCOPE_LOT_PLACEHOLDER" [emptyMessage]="ui.SCOPE_LOT_EMPTY" appendTo="body" />
                </app-form-field>
              }
            </div>
            <div aria-live="polite">
              @if (loadingScope()) {
                <small class="field-hint">{{ ui.SCOPE_LOADING }}</small>
              } @else if (chosen(); as scope) {
                <p-message [severity]="scope.containers > 0 ? 'info' : 'warn'"
                  [text]="scope.containers > 0 ? ui.SCOPE_SELECTED(scope.title, scope.containers) : ui.SCOPE_EMPTY(scope.title)" />
              }
              @if (scopeError()) { <p-message severity="error" [text]="scopeError()!" /> }
            </div>
            <div class="blind">
              <p-checkbox inputId="ct-ciego" formControlName="blind" [binary]="true" />
              <label for="ct-ciego">{{ ui.BLIND }}</label>
            </div>
          }

          <app-form-field [label]="form_.COMMENTS" for="ct-comentarios" [error]="errors.of('comentarios')" [control]="form.controls.comentarios">
            <textarea pTextarea id="ct-comentarios" formControlName="comentarios" rows="3" maxlength="2000"></textarea>
          </app-form-field>
        </form>
      }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" (onClick)="submit()" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()" [disabled]="warehouses.bodegasFailed()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .code-row { display: flex; gap: 0.5rem; }
    .code-row input { flex: 1; min-width: 0; }
    .blind { display: flex; align-items: center; gap: 0.5rem; }
  `,
})
export class ConteoFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly conteos = inject(ConteoFisicoService);
  private readonly existencias = inject(ExistenciasService);
  private readonly lotes = inject(LoteService);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly submission = new IdempotentSubmission();
  private readonly queries = new Subject<ScopeQuery | null>();
  private readonly lotQueries = new Subject<number | null>();
  private readonly lotSearch = new Subject<string>();
  readonly scanHandler = inject(ScanHandlerService);
  readonly warehouses = inject(WarehouseCacheService);
  readonly canReadCatalog = inject(SessionService).can('catalogo.producto.consultar');

  readonly visible = model(false);
  readonly preset = input<CountScopePreset | null>(null);
  readonly created = output<ConteoFisicoResponse>();

  readonly ui = UI;
  readonly scopeHint = secondSignatureText(this.ui.MODE_HINT_SCOPE, this.ui.MODE_HINT_SCOPE_EXEMPT);
  readonly form_ = FORM;
  readonly common = INVENTARIO_UI.COMMON;
  readonly modes = [...UI.MODES];
  readonly types = CHOOSABLE.map(value => ({ value, label: SCOPE_TYPE_LABELS[value] }));
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly chosen = signal<ChosenScope | null>(null);
  readonly loadingScope = signal(false);
  readonly scopeError = signal<string | null>(null);
  private readonly scopeMissing = signal<{ at: ScopeField; message: string } | null>(null);
  readonly lots = signal<LoteResponse[]>([]);

  readonly form = this.fb.group({
    mode: this.fb.control<Mode>('SCOPE'),
    bodegaId: new FormControl<number | null>(null),
    code: this.fb.control(''),
    scopeType: new FormControl<ScopeType | null>(null),
    nodeId: new FormControl<number | null>(null),
    locationId: new FormControl<number | null>(null),
    productId: new FormControl<number | null>(null),
    lotId: new FormControl<number | null>(null),
    blind: this.fb.control(true),
    comentarios: this.fb.control('', Validators.maxLength(2000)),
  });

  readonly errors = serverFieldErrors([this.form]);
  readonly mode = toSignal(this.form.controls.mode.valueChanges, { initialValue: 'SCOPE' as Mode });
  readonly scopeType = toSignal(this.form.controls.scopeType.valueChanges, { initialValue: null });
  readonly warehouseId = toSignal(this.form.controls.bodegaId.valueChanges, { initialValue: null });
  readonly isNodeType = computed(() => NODE_TYPES.includes(this.scopeType()!));
  readonly needsWarehouse = computed(() => this.isNodeType() || this.scopeType() === 'UBICACION' || this.scopeType() === 'BODEGA');
  constructor() {
    const controls = this.form.controls;
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.scopeMissing.set(null));
    this.queries.pipe(
      tap(() => { this.chosen.set(null); this.scopeError.set(null); this.submitError.set(null); }),
      switchMap(query => query === null ? of(null) : this.lookUp(query)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
    this.lotQueries.pipe(
      tap(() => this.lots.set([])),
      switchMap(productId => productId === null ? of([]) : this.lotes.buscar({ productoId: productId, tamanio: LOT_PAGE }).pipe(
        map(page => page.contenido),
        catchError(() => { this.scopeError.set(UI.LOTS_ERROR); return of([]); }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(lots => this.lots.set(lots));
    this.lotSearch.pipe(
      debounceTime(300),
      switchMap(texto => {
        const productoId = this.form.controls.productId.value;
        return productoId === null ? of(null) : this.lotes.buscar({ productoId, texto, tamanio: LOT_PAGE }).pipe(catchError(() => of(null)));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(page => { if (page) this.lots.set(page.contenido); });

    controls.scopeType.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(type => {
      controls.code.reset();
      controls.nodeId.reset();
      controls.locationId.reset();
      controls.productId.reset();
      controls.lotId.reset();
      this.queries.next(type === 'BODEGA' ? this.queryFor(type, controls.bodegaId.value) : null);
    });
    controls.bodegaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      controls.nodeId.reset();
      controls.locationId.reset();
      if (controls.mode.value === 'SCOPE') {
        this.queries.next(controls.scopeType.value === 'BODEGA' ? this.queryFor('BODEGA', id) : null);
      }
    });
    controls.nodeId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(id => { if (id !== null) this.queries.next(this.queryFor(controls.scopeType.value!, id)); });
    controls.locationId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(id => { if (id !== null) this.queries.next(this.queryFor('UBICACION', id)); });
    controls.productId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      if (controls.scopeType.value === 'LOTE') {
        controls.lotId.reset();
        this.lotQueries.next(id);
      } else if (id !== null) {
        this.queries.next(this.queryFor('PRODUCTO', id));
      }
    });
    controls.lotId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(id => { if (id !== null) this.queries.next(this.queryFor('LOTE', id)); });

    this.scanScopes.bind({ handle: code => this.onScan(code) }, () => this.visible() && this.mode() === 'SCOPE');
    effect(() => {
      if (!this.visible()) return;
      untracked(() => this.open());
    });
  }

  searchCode(): void {
    const code = this.form.controls.code.value.trim();
    if (code) this.queries.next({ codigo: code });
  }

  submit(): void {
    if (this.saving()) return;
    const manual = this.form.controls.mode.value === 'MANUAL';
    const bodega = this.form.controls.bodegaId;
    bodega.setValidators(manual ? Validators.required : null);
    bodega.updateValueAndValidity({ emitEvent: false });
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const scope = this.chosen();
    if (!manual && (!scope || scope.containers === 0)) {
      this.scopeMissing.set({ at: this.pendingField(), message: scope ? UI.SCOPE_EMPTY(scope.title) : UI.SCOPE_REQUIRED });
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    const comentarios = v.comentarios.trim() || undefined;
    this.saving.set(true);
    this.submitError.set(null);
    this.errors.clear();
    let request: Observable<ConteoFisicoResponse>;
    if (manual) {
      const body = { bodegaId: v.bodegaId!, comentarios };
      request = this.conteos.crear(body, this.submission.keyFor(body));
    } else {
      const body = { tipo: scope!.tipo, id: scope!.id, ciego: v.blind, comentarios };
      request = this.conteos.crearPorAlcance(body, this.submission.keyFor(body));
    }
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: conteo => {
        this.saving.set(false);
        this.visible.set(false);
        this.created.emit(conteo);
      },
      error: err => {
        this.saving.set(false);
        this.submitError.set(inventarioErrorMessage(err, UI.CREATE_ERROR));
        if (this.errors.show(err)) focusFirstError(this.injector);
      },
    });
  }

  missingAt(field: ScopeField): string | null {
    const missing = this.scopeMissing();
    return missing?.at === field ? missing.message : null;
  }

  private pendingField(): ScopeField {
    const { scopeType, bodegaId, productId } = this.form.getRawValue();
    if (!scopeType) return 'tipo';
    if (this.needsWarehouse() && bodegaId === null) return 'bodega';
    if (scopeType === 'BODEGA') return 'bodega';
    if (scopeType === 'PRODUCTO') return this.canReadCatalog ? 'product' : 'tipo';
    if (scopeType === 'LOTE' && productId === null) return this.canReadCatalog ? 'product' : 'item';
    return 'item';
  }

  private open(): void {
    this.submission.reset();
    this.scopeMissing.set(null);
    this.form.reset();
    this.queries.next(null);
    this.lots.set([]);
    this.submitError.set(null);
    this.saving.set(false);
    this.warehouses.loadBodegas();
    const preset = this.preset();
    if (preset) this.queries.next(preset);
  }

  searchLots(texto: string): void {
    this.lotSearch.next(texto ?? '');
  }

  private queryFor(tipo: ScopeType, id: number | null): ScopeQuery | null {
    return id === null ? null : { tipo, id };
  }

  private lookUp(query: ScopeQuery): Observable<unknown> {
    this.loadingScope.set(true);
    return this.existencias.scope(query, PREVIEW_PAGE).pipe(
      tap(sheet => {
        this.chosen.set(toChosen(sheet));
        this.loadingScope.set(false);
      }),
      catchError(err => {
        this.loadingScope.set(false);
        this.scopeError.set('codigo' in query && (err.status === 400 || err.status === 404)
          ? UI.SCOPE_NOT_COUNTABLE(query.codigo) : inventarioErrorMessage(err, UI.SCOPE_ERROR));
        return of(null);
      }),
    );
  }

  private onScan(code: string): Observable<ScanScopeVerdict> {
    this.form.controls.code.setValue(code);
    this.queries.next({ codigo: code.trim() });
    return of<ScanScopeVerdict>('handled');
  }
}
