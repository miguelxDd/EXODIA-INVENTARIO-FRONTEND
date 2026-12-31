import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { EMPTY, catchError, combineLatest, forkJoin, map, of, startWith, switchMap } from 'rxjs';
import { APARTADO_ESTADO_LABELS, APARTADO_ESTADO_SEVERITY, VENTAS_UI } from '@core/constants';
import { InventarioVenta, Venta } from '@core/models';
import { EquivalenciaCacheService, VentaService, UbicacionService, WarehouseCacheService } from '@core/services';
import { quantityText } from '@core/utils/unidad-opcion';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { LocationPathComponent } from '@shared/components/location-path/location-path.component';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { longDateTime } from './venta-utils';

@Component({
  selector: 'app-venta-inventario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonModule, MessageModule, ProgressSpinnerModule, TagModule, BodegaLabelComponent, LocationLabelComponent, LocationPathComponent,
    ProductoLabelComponent, IsoDatePipe,
  ],
  template: `
    <section class="surface-panel" aria-labelledby="ve-det-inventario">
      <h2 id="ve-det-inventario">{{ ui.TITLE }}</h2>
      @if (loading()) {
        <div class="loading" role="status">
          <p-progressSpinner strokeWidth="4" [style]="{ width: '1.5rem', height: '1.5rem' }" /><span>{{ ui.LOADING }}</span>
        </div>
      } @else if (failed()) {
        <div class="stack" role="alert">
          <p-message severity="error" [text]="ui.LOAD_ERROR" />
          <div><p-button [label]="retry" icon="pi pi-refresh" severity="secondary" (onClick)="reload()" /></div>
        </div>
      } @else if (data(); as d) {
        <div class="stack">
          @for (notice of d.avisos; track notice) { <p-message severity="info" [text]="notice" role="status" /> }
          @if (d.avisos.length) {
            <div><p-button [label]="retry" icon="pi pi-refresh" severity="secondary" [outlined]="true" (onClick)="reload()" /></div>
          }

          @if (d.reservas; as reservations) {
            @if (reservations.length || !issued()) {
              <h3>{{ ui.RESERVATIONS }}</h3>
              @if (reservations.length) {
                <ul class="cards">
                  @for (item of reservations; track $index) {
                    <li>
                      <div class="head">
                        @if (item.sku) { <strong>{{ item.sku }} · {{ item.nombre }}</strong> }
                        @else { <app-producto-label [id]="item.productoId" /> }
                        <p-tag [value]="stateLabels[item.estado]" [severity]="stateSeverity[item.estado]" />
                      </div>
                      <span>{{ ui.QUANTITY }}: {{ quantity(item.cantidad, item.productoId) }}</span>
                      @if (item.codigoContenedor) { <span class="muted">{{ lotUi.CONTAINER(item.codigoContenedor) }}</span> }
                      @if (item.estado === 'PARCIAL') { <span class="muted">{{ ui.PENDING(quantity(item.pendiente, item.productoId)) }}</span> }
                      @if (item.venceEn && (item.estado === 'PENDIENTE' || item.estado === 'PARCIAL')) {
                        <span class="muted">{{ ui.EXPIRES_AT(dateTime(item.venceEn)) }}</span>
                      }
                    </li>
                  }
                </ul>
              } @else {
                <p class="muted">{{ ui.RESERVATIONS_EMPTY }}</p>
              }
            }
          }

          @if (issued() && issuedLines(); as lines) {
            <h3>{{ ui.ISSUED }}</h3>
            @if (lines.length) {
              <ul class="cards">
                @for (line of lines; track $index) {
                  <li>
                    <div class="head">
                      @if (line.sku) { <strong>{{ line.sku }} · {{ line.nombre }}</strong> }
                      @else { <app-producto-label [id]="line.productoId" /> }
                      <span>{{ quantityText(line.cantidad, line.unidadNombre) }}</span>
                    </div>
                    <ul class="containers">
                      @for (part of line.contenedores; track part.codigo) {
                        <li>
                          <span>{{ part.numeroLote ? lotUi.LOT(part.numeroLote) : lotUi.NO_LOT }} · {{ quantityText(part.cantidad, line.unidadNombre) }}</span>
                          <span class="muted">{{ lotUi.CONTAINER(part.codigo) }}
                            @if (part.fechaVencimiento) { · {{ lotUi.EXPIRES(part.fechaVencimiento | isoDate) }} }
                          </span>
                          @if (part.path.length) {
                            <div class="location">
                              <span class="muted">{{ ui.LOCATION }}:</span>
                              <app-location-path [segments]="part.path" [code]="part.ubicacion" [compact]="true" />
                            </div>
                          } @else if (part.ubicacion; as code) {
                            <div class="location">
                              <span class="muted">{{ ui.LOCATION }}:</span>
                              @if (locationIds().get(code); as locationId) {
                                <app-location-label [bodegaId]="sale().bodegaId" [ubicacionId]="locationId" />
                              } @else {
                                <app-bodega-label [id]="sale().bodegaId" />
                                <small class="muted">{{ ui.LOCATION_CODE(code) }}</small>
                              }
                            </div>
                          }
                        </li>
                      }
                    </ul>
                  </li>
                }
              </ul>
            } @else {
              <p class="muted">{{ ui.ISSUED_EMPTY }}</p>
            }
          }
        </div>
      }
    </section>
  `,
  styles: `
    h2 { margin: 0 0 0.75rem; font-size: 1.15rem; }
    h3 { margin: 0; font-size: 1rem; }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .loading { display: flex; align-items: center; gap: 0.75rem; }
    .muted { color: var(--p-text-muted-color); }
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(20rem, 100%), 1fr)); gap: 0.75rem; margin: 0; padding: 0; list-style: none; }
    .cards > li { display: flex; flex-direction: column; gap: 0.35rem; padding: 0.75rem; min-width: 0; overflow-wrap: anywhere;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); }
    .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; }
    .containers { display: flex; flex-direction: column; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
    .containers > li { display: flex; flex-direction: column; gap: 0.2rem; border-top: 1px solid var(--p-content-border-color); padding-top: 0.5rem; }
    .location { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
  `,
})
export class VentaInventarioComponent {
  private readonly ventas = inject(VentaService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly ubicaciones = inject(UbicacionService);
  private readonly units = inject(EquivalenciaCacheService);

  readonly sale = input.required<Venta>();

  protected readonly ui = VENTAS_UI.INVENTORY;
  protected readonly lotUi = VENTAS_UI.LOTS;
  protected readonly retry = VENTAS_UI.COMMON.RETRY;
  protected readonly stateLabels = APARTADO_ESTADO_LABELS;
  protected readonly stateSeverity = APARTADO_ESTADO_SEVERITY;
  protected readonly quantityText = quantityText;
  protected readonly dateTime = longDateTime;

  private readonly attempt = signal(0);
  readonly data = signal<InventarioVenta | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly issued = computed(() => ['DESPACHADA', 'FACTURADA'].includes(this.sale().estado));
  readonly issuedLines = computed(() => this.data()?.salida?.map(line => ({
    ...line,
    contenedores: line.contenedores.map(part => ({
      ...part,
      path: (part.ubicacionRuta ?? []).map(t => ({ type: t.tipo, id: null, code: t.codigo, name: t.nombre })),
    })),
  })) ?? null);
  // Without a named route, the path needs the location record behind the printed code.
  readonly locationIds = signal<ReadonlyMap<string, number>>(new Map());

  constructor() {
    combineLatest([toObservable(this.sale), toObservable(this.attempt)]).pipe(
      switchMap(([sale]) => this.ventas.inventario(sale.id).pipe(
        map(data => ({ data, loading: false, failed: false })),
        catchError(() => of({ data: null, loading: false, failed: true })),
        startWith({ data: null, loading: true, failed: false }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(state => {
      this.data.set(state.data);
      this.loading.set(state.loading);
      this.failed.set(state.failed);
      this.units.ensure(state.data?.reservas?.map(r => r.productoId) ?? []);
    });
    combineLatest([toObservable(this.sale), toObservable(this.issuedLines)]).pipe(
      switchMap(([sale, lines]) => {
        const codes = [...new Set((lines ?? []).flatMap(l => l.contenedores)
          .filter(p => p.ubicacion && !p.path.length).map(p => p.ubicacion!))];
        if (!codes.length) return EMPTY;
        this.warehouses.loadBodegas();
        return forkJoin(codes.map(code => this.ubicaciones.buscar({ bodegaId: sale.bodegaId, texto: code, page: 0, size: 20 }).pipe(
          map(page => page.contenido.find(u => u.codigo === code)),
          catchError(() => of(undefined)),
        )));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(found => {
      const locations = found.filter(u => u !== undefined);
      this.warehouses.rememberLocations(locations);
      this.locationIds.set(new Map(locations.map(u => [u.codigo, u.id])));
    });
  }

  reload(): void { this.attempt.update(n => n + 1); }

  protected quantity(value: number, productoId: number): string {
    return quantityText(value, this.units.baseName(productoId));
  }
}
