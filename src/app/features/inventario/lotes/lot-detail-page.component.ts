import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { FormsModule } from '@angular/forms';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Observable, Subject, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { AUTHOR_UI, ALMACENES_UI, EXISTENCIAS_LOTE_UI, INVENTARIO_UI, MOVEMENT_UI } from '@core/constants';
import { LabelSource, LotContainer, LotStockPage, LotTrace, PaginaResponse } from '@core/models';
import { EtiquetaService, ExistenciasLoteService, LoteService, UnidadService, WarehouseCacheService } from '@core/services';
import { PathSegment } from '@core/utils/location-path';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { DocumentRefComponent } from '@shared/components/document-ref/document-ref.component';
import { LabelPreviewDialogComponent } from '@shared/components/label-preview-dialog/label-preview-dialog.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { LocationPathComponent } from '@shared/components/location-path/location-path.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { BulkLot, BulkMoveDialogComponent } from '../movimientos/bulk-move-dialog.component';
import { daysText, lotStateTag } from './lot-view';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { RequiereDirective, RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

const CONTAINER_PAGE_SIZE = 20;
const MOVEMENT_PAGE_SIZE = 20;

@Component({
  selector: 'app-lot-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDirective, RequiereDeshabilitarDirective, DayTimePipe,
    UsuarioNombreComponent,
    DatePipe, DecimalPipe, RouterLink, ButtonModule, MessageModule, PaginatorModule, ProgressSpinnerModule, TableModule,
    TagModule, DocumentRefComponent, FormSectionComponent, LocationPathComponent, ProductoLabelComponent, TerceroLabelComponent,
    LabelPreviewDialogComponent, BulkMoveDialogComponent, CheckboxModule, DialogModule, SelectModule, FormsModule,
  ],
  templateUrl: './lot-detail-page.component.html',
  styleUrl: './lot-detail-page.component.scss',
})
export class LotDetailPageComponent {
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  private readonly stock = inject(ExistenciasLoteService);

  private readonly etiquetas = inject(EtiquetaService);

  readonly labelUi = INVENTARIO_UI.LABELS;
  readonly moveUi = MOVEMENT_UI;
  readonly moving = signal<BulkLot | null>(null);
  readonly notice = signal<string | null>(null);
  readonly labelVisible = signal(false);
  readonly labelTitle = signal('');
  readonly labelSource = signal<LabelSource | null>(null);
  readonly ui = EXISTENCIAS_LOTE_UI;
  readonly common = INVENTARIO_UI.COMMON;
  readonly containerPageSize = CONTAINER_PAGE_SIZE;
  readonly movementPageSize = MOVEMENT_PAGE_SIZE;

  readonly trace = signal<LotTrace | null>(null);
  readonly balance = signal<LotStockPage | null>(null);
  // The trace does not carry the author of the lot.
  readonly record = signal<{ creadoPor?: number | null } | 'failed' | null>(null);
  readonly author = computed(() => {
    const record = this.record();
    return record === null || record === 'failed' ? record : { id: record.creadoPor };
  });
  readonly containers = signal<PaginaResponse<LotContainer> | null>(null);
  readonly error = signal<string | null>(null);
  readonly containersError = signal(false);
  readonly containerPage = signal(0);
  readonly movementPage = signal(0);
  private readonly unitNames = signal<ReadonlyMap<number, string>>(new Map());
  private readonly loads = new Subject<void>();
  private readonly containerLoads = new Subject<void>();
  private loteId = 0;
  private readonly lots = inject(LoteService);
  readonly warehouses = inject(WarehouseCacheService);
  readonly warehouseFilter = signal<number | null>(null);
  readonly includeEmpty = signal(false);
  readonly stateOptions = [...ALMACENES_UI.LOTES.STATUS_OPTIONS];
  readonly savingState = signal(false);
  readonly stateError = signal<string | null>(null);
  stateDialog = false;
  newState = 'ACTIVO';

  readonly balanceRows = computed(() => (this.balance()?.lotes.contenido ?? []).map(row => ({
    ...row, ...lotStateTag(row.estado), days: daysText(row.diasParaVencer),
  })));
  readonly headerState = computed(() => this.balanceRows()[0] ?? null);
  readonly containerRows = computed(() => (this.containers()?.contenido ?? []).map(container => ({
    ...container,
    path: container.ruta.map((s): PathSegment => ({ type: s.tipo, id: s.id, code: s.codigo, name: s.nombre })),
  })));
  readonly origins = computed(() => (this.trace()?.origen ?? []).map(o => ({ ...o, unit: this.unitNames().get(o.unidadId) ?? '' })));
  readonly movements = computed(() => (this.trace()?.movimientos.contenido ?? []).map(m => ({
    ...m, typeLabel: INVENTARIO_UI.KARDEX.TYPE_LABELS[m.tipo] ?? m.tipo,
  })));

  constructor() {
    this.warehouses.loadBodegas();
    inject(UnidadService).listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.unitNames.set(new Map(list.map(u => [u.id, u.nombre]))),
      // Only the received quantities lose their unit name.
      error: () => undefined,
    });
    this.loads.pipe(switchMap(() => this.fetch()), takeUntilDestroyed(this.destroyRef)).subscribe();
    this.containerLoads.pipe(switchMap(() => this.fetchContainers()), takeUntilDestroyed(this.destroyRef)).subscribe();
    inject(ActivatedRoute).paramMap.pipe(
      map(params => Number(params.get('id'))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(id => {
      this.loteId = id;
      this.notice.set(null);
      this.trace.set(null);
      this.record.set(null);
      this.containers.set(null);
      this.containerPage.set(0);
      this.movementPage.set(0);
      this.warehouseFilter.set(null);
      this.includeEmpty.set(false);
      this.reload();
    });
  }

  reload(): void {
    this.loads.next();
    this.containerLoads.next();
  }

  openLabel(lot: LotTrace['lote']): void {
    this.labelTitle.set(this.labelUi.LOT_TITLE(lot.numeroLote));
    this.labelSource.set(this.etiquetas.lote(lot.id, `lote-${lot.numeroLote}`, lot.productoId));
    this.labelVisible.set(true);
  }

  onMoved(total: number): void {
    this.moving.set(null);
    this.notice.set(MOVEMENT_UI.BULK_DONE(total));
    this.reload();
  }

  reloadContainers(): void {
    this.containerLoads.next();
  }

  onContainerPage(event: PaginatorState): void {
    this.containerPage.set(event.page ?? 0);
    this.containerLoads.next();
  }

  filterContainers(warehouseId: number | null): void {
    this.warehouseFilter.set(warehouseId ?? null);
    this.containerPage.set(0);
    this.containerLoads.next();
  }

  showEmpty(include: boolean): void {
    this.includeEmpty.set(include);
    this.containerPage.set(0);
    this.containerLoads.next();
  }

  openState(current: string): void {
    this.newState = this.stateOptions.some(option => option.value === current) ? current : 'ACTIVO';
    this.stateError.set(null);
    this.stateDialog = true;
  }

  saveState(): void {
    if (this.savingState()) return;
    this.savingState.set(true);
    this.stateError.set(null);
    this.lots.actualizarEstado(this.loteId, { estado: this.newState }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.savingState.set(false);
        this.stateDialog = false;
        this.notice.set(EXISTENCIAS_LOTE_UI.DETAIL.STATE_SAVED);
        this.reload();
      },
      error: (err: unknown) => {
        this.savingState.set(false);
        this.stateError.set(inventarioErrorMessage(err, EXISTENCIAS_LOTE_UI.DETAIL.STATE_ERROR));
      },
    });
  }

  onMovementPage(event: PaginatorState): void {
    this.movementPage.set(event.page ?? 0);
    this.loads.next();
  }

  private fetch(): Observable<unknown> {
    this.error.set(null);
    return forkJoin({
      trace: this.stock.trace(this.loteId, this.movementPage(), MOVEMENT_PAGE_SIZE),
      balance: this.stock.byLot({ loteId: this.loteId, incluirAgotados: true, tamanio: 100 }),
      record: this.lots.obtenerPorId(this.loteId).pipe(catchError(() => of('failed' as const))),
    }).pipe(
      tap(({ trace, balance, record }) => {
        this.record.set(record);
        this.trace.set(trace);
        this.balance.set(balance);
      }),
      catchError((err: { status?: number }) => {
        this.trace.set(null);
        this.error.set(err.status === 404 ? EXISTENCIAS_LOTE_UI.DETAIL.NOT_FOUND
          : inventarioErrorMessage(err, EXISTENCIAS_LOTE_UI.DETAIL.ERROR));
        return of(null);
      }),
    );
  }

  private fetchContainers(): Observable<unknown> {
    this.containersError.set(false);
    return this.stock.containers(this.loteId, this.containerPage(), CONTAINER_PAGE_SIZE, {
      bodegaId: this.warehouseFilter() ?? undefined, incluirAgotados: this.includeEmpty() || undefined,
    }).pipe(
      tap(page => this.containers.set(page)),
      catchError(() => {
        this.containers.set(null);
        this.containersError.set(true);
        return of(null);
      }),
    );
  }
}
