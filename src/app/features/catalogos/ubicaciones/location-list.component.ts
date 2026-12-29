import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { Observable, Subject, catchError, map, of, switchMap } from 'rxjs';
import { LOCATIONS_UI } from '@core/constants';
import { PaginaResponse, ScanScopeVerdict, UbicacionResponse } from '@core/models';
import { UbicacionService, WarehouseCacheService, WarehouseSetupService, typeOptions } from '@core/services';
import { InventoryScanService } from '@core/services/scan/inventory-scan.service';
import { ScanScopeService } from '@core/services/scan/scan-scope.service';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { routeText } from '@core/utils/location-path';
import { replacedLabelText } from '@core/utils/replaced-label';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { RequiereDirective, RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

const UI = LOCATIONS_UI.LIST;
const PAGE_SIZE = 20;

@Component({
  selector: 'app-location-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDirective, RequiereDeshabilitarDirective, 
    ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, PaginatorModule, ProgressSpinnerModule, SelectModule,
    TagModule, ScanInputDirective,
  ],
  templateUrl: './location-list.component.html',
  styleUrl: './location-list.component.scss',
})
export class LocationListComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(UbicacionService);
  private readonly setup = inject(WarehouseSetupService);
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly scanner = inject(InventoryScanService);
  private readonly scanScopes = inject(ScanScopeService);

  readonly bodegaId = input.required<number>();
  /** A location asked for by link, shown alone. */
  readonly focusId = input<number | null>(null);
  readonly active = input(true);
  readonly refreshToken = input(0);

  readonly edit = output<UbicacionResponse>();
  readonly label = output<UbicacionResponse>();
  readonly replace = output<UbicacionResponse>();
  readonly deactivate = output<UbicacionResponse>();
  /** A label of another warehouse or of a structure node was read. */
  readonly openWarehouse = output<{ bodegaId: number; ubicacionId: number }>();
  readonly openNode = output<{ bodegaId: number | null; nodeId: number }>();

  readonly ui = UI;
  readonly pageSize = PAGE_SIZE;
  readonly filters = new FormGroup({
    texto: new FormControl('', { nonNullable: true }),
    tipoUbicacion: new FormControl<string | null>(null),
    tipoZona: new FormControl<string | null>(null),
  });

  readonly page = signal<PaginaResponse<UbicacionResponse> | null>(null);
  readonly pageIndex = signal(0);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly scanMessage = signal<{ severity: 'info' | 'warn' | 'error'; text: string } | null>(null);
  readonly focused = signal<{ location: UbicacionResponse; message: string } | null>(null);
  private readonly loads = new Subject<void>();

  readonly zoneOptions = computed(() => typeOptions(this.setup.setup()?.tiposZona, this.filters.controls.tipoZona.value, name => name));
  readonly typeOptions = computed(() => typeOptions(this.setup.setup()?.tiposUbicacion, this.filters.controls.tipoUbicacion.value, name => name));
  readonly filtered = signal(false);
  readonly total = computed(() => this.page()?.totalElementos ?? 0);
  readonly rows = computed(() => {
    const focused = this.focused();
    const items = focused ? [focused.location] : this.page()?.contenido ?? [];
    return items.map(location => this.row(location));
  });

  constructor() {
    this.setup.ensure();
    this.loads.pipe(
      switchMap(() => {
        this.loading.set(true);
        this.error.set(null);
        const { texto, tipoUbicacion, tipoZona } = this.filters.getRawValue();
        this.filtered.set(!!texto.trim() || !!tipoUbicacion || !!tipoZona);
        return this.service.buscar({
          bodegaId: this.bodegaId(), texto: texto.trim() || undefined, tipoUbicacion: tipoUbicacion ?? undefined,
          tipoZona: tipoZona ?? undefined, page: this.pageIndex(), size: PAGE_SIZE,
        }).pipe(catchError((err: unknown) => {
          this.error.set(codedErrorMessage(err, UI.LOAD_ERROR));
          return of(null);
        }));
      }),
      takeUntilDestroyed(),
    ).subscribe(page => {
      this.loading.set(false);
      this.page.set(page);
    });

    effect(() => {
      this.bodegaId();
      untracked(() => {
        this.filters.reset();
        this.focused.set(null);
        this.scanMessage.set(null);
        this.page.set(null);
        this.warehouses.loadBodegas();
        this.warehouses.ensureTrees([this.bodegaId()], true);
        this.search();
      });
    });
    effect(() => {
      const token = this.refreshToken();
      if (token) untracked(() => {
        this.warehouses.ensureTrees([this.bodegaId()], true);
        this.reload();
      });
    });
    effect(() => {
      const id = this.focusId();
      if (id != null) untracked(() => this.focus(id, UI.SHOWING_LINKED));
    });
    this.scanScopes.bind({ handle: code => this.read(code) }, () => this.active());
  }

  search(): void {
    this.pageIndex.set(0);
    this.focused.set(null);
    this.loads.next();
  }

  reload(): void {
    const focused = this.focused();
    if (focused) this.focus(focused.location.id, UI.SHOWING_LINKED);
    this.loads.next();
  }

  clear(): void {
    this.filters.reset();
    this.search();
  }

  changePage(event: PaginatorState): void {
    this.pageIndex.set(event.page ?? 0);
    this.loads.next();
  }

  // The scanner also types into the search box; a code that is not a label stays there as a text search.
  scanned(code: string): void {
    this.read(code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(verdict => {
      if (verdict === 'pass') {
        this.filters.controls.texto.setValue(code);
        this.search();
      }
    });
  }

  private read(code: string): Observable<ScanScopeVerdict> {
    this.scanMessage.set(null);
    return this.scanner.read(code).pipe(
      map((reading): ScanScopeVerdict => {
        if (reading.tipo === 'UBICACION') {
          this.filters.controls.texto.setValue('');
          if (reading.bodegaId != null && reading.bodegaId !== this.bodegaId()) {
            this.openWarehouse.emit({ bodegaId: reading.bodegaId, ubicacionId: reading.id });
          } else {
            this.focus(reading.id, UI.SHOWING_SCANNED);
          }
          return 'handled';
        }
        if (reading.tipo === 'ZONA' || reading.tipo === 'PASILLO' || reading.tipo === 'ESTANTE' || reading.tipo === 'NIVEL') {
          this.openNode.emit({ bodegaId: reading.bodegaId ?? null, nodeId: reading.id });
          return 'handled';
        }
        return 'pass';
      }),
      catchError((err: unknown) => {
        const replaced = replacedLabelText(err);
        if (replaced) this.scanMessage.set({ severity: 'warn', text: replaced });
        return of<ScanScopeVerdict>(replaced ? 'handled' : 'pass');
      }),
    );
  }

  private focus(id: number, message: (code: string) => string): void {
    this.service.obtenerPorId(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: location => this.focused.set({ location, message: message(location.codigo) }),
      error: () => this.scanMessage.set({ severity: 'warn', text: UI.FOCUS_ERROR }),
    });
  }

  private row(location: UbicacionResponse) {
    return {
      location,
      name: location.nombre && location.nombre !== location.codigo ? location.nombre : null,
      // Without the warehouse, which is already chosen.
      route: routeText(this.warehouses.pathOfLocation(location), location.ruta) || UI.NO_ROUTE,
      type: location.tipoUbicacion && location.tipoUbicacion !== 'GENERAL' ? this.setup.typeName(location.tipoUbicacion) : null,
      zone: location.tipoZona ? this.setup.zoneName(location.tipoZona) : null,
      capacity: location.maximoContenedores ? UI.MAX_CONTAINERS(location.maximoContenedores) : null,
      aria: {
        edit: UI.ACTION_ARIA(UI.EDIT, location.codigo),
        print: UI.ACTION_ARIA(UI.PRINT, location.codigo),
        replace: UI.ACTION_ARIA(UI.REPLACE, location.codigo),
        stock: UI.ACTION_ARIA(UI.STOCK, location.codigo),
        deactivate: UI.ACTION_ARIA(UI.DEACTIVATE, location.codigo),
      },
    };
  }
}
