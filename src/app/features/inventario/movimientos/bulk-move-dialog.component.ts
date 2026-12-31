// Uso: @if (open()) { <app-bulk-move-dialog [rows]="seleccion" (moved)="..." (closed)="..." /> }; con [lot] mueve ese lote y con [receptionId] esa recepción.
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import { MOVEMENT_UI, INVENTARIO_UI } from '@core/constants';
import { ContenedorStockResponse, LotStockRow, MoverEnBloqueRequest, RecepcionResponse, ScanScopeVerdict } from '@core/models';
import {
  ExistenciasLoteService, MovimientoService, RecepcionService, ScanHandlerService, ScanScopeService, WarehouseCacheService,
} from '@core/services';
import { InventoryScanService } from '@core/services/scan/inventory-scan.service';
import { CommandKey } from '@core/utils/command-key';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { DestinationLocationComponent } from './destination-location.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { MovementFieldErrors, movementFieldErrors } from './movement-rules';

export interface BulkLot {
  readonly loteId: number;
  readonly numeroLote: string;
}

type Source = 'list' | 'lot' | 'reception';

@Component({
  selector: 'app-bulk-move-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DayTimePipe,
    ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, SelectModule, SelectButtonModule, TextareaModule,
    ScanInputDirective, ScanScopeBarComponent, FormFieldComponent, DestinationLocationComponent,
  ],
  template: `
    <p-dialog [header]="ui.BULK_TITLE" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate scanInput scanEditableOnly (scanned)="scans.handle($event)">
        <p class="field-hint">{{ ui.BULK_NOTE }}</p>
        <app-scan-scope-bar [message]="ui.SCAN_HINT_DESTINATION" />
        @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }

        <div class="form-grid form-grid--1">
          @if (sources().length > 1) {
            <div class="form-field">
              <span class="field-label">{{ ui.BULK_SOURCE }}</span>
              <p-selectbutton [options]="sources()" optionLabel="label" optionValue="value" [allowEmpty]="false"
                [formControl]="sourceControl" [ariaLabel]="ui.BULK_SOURCE" />
            </div>
          }

          @switch (source()) {
            @case ('list') {
              <div class="form-field">
                <strong>{{ ui.SELECTED(rows().length) }}</strong>
                @if (mixed()) { <p-message severity="warn" [text]="ui.MIXED_WAREHOUSES" /> }
              </div>
            }
            @case ('lot') {
              @if (lot(); as fixed) {
                <div class="form-field"><span class="field-label">{{ ui.LOT }}</span><strong>{{ fixed.numeroLote }}</strong></div>
              }
              <app-form-field [label]="ui.WAREHOUSE" for="bulk-warehouse">
                <p-select inputId="bulk-warehouse" formControlName="bodegaId" [options]="warehouseOptions()" optionLabel="label"
                  optionValue="id" [filter]="true" filterBy="label" appendTo="body" [placeholder]="ui.WAREHOUSE_PLACEHOLDER"
                  [style]="{ width: '100%' }" />
              </app-form-field>
              @if (!lot()) {
                <app-form-field [label]="ui.LOT" for="bulk-lot" [error]="sourceError()">
                  <p-select inputId="bulk-lot" formControlName="loteId" [options]="lotOptions()" optionLabel="label" optionValue="id"
                    [filter]="true" filterBy="label" appendTo="body" [loading]="loading()" [placeholder]="ui.LOT_PLACEHOLDER"
                    [emptyMessage]="ui.LOT_EMPTY" [style]="{ width: '100%' }" />
                </app-form-field>
              }
              @if (chosenLot(); as chosen) { <small class="field-hint" role="status">{{ ui.LOT_SUMMARY(chosen.contenedores) }}</small> }
            }
            @case ('reception') {
              <app-form-field [label]="ui.RECEPTION" for="bulk-reception" [hint]="ui.RECEPTION_HINT" [error]="sourceError()">
                <p-select inputId="bulk-reception" formControlName="recepcionId" [options]="receptions()" optionLabel="numeroRecepcion"
                  optionValue="id" [filter]="true" filterBy="numeroRecepcion" appendTo="body" [loading]="loading()"
                  [placeholder]="ui.RECEPTION_PLACEHOLDER" [emptyMessage]="ui.RECEPTION_EMPTY" [style]="{ width: '100%' }">
                  <ng-template #item let-r>{{ r.numeroRecepcion }} · {{ r.creadoEn | appDayTime }}</ng-template>
                </p-select>
              </app-form-field>
            }
          }
          @if (loadError()) {
            <p-message severity="error" [text]="ui.LOAD_ERROR" />
            <p-button type="button" [label]="retryLabel" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="loadSource()" />
          }

          <app-form-field [label]="ui.DESTINATION" for="move-destination" [error]="destinationError()">
            <app-destination-location [control]="form.controls.ubicacionId" [bodegaId]="warehouseId()" />
          </app-form-field>
          <app-form-field [label]="ui.COMMENTS" for="bulk-comments" [error]="rejected().comentarios ?? null">
            <textarea pTextarea id="bulk-comments" formControlName="comentarios" rows="2" maxlength="500"></textarea>
          </app-form-field>
        </div>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{{ ui.SUBMIT_MOVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" [text]="true" severity="secondary" (onClick)="closed.emit()" />
        <p-button type="button" [label]="ui.SUBMIT_MOVE" icon="pi pi-check" [loading]="saving()" [disabled]="mixed() && source() === 'list'"
          (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class BulkMoveDialogComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly movements = inject(MovimientoService);
  private readonly lotStock = inject(ExistenciasLoteService);
  private readonly recepcionService = inject(RecepcionService);
  private readonly lecturas = inject(InventoryScanService);
  private readonly scopes = inject(ScanScopeService);
  private readonly warehouses = inject(WarehouseCacheService);
  protected readonly scans = inject(ScanHandlerService);
  private readonly keys = new CommandKey();

  readonly rows = input<readonly ContenedorStockResponse[]>([]);
  readonly lot = input<BulkLot | null>(null);
  readonly receptionId = input<number | null>(null);
  readonly moved = output<number>();
  readonly closed = output<void>();

  protected readonly ui = MOVEMENT_UI;
  protected readonly retryLabel = INVENTARIO_UI.COMMON.RETRY;
  private readonly destination = viewChild(DestinationLocationComponent);

  readonly sourceControl = new FormControl<Source>('lot', { nonNullable: true });
  readonly form = new FormGroup({
    bodegaId: new FormControl<number | null>(null),
    loteId: new FormControl<number | null>(null),
    recepcionId: new FormControl<number | null>(null),
    ubicacionId: new FormControl<number | null>(null),
    comentarios: new FormControl('', { nonNullable: true }),
  });
  readonly source = toSignal(this.sourceControl.valueChanges, { initialValue: this.sourceControl.value });
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.value });

  readonly lots = signal<LotStockRow[]>([]);
  readonly receptions = signal<RecepcionResponse[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly missing = signal<'source' | 'destination' | null>(null);
  readonly rejected = signal<MovementFieldErrors>({});
  readonly sourceError = computed(() => this.missing() === 'source' ? MOVEMENT_UI.SOURCE_REQUIRED : null);
  readonly destinationError = computed(() =>
    this.missing() === 'destination' ? MOVEMENT_UI.DESTINATION_REQUIRED : this.rejected().ubicacionId ?? null);

  readonly sources = computed(() => {
    const available: Source[] = this.lot() ? ['lot'] : this.receptionId() != null ? ['reception']
      : [...(this.rows().length ? ['list' as const] : []), 'lot', 'reception'];
    return available.map(value => ({ value, label: MOVEMENT_UI.SOURCES[value] }));
  });
  readonly mixed = computed(() => new Set(this.rows().map(r => r.bodegaId)).size > 1);
  private readonly lotWarehouses = signal<readonly number[] | null>(null);
  readonly warehouseOptions = computed(() => {
    const only = this.lotWarehouses();
    return this.warehouses.bodegaOptions().filter(o => !only || only.includes(o.id));
  });
  // The destination decides the warehouse the server takes the lot or the reception from.
  readonly warehouseId = computed<number | null>(() => {
    switch (this.source()) {
      case 'list': return this.mixed() ? null : this.rows()[0]?.bodegaId ?? null;
      case 'lot': return this.value().bodegaId ?? null;
      default: return this.receptions().find(r => r.id === this.value().recepcionId)?.bodegaId ?? null;
    }
  });
  readonly lotOptions = computed(() => [...new Map(this.lots().map(l => [l.loteId, {
    id: l.loteId,
    label: l.productoSku ? `${l.numeroLote} · ${l.productoSku} · ${l.productoNombre}` : l.numeroLote,
  }])).values()]);
  readonly chosenLot = computed(() => {
    const id = this.lot()?.loteId ?? this.value().loteId;
    const rows = this.lots().filter(l => l.loteId === id && l.bodegaId === this.value().bodegaId);
    return rows.length ? { contenedores: rows.reduce((total, l) => total + l.contenedores, 0) } : null;
  });

  constructor() {
    this.scopes.bind({ handle: code => this.onScan(code) });
    this.sourceControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.patchValue({ bodegaId: null, loteId: null, recepcionId: null, ubicacionId: null });
      this.missing.set(null);
      this.loadSource();
    });
    this.form.controls.bodegaId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.patchValue({ loteId: null, ubicacionId: null });
      if (!this.lot()) this.loadSource();
    });
    this.form.controls.recepcionId.valueChanges.pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.ubicacionId.setValue(null));
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.missing.set(null);
      this.rejected.set({});
    });
  }

  ngOnInit(): void {
    this.warehouses.loadBodegas();
    this.sourceControl.setValue(this.sources()[0].value);
  }

  loadSource(): void {
    this.loadError.set(false);
    const source = this.sourceControl.value;
    const fixed = this.lot();
    const bodegaId = this.form.controls.bodegaId.value;
    if (source === 'lot' && (fixed || bodegaId != null)) {
      this.load(this.lotStock.byLot(fixed ? { loteId: fixed.loteId, tamanio: 100 } : { bodegaId: bodegaId!, tamanio: 100 }), page => {
        this.lots.set(page.lotes.contenido);
        if (fixed) {
          const ids = [...new Set(page.lotes.contenido.map(l => l.bodegaId))];
          this.lotWarehouses.set(ids);
          if (ids.length === 1) this.form.controls.bodegaId.setValue(ids[0]);
        }
      });
    } else if (source === 'reception') {
      this.load(this.recepcionService.listar(0, 50), page => {
        this.receptions.set(page.contenido);
        const preset = this.receptionId();
        if (preset != null) this.form.controls.recepcionId.setValue(preset);
      });
    }
  }

  submit(): void {
    if (this.saving()) return;
    const request = this.request();
    if (!request) return;
    this.saving.set(true);
    this.error.set(null);
    this.rejected.set({});
    this.movements.moverEnBloque(request, this.keys.for(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => this.moved.emit(result.total),
      error: (err: unknown) => {
        this.saving.set(false);
        const message = codedErrorMessage(err, MOVEMENT_UI.BULK_ERROR);
        const fields = movementFieldErrors(err, message);
        this.rejected.set(fields);
        if (Object.keys(fields).length) focusFirstError(this.injector);
        else this.error.set(message);
      },
    });
  }

  private request(): MoverEnBloqueRequest | null {
    const { loteId, recepcionId, ubicacionId, comentarios } = this.form.getRawValue();
    const source = this.sourceControl.value;
    const selected = source === 'list'
      ? (this.mixed() || !this.rows().length ? null : { contenedorIds: this.rows().map(r => r.contenedorId) })
      : source === 'lot'
        ? (this.lot() || loteId != null ? { loteId: this.lot()?.loteId ?? loteId! } : null)
        : (recepcionId != null ? { recepcionId } : null);
    if (!selected) {
      this.missing.set('source');
      focusFirstError(this.injector);
      return null;
    }
    if (ubicacionId == null || this.warehouseId() == null) {
      this.missing.set('destination');
      focusFirstError(this.injector);
      return null;
    }
    return { ubicacionDestinoId: ubicacionId, ...selected, comentarios: comentarios.trim() || undefined };
  }

  private load<T>(request: Observable<T>, apply: (result: T) => void): void {
    this.loading.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.loading.set(false);
        apply(result);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }

  private onScan(code: string): Observable<ScanScopeVerdict> {
    return this.lecturas.read(code).pipe(
      switchMap(read => {
        const destination = this.destination();
        if (read.tipo !== 'UBICACION') return of(this.scopes.notify('warn', MOVEMENT_UI.SCAN_NOT_LOCATION(code)));
        if (read.bodegaId !== this.warehouseId() || !destination) {
          return of(this.scopes.notify('warn', MOVEMENT_UI.SCAN_OTHER_WAREHOUSE));
        }
        return destination.choose(read.id).pipe(map(chosen => {
          if (!chosen) this.scopes.notify('warn', MOVEMENT_UI.SCAN_NOT_ALLOWED);
        }));
      }),
      map(() => 'handled' as const),
      catchError((err: { status?: number }) => {
        this.scopes.notify(err.status === 404 ? 'warn' : 'error',
          err.status === 404 ? MOVEMENT_UI.SCAN_NOT_LOCATION(code) : MOVEMENT_UI.SCAN_FAILED(code));
        return of('handled' as const);
      }),
    );
  }
}
