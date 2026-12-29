import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import { ESTRUCTURA_UI, LOCATIONS_UI, STRUCTURE_TYPE_LABELS, STRUCTURE_TYPE_SEVERITY } from '@core/constants';
import { NodoDetalleResponse, NodoResponse, ScopeSheet, UbicacionResponse } from '@core/models';
import { ExistenciasService, StructureService, WarehouseCacheService } from '@core/services';
import { PathSegment, bodegaSegment, nodeSegment } from '@core/utils/location-path';
import { LocationPathComponent } from '@shared/components/location-path/location-path.component';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { allowedChildTypes } from '@core/utils/structure-hierarchy';
import { nodeIdentity, relativeRoute, stockByLocation } from './node-view';
import { RequiereDirective, RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

const UI = ESTRUCTURA_UI.DETAIL;
const STOCK_PAGING = { page: 0, size: 200, productPage: 0, productSize: 1 } as const;

@Component({
  selector: 'app-structure-node-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDirective, RequiereDeshabilitarDirective, 
    RouterLink, FormsModule, ButtonModule, LocationPathComponent, CheckboxModule, MessageModule,
    ProgressSpinnerModule, SkeletonModule, TableModule, TagModule,
  ],
  templateUrl: './structure-node-detail.component.html',
  styleUrl: './structure-node-detail.component.scss',
})
export class StructureNodeDetailComponent {
  private readonly structure = inject(StructureService);
  private readonly existencias = inject(ExistenciasService);
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly destroyRef = inject(DestroyRef);

  readonly nodeId = input.required<number>();
  // Bump to refetch after a change made elsewhere.
  readonly refreshToken = input(0);

  readonly select = output<number>();
  readonly addChild = output<NodoResponse>();
  readonly addLocation = output<NodoResponse>();
  readonly edit = output<NodoResponse>();
  readonly deactivate = output<NodoResponse>();
  readonly label = output<NodoResponse>();
  readonly batchLabels = output<NodoResponse>();
  readonly locationLabel = output<UbicacionResponse>();
  readonly editLocation = output<UbicacionResponse>();
  readonly replaceLabel = output<NodoResponse>();
  readonly replaceLocation = output<UbicacionResponse>();
  readonly clearSelection = output<void>();

  readonly ui = UI;
  readonly retryLabel = ESTRUCTURA_UI.RETRY;
  readonly inactiveLabel = ESTRUCTURA_UI.INACTIVE;
  readonly batchLabel = ESTRUCTURA_UI.LABELS_BATCH;
  readonly locationUi = LOCATIONS_UI.LIST;

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly detail = signal<NodoDetalleResponse | null>(null);
  readonly descendants = signal(true);
  readonly locations = signal<UbicacionResponse[]>([]);
  readonly locationsLoading = signal(false);
  readonly locationsError = signal<string | null>(null);
  private readonly retry = signal(0);

  readonly typeLabel = computed(() => STRUCTURE_TYPE_LABELS[this.detail()?.nodo.tipo ?? 'ZONA']);
  readonly typeSeverity = computed(() => STRUCTURE_TYPE_SEVERITY[this.detail()?.nodo.tipo ?? 'ZONA']);
  readonly canAddChild = computed(() => {
    const node = this.detail()?.nodo;
    return !!node && node.activo && allowedChildTypes(node.tipo).length > 0;
  });
  readonly identity = computed(() => {
    const node = this.detail()?.nodo;
    return node ? nodeIdentity(node) : null;
  });
  // Undefined while loading, null when the stock of the node could not be read.
  readonly sheet = signal<ScopeSheet | null | undefined>(undefined);
  readonly children = computed(() => (this.detail()?.hijos ?? []).map(child => {
    const stock = this.sheet()?.hijos.find(h => h.tipo === child.tipo && h.id === child.id);
    return { id: child.id, ...nodeIdentity(child), counts: stock ? UI.CHILD_COUNTS(stock.productos, stock.contenedores) : null };
  }));
  readonly rows = computed(() => {
    const node = this.detail()?.nodo;
    if (!node) return [];
    const sheet = this.sheet();
    const stock = sheet ? stockByLocation(sheet) : null;
    return this.locations().map(location => ({
      location,
      route: relativeRoute(location, this.warehouses.pathOfLocation(location), node),
      name: location.nombre && location.nombre !== location.codigo ? location.nombre : null,
      editAria: LOCATIONS_UI.LIST.ACTION_ARIA(LOCATIONS_UI.LIST.EDIT, location.codigo),
      replaceAria: LOCATIONS_UI.LIST.ACTION_ARIA(LOCATIONS_UI.LIST.REPLACE, location.codigo),
      stock: stock ? (stock.get(location.id) ?? { containers: 0, products: 0 }) : null,
    }));
  });
  readonly path = computed<PathSegment[]>(() => {
    const detail = this.detail();
    if (!detail) return [];
    const bodega = this.warehouses.bodegaById().get(detail.nodo.bodegaId);
    return [...(bodega ? [bodegaSegment(bodega)] : []), ...detail.cadena.map(nodeSegment)];
  });

  openSegment(segment: PathSegment): void {
    if (segment.type === 'BODEGA') this.clearSelection.emit();
    else if (segment.id !== null) this.select.emit(segment.id);
  }

  constructor() {
    this.warehouses.loadBodegas();
    toObservable(this.detail).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(detail => {
      if (detail) this.warehouses.ensureTrees([detail.nodo.bodegaId]);
    });

    combineLatest([toObservable(this.nodeId), toObservable(this.refreshToken), toObservable(this.retry)]).pipe(
      tap(() => { this.loading.set(true); this.error.set(null); }),
      switchMap(([id]) => this.structure.detail(id).pipe(
        catchError((err: unknown) => { this.error.set(codedErrorMessage(err, UI.LOAD_ERROR)); return of(null); }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(detail => { this.detail.set(detail); this.loading.set(false); });

    combineLatest([toObservable(this.detail), toObservable(this.refreshToken)]).pipe(
      tap(() => this.sheet.set(undefined)),
      switchMap(([detail]) => detail
        ? this.existencias.scope({ tipo: detail.nodo.tipo, id: detail.nodo.id }, STOCK_PAGING).pipe(catchError(() => of(null)))
        : of(undefined)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(sheet => this.sheet.set(sheet));

    combineLatest([toObservable(this.nodeId), toObservable(this.refreshToken), toObservable(this.descendants), toObservable(this.retry)]).pipe(
      tap(() => { this.locationsLoading.set(true); this.locationsError.set(null); }),
      switchMap(([id, , descendants]) => this.structure.locations(id, descendants).pipe(
        catchError((err: unknown) => { this.locationsError.set(codedErrorMessage(err, UI.LOCATIONS_ERROR)); return of([]); }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(list => { this.locations.set(list); this.locationsLoading.set(false); });
  }

  reload(): void { this.retry.update(n => n + 1); }

  setDescendants(value: boolean): void { this.descendants.set(value); }
}
