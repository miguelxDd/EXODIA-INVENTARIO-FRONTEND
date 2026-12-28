import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Observable, Subject, catchError, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { AUTHOR_UI, EXISTENCIAS_UI, INVENTARIO_UI, SCOPE_TYPE_LABELS } from '@core/constants';
import { ExpiryLight, ScanScopeVerdict, ScopePaging, ScopeSheet, ScopeType } from '@core/models';
import { ExistenciasService, ScanHandlerService, ScanScopeService, UnidadService, WarehouseCacheService } from '@core/services';
import { PathSegment } from '@core/utils/location-path';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { DocumentRefComponent } from '@shared/components/document-ref/document-ref.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { LocationPathComponent } from '@shared/components/location-path/location-path.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { EXPIRY_SEVERITY, childTitle, parseScope, scopePath, scopeTitle } from './scope-view';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';

const PRODUCT_PAGE_SIZE = 20;
const CONTAINER_PAGE_SIZE = 20;

type Selection = { readonly tipo: ScopeType; readonly id: number };

const expiry = (light: ExpiryLight) => ({ expiryLabel: EXISTENCIAS_UI.EXPIRY_LABELS[light], expirySeverity: EXPIRY_SEVERITY[light] });

@Component({
  selector: 'app-existencias-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DayTimePipe,
    UsuarioNombreComponent,
    DatePipe, DecimalPipe, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, PaginatorModule,
    ProgressSpinnerModule, SelectModule, TableModule, TagModule, DocumentRefComponent, FormSectionComponent, LocationLabelComponent,
    LocationPathComponent, ProductoLabelComponent, ScanScopeBarComponent, ScanInputDirective,
  ],
  templateUrl: './existencias-page.component.html',
  styleUrl: './existencias-page.component.scss',
})
export class ExistenciasPageComponent {
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly existencias = inject(ExistenciasService);
  private readonly unidades = inject(UnidadService);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly scanHandler = inject(ScanHandlerService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = EXISTENCIAS_UI;
  readonly common = INVENTARIO_UI.COMMON;
  readonly typeLabels = SCOPE_TYPE_LABELS;
  readonly countHere = INVENTARIO_UI.CONTEOS.COUNT_HERE;
  readonly productPageSize = PRODUCT_PAGE_SIZE;
  readonly containerPageSize = CONTAINER_PAGE_SIZE;

  readonly bodegaControl = new FormControl<number | null>(null);
  readonly codeControl = new FormControl('', { nonNullable: true });

  readonly selection = signal<Selection | null>(null);
  readonly sheet = signal<ScopeSheet | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly productPage = signal(0);
  readonly containerPage = signal(0);
  private readonly unitNames = signal<ReadonlyMap<number, string>>(new Map());
  private readonly requests = new Subject<void>();

  readonly path = computed(() => {
    const sheet = this.sheet();
    return sheet ? scopePath(sheet.alcance) : [];
  });
  readonly title = computed(() => {
    const sheet = this.sheet();
    return sheet ? scopeTitle(sheet.alcance) : EXISTENCIAS_UI.TITLE;
  });
  readonly children = computed(() => (this.sheet()?.hijos ?? []).map(child => ({
    ...child, title: childTitle(child), counts: EXISTENCIAS_UI.CHILD_COUNTS(child.productos, child.contenedores),
  })));
  readonly expiryCounts = computed(() => Object.entries(this.sheet()?.totales.vencimientos ?? {})
    .filter(([light, count]) => light !== 'SIN_VENCIMIENTO' && count > 0)
    .map(([light, count]) => ({ light, count, ...expiry(light as ExpiryLight) })));
  readonly products = computed(() => (this.sheet()?.productos.contenido ?? []).map(p => ({
    ...p,
    ...expiry(p.semaforo),
    lotes: p.lotes.map(lot => ({ ...lot, ...expiry(lot.semaforo) })),
  })));
  readonly containers = computed(() => {
    const units = new Map([...this.unitNames(), ...(this.sheet()?.productos.contenido ?? []).map(p => [p.unidadId, p.unidad] as const)]);
    return (this.sheet()?.contenedores.contenido ?? []).map(c => ({ ...c, ...expiry(c.semaforo), unit: units.get(c.unidadId) ?? '' }));
  });
  readonly movements = computed(() => (this.sheet()?.ultimosMovimientos ?? []).map(m => ({
    ...m, typeLabel: INVENTARIO_UI.KARDEX.TYPE_LABELS[m.tipo] ?? m.tipo,
  })));
  readonly empty = computed(() => {
    const totals = this.sheet()?.totales;
    return !!totals && totals.contenedores === 0 && totals.enTransito === 0;
  });

  constructor() {
    this.warehouses.loadBodegas();
    this.unidades.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.unitNames.set(new Map(list.map(u => [u.id, u.codigo]))),
      // Product rows carry their own unit; only container quantities lose it.
      error: () => undefined,
    });

    this.requests.pipe(
      switchMap(() => this.fetch()),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();

    this.route.queryParamMap.pipe(
      map(params => parseScope(params.get('tipo'), params.get('id'))),
      distinctUntilChanged((a, b) => a?.tipo === b?.tipo && a?.id === b?.id),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(selection => {
      this.productPage.set(0);
      this.containerPage.set(0);
      this.sheet.set(null);
      this.selection.set(selection);
      if (!selection) this.bodegaControl.setValue(null, { emitEvent: false });
      this.requests.next();
    });

    this.bodegaControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      if (id != null) this.open({ tipo: 'BODEGA', id });
    });

    this.scanScopes.bind({ handle: code => this.onScan(code) });
  }

  open(selection: Selection): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tipo: selection.tipo, id: selection.id } });
  }

  openSegment(segment: PathSegment): void {
    if (segment.id !== null) this.open({ tipo: segment.type, id: segment.id });
  }

  searchCode(code: string = this.codeControl.value): void {
    const value = code.trim();
    if (value) this.scanHandler.handle(value);
    this.codeControl.setValue('');
  }

  retry(): void {
    this.requests.next();
  }

  onProductPage(event: PaginatorState): void {
    this.productPage.set(event.page ?? 0);
    this.requests.next();
  }

  onContainerPage(event: PaginatorState): void {
    this.containerPage.set(event.page ?? 0);
    this.requests.next();
  }

  private fetch(): Observable<unknown> {
    const selection = this.selection();
    this.error.set(null);
    this.loading.set(selection !== null);
    if (!selection) return of(null);
    return this.existencias.scope(selection, this.paging()).pipe(
      tap(sheet => {
        this.sheet.set(sheet);
        this.loading.set(false);
        this.bodegaControl.setValue(sheet.alcance.bodegaId ?? null, { emitEvent: false });
      }),
      catchError((err: { status?: number }) => {
        this.sheet.set(null);
        this.loading.set(false);
        this.error.set(err.status === 404 ? EXISTENCIAS_UI.NOT_FOUND
          : inventarioErrorMessage(err, err.status === 400 ? EXISTENCIAS_UI.INVALID : EXISTENCIAS_UI.ERROR));
        return of(null);
      }),
    );
  }

  private paging(): ScopePaging {
    return { page: this.containerPage(), size: CONTAINER_PAGE_SIZE, productPage: this.productPage(), productSize: PRODUCT_PAGE_SIZE };
  }

  // Documents (400) and unknown codes (404, maybe a product barcode) go on to the global resolution.
  private onScan(code: string): Observable<ScanScopeVerdict> {
    return this.existencias.scope({ codigo: code.trim() }, { page: 0, size: 1, productPage: 0, productSize: 1 }).pipe(
      tap(sheet => {
        this.scanScopes.notify('success', EXISTENCIAS_UI.SCAN_OPENED(scopeTitle(sheet.alcance)));
        this.open({ tipo: sheet.alcance.tipo, id: sheet.alcance.id });
      }),
      map((): ScanScopeVerdict => 'handled'),
      catchError((err: { status?: number }) => {
        if (err.status === 404) this.scanScopes.notify('warn', EXISTENCIAS_UI.SCAN_FOREIGN(code));
        if (err.status === 400 || err.status === 404) return of<ScanScopeVerdict>('pass');
        this.scanScopes.notify('error', inventarioErrorMessage(err, EXISTENCIAS_UI.SCAN_FAILED));
        return of<ScanScopeVerdict>('handled');
      }),
    );
  }
}
