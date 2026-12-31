import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TooltipModule } from 'primeng/tooltip';
import { ToastModule } from 'primeng/toast';
import { AUTHOR_UI, MERMA_UI, RESPALDO_UI } from '@core/constants';
import { ApartadoMerma, MermaResponse, PaginaResponse } from '@core/models';
import { MermaService, UnidadService, WarehouseCacheService } from '@core/services';
import { formatQuantity } from '@core/utils/format-quantity';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import {
  AdjuntarDocumentoDialogComponent, MovimientoSinDocumento,
} from '@shared/components/documento-respaldo/adjuntar-documento-dialog.component';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { MermaByProductDialogComponent } from './merma-by-product-dialog.component';
import { MermaLimitsComponent } from './merma-limits.component';
import { MermaRegisterDialogComponent } from './merma-register-dialog.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { RequiereDirective } from '@shared/directives/requiere.directive';

const UI = MERMA_UI;
const PAGE_SIZE = 20;
type Tab = 'records' | 'pending' | 'limits';

@Component({
  selector: 'app-mermas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [RequiereDirective, DayTimePipe,
    UsuarioNombreComponent,
    ReactiveFormsModule, ButtonModule, MessageModule, SelectModule, TableModule, TabsModule, ToastModule, TooltipModule,
    AdjuntarDocumentoDialogComponent,
    LocationLabelComponent, ProductoLabelComponent, MermaByProductDialogComponent, MermaLimitsComponent, MermaRegisterDialogComponent,
  ],
  templateUrl: './mermas-page.component.html',
  styles: `
    .header-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .num { text-align: right; white-space: nowrap; }
    .stacked { display: flex; flex-direction: column; gap: 0.15rem; }
    .muted { color: var(--p-text-muted-color); font-size: 0.85rem; overflow-wrap: anywhere; }
    :host ::ng-deep .p-datatable-table :is(th, td) { padding-inline: 0.4rem; font-size: 0.875rem; }
    code { white-space: nowrap; }
  `,
})
export class MermasPageComponent {
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(MermaService);
  private readonly messages = inject(MessageService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = UI;
  readonly pageSize = PAGE_SIZE;
  private readonly linkedTab = inject(ActivatedRoute, { optional: true })?.snapshot.queryParamMap.get('tab');
  readonly tab = signal<Tab>(this.linkedTab === 'limits' ? 'limits' : 'records');
  private readonly unitNames = signal<ReadonlyMap<number, string>>(new Map());

  readonly records = signal<PaginaResponse<MermaResponse> | null>(null);
  readonly recordsLoading = signal(true);
  readonly recordsError = signal<string | null>(null);
  private pageIndex = 0;

  readonly pending = signal<ApartadoMerma[] | null>(null);
  readonly pendingLoading = signal(false);
  readonly pendingError = signal<string | null>(null);
  readonly warehouseControl = new FormControl<number | null>(null);

  // `apartado` null: a new record.
  readonly registering = signal<{ apartado: ApartadoMerma | null } | null>(null);
  readonly byProduct = signal(false);

  readonly recordRows = computed(() => (this.records()?.contenido ?? []).map(merma => ({
    merma,
    quantity: this.quantity(merma.cantidadMerma, merma.unidadId),
    reason: merma.motivoCodigo ? UI.REASONS[merma.motivoCodigo] : UI.EMPTY_VALUE,
    attachAria: UI.LIST.ATTACH_ARIA(merma.contenedorCodigo),
  })));

  readonly attachVisible = signal(false);
  readonly attaching = signal<MovimientoSinDocumento | null>(null);
  readonly respaldoUi = RESPALDO_UI;
  readonly pendingRows = computed(() => (this.pending() ?? []).map(item => ({
    item,
    quantity: this.quantity(item.pendiente, item.unidadId),
    reason: UI.REASONS[item.motivoCodigo],
    aria: UI.PENDING.WRITE_OFF_ARIA(item.contenedorCodigo),
  })));

  constructor() {
    this.warehouses.loadBodegas();
    inject(UnidadService).listar().pipe(takeUntilDestroyed()).subscribe({
      next: units => this.unitNames.set(new Map(units.map(u => [u.id, u.abreviatura || u.nombre]))),
      // Quantities are still readable without the unit.
      error: () => undefined,
    });
    this.loadRecords(0);
    this.loadPending();
    this.warehouseControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.loadPending());
  }

  onPage(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / PAGE_SIZE);
    if (page !== this.pageIndex) this.loadRecords(page);
  }

  loadRecords(page = this.pageIndex): void {
    this.pageIndex = page;
    this.recordsLoading.set(true);
    this.recordsError.set(null);
    this.service.list(page, PAGE_SIZE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: records => {
        this.records.set(records);
        this.recordsLoading.set(false);
      },
      error: (err: unknown) => {
        this.recordsError.set(codedErrorMessage(err, UI.LIST.LOAD_ERROR));
        this.recordsLoading.set(false);
      },
    });
  }

  loadPending(): void {
    this.pendingLoading.set(true);
    this.pendingError.set(null);
    this.service.setApartPending(this.warehouseControl.value ?? undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: pending => {
        this.pending.set(pending);
        this.pendingLoading.set(false);
      },
      error: (err: unknown) => {
        this.pendingError.set(codedErrorMessage(err, UI.PENDING.LOAD_ERROR));
        this.pendingLoading.set(false);
      },
    });
  }

  onDone(message: string, tab: Tab): void {
    this.registering.set(null);
    this.byProduct.set(false);
    this.messages.add({ severity: 'success', summary: message });
    this.tab.set(tab);
    this.loadRecords(0);
    this.loadPending();
  }

  askAttach(merma: MermaResponse): void {
    this.attaching.set({ tipo: 'MERMA', id: merma.id, numero: UI.LIST.RECORD(merma.contenedorCodigo) });
    this.attachVisible.set(true);
  }

  onAttached(movement: MovimientoSinDocumento): void {
    this.messages.add({ severity: 'success', summary: RESPALDO_UI.ATTACH_SUCCESS(movement.numero) });
  }

  private quantity(value: number, unitId: number): string {
    const unit = this.unitNames().get(unitId);
    return unit ? `${formatQuantity(value)} ${unit}` : formatQuantity(value);
  }
}
