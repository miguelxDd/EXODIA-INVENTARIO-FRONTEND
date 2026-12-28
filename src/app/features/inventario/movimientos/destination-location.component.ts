// Uso: <app-destination-location [control]="form.controls.ubicacionId" [bodegaId]="bodegaId()" />
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { Observable, Subject, catchError, forkJoin, map, of, startWith, switchMap, timer } from 'rxjs';
import { INVENTARIO_UI, MOVEMENT_UI, REFERENCE_UI } from '@core/constants';
import { UbicacionResponse } from '@core/models';
import { UbicacionService, WarehouseCacheService } from '@core/services';
import { locationOptionLabel } from '@core/utils/location-path';
import { destinationsFor } from './movement-rules';

export interface DestinationFilter {
  readonly tipoZona?: string;
  readonly tipoUbicacion?: string;
}

const PAGE = 50;
const SEARCH_DELAY_MS = 300;
const ANY: readonly DestinationFilter[] = [{}];

@Component({
  selector: 'app-destination-location',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, MessageModule, SelectModule],
  template: `
    @if (failed()) {
      <p-message severity="error" [text]="warehouseUi.LOCATIONS_ERROR" />
      <p-button type="button" [label]="retryLabel" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="retry()" />
    } @else {
      <p-select [inputId]="inputId()" [formControl]="control()" [options]="options()" optionLabel="label" optionValue="id"
        [filter]="true" filterBy="match" [filterPlaceholder]="searchText" [resetFilterOnHide]="true" (onFilter)="search($event.filter)"
        (onShow)="open()" [showClear]="clearable()" appendTo="body" [loading]="loading()" [ariaLabel]="label()"
        [emptyMessage]="loading() ? loadingText : emptyText()" [emptyFilterMessage]="loading() ? loadingText : noMatchText"
        [placeholder]="bodegaId() == null ? needsWarehouse() : placeholder()" (onChange)="changed.emit()" [style]="{ width: '100%' }" />
      @if (more()) {
        <small class="field-hint" role="status">{{ moreText }}</small>
      } @else if (empty() && hint()) {
        <small class="field-hint" role="status">{{ emptyText() }}</small>
      }
    }
  `,
  styles: `:host { display: block; min-width: 0; }`,
})
export class DestinationLocationComponent {
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly ubicaciones = inject(UbicacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly control = input.required<FormControl<number | null>>();
  readonly bodegaId = input<number | null | undefined>(null);
  readonly excludedId = input<number | null | undefined>(null);
  readonly operativeOnly = input(false);
  // Each entry is one search; their results are joined.
  readonly filters = input<readonly DestinationFilter[]>(ANY);
  readonly inputId = input('move-destination');
  readonly label = input<string>(MOVEMENT_UI.DESTINATION);
  readonly placeholder = input<string>(MOVEMENT_UI.DESTINATION_PLACEHOLDER);
  readonly needsWarehouse = input<string>(MOVEMENT_UI.DESTINATION_NEEDS_ORIGIN);
  readonly emptyText = input<string>(MOVEMENT_UI.DESTINATION_EMPTY);
  readonly changed = output<void>();
  readonly hint = input(true);
  readonly clearable = input(true);

  protected readonly warehouseUi = INVENTARIO_UI.WAREHOUSE;
  protected readonly retryLabel = INVENTARIO_UI.COMMON.RETRY;
  protected readonly searchText = MOVEMENT_UI.DESTINATION_SEARCH;
  protected readonly loadingText = REFERENCE_UI.LOADING;
  protected readonly noMatchText = REFERENCE_UI.NO_MATCHES;
  protected readonly moreText = MOVEMENT_UI.DESTINATION_MORE(PAGE);

  private readonly queries = new Subject<string | null>();
  private readonly found = signal<readonly UbicacionResponse[] | null>(null);
  private readonly term = signal('');
  protected readonly more = signal(false);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  private readonly value = toSignal(toObservable(this.control).pipe(
    switchMap(control => control.valueChanges.pipe(startWith(control.value))),
  ));

  readonly options = computed(() => {
    const rows = destinationsFor(this.found() ?? [], this.excludedId(), this.operativeOnly());
    const id = this.value();
    const chosen = id == null || rows.some(u => u.id === id) ? undefined : this.warehouses.locationOf(id);
    const list = chosen && chosen.bodegaId === this.bodegaId() ? [chosen, ...rows] : rows;
    // The server already filtered: `match` keeps the dropdown from filtering the page again.
    const match = this.term();
    return list.map(u => {
      const label = locationOptionLabel(this.warehouses.pathOfLocation(u), u.codigo);
      return { id: u.id, label: u.activo === false ? `${label} ${REFERENCE_UI.INACTIVE_MARK}` : label, match };
    });
  });
  protected readonly empty = computed(() => this.found() !== null && !this.loading() && !this.term() && this.options().length === 0);

  constructor() {
    this.queries.pipe(
      switchMap(text => {
        if (text === null) return of(null);
        return timer(text ? SEARCH_DELAY_MS : 0).pipe(
          switchMap(() => this.page(text.trim())),
          catchError(() => {
            this.failed.set(true);
            return of(null);
          }),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(result => {
      this.loading.set(false);
      if (!result) return;
      this.found.set(result.rows);
      this.more.set(result.more);
    });

    effect(() => {
      const bodegaId = this.bodegaId();
      untracked(() => {
        this.queries.next(null);
        this.found.set(null);
        this.term.set('');
        this.more.set(false);
        this.failed.set(false);
        if (bodegaId == null) return;
        this.warehouses.loadBodegas();
        this.warehouses.ensureTrees([bodegaId]);
      });
    });
    effect(() => {
      const bodegaId = this.bodegaId();
      const ubicacionId = this.value();
      if (bodegaId != null && ubicacionId != null) untracked(() => this.warehouses.ensureLocations([{ bodegaId, ubicacionId }]));
    });
  }

  /** Selects a scanned location when this field would offer it. */
  choose(ubicacionId: number): Observable<boolean> {
    return this.ubicaciones.obtenerPorId(ubicacionId).pipe(
      map(location => {
        const allowed = location.bodegaId === this.bodegaId() && location.activo !== false
          && destinationsFor([location], this.excludedId(), this.operativeOnly()).length > 0
          && this.filters().some(f => (!f.tipoZona || location.tipoZona === f.tipoZona)
            && (!f.tipoUbicacion || location.tipoUbicacion === f.tipoUbicacion));
        if (!allowed) return false;
        this.warehouses.rememberLocations([location]);
        this.control().setValue(location.id);
        return true;
      }),
      takeUntilDestroyed(this.destroyRef),
    );
  }

  open(): void {
    this.search('');
  }

  search(text: string | null | undefined): void {
    if (this.bodegaId() == null) return;
    this.term.set(text ?? '');
    this.loading.set(true);
    this.queries.next(text ?? '');
  }

  protected retry(): void {
    this.failed.set(false);
    this.search('');
  }

  private page(texto: string) {
    const bodegaId = this.bodegaId()!;
    return forkJoin(this.filters().map(filter =>
      this.ubicaciones.buscar({ ...filter, bodegaId, texto: texto || undefined, page: 0, size: PAGE }))).pipe(
      map(pages => {
        const rows = [...new Map(pages.flatMap(p => p.contenido).map(u => [u.id, u])).values()];
        this.warehouses.rememberLocations(rows);
        return { rows, more: pages.some(p => p.totalElementos > p.contenido.length) };
      }),
    );
  }
}
