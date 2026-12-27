// Uso: <app-contenedor-picker formControlName="contenedorId" [bodegaId]="id" [productoId]="id" (picked)="..." /> (guarda el id del contenedor con stock de la bodega).
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, forwardRef, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { INVENTARIO_UI, REFERENCE_UI } from '@core/constants';
import { pathText } from '@core/utils/location-path';
import { ContenedorStockResponse } from '@core/models';
import { ContenedorCacheService, ProductoCacheService, WarehouseCacheService } from '@core/services';

const UI = INVENTARIO_UI.CONTENEDOR_PICKER;

interface ContenedorQuery {
  bodegaId: number | null;
  productoId: number | null;
}

@Component({
  selector: 'app-contenedor-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, SelectModule],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ContenedorPickerComponent), multi: true }],
  template: `
    <p-select
      [formControl]="control"
      [options]="options()"
      optionLabel="label"
      optionValue="id"
      [filter]="true"
      filterBy="label"
      [showClear]="true"
      [placeholder]="loading() ? ui.LOADING : placeholder()"
      [inputId]="inputId()"
      [invalid]="invalid()"
      [loading]="loading()"
      [emptyMessage]="emptyMessage()"
      [ariaLabel]="ui.PLACEHOLDER"
      appendTo="body"
      styleClass="w-full"
      [style]="{ width: '100%' }"
      (onBlur)="onTouched()"
    />
    @if (failed()) {
      <small class="field-error" role="alert">{{ ui.LOAD_ERROR }}</small>
    }
  `,
})
export class ContenedorPickerComponent implements ControlValueAccessor {
  private readonly containers = inject(ContenedorCacheService);
  private readonly productos = inject(ProductoCacheService);
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queries = new Subject<ContenedorQuery>();
  private externallyDisabled = false;

  readonly bodegaId = input<number | null>(null);
  readonly productoId = input<number | null>(null);
  readonly placeholder = input<string>(UI.PLACEHOLDER);
  readonly inputId = input<string>();
  readonly invalid = input(false);
  readonly picked = output<ContenedorStockResponse | null>();

  readonly ui = UI;
  readonly control = new FormControl<number | null>(null);
  readonly loaded = signal<ContenedorStockResponse[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);

  readonly options = computed(() => {
    this.productos.entries();
    return this.loaded().map(c => {
      const product = this.productos.state(c.productoId);
      const name = product.status === 'ready' ? `${product.value.sku} · ${product.value.nombre}`
        : product.status === 'loading' ? REFERENCE_UI.LOADING : REFERENCE_UI.PRODUCT_UNAVAILABLE;
      const path = c.ubicacionId ? this.warehouses.locationPathOf(c.ubicacionId, c.bodegaId) : undefined;
      const place = path ? ` · ${pathText(path.slice(1))}` : '';
      const lot = c.numeroLote ? ` · ${UI.LOT} ${c.numeroLote}` : '';
      const sscc = c.sscc ? ` · SSCC ${c.sscc}` : '';
      return { id: c.contenedorId, label: `${c.codigoBarras} · ${name}${lot} · ${UI.STOCK} ${c.stockCantidad}${place}${sscc}` };
    });
  });
  readonly emptyMessage = computed(() => this.bodegaId() == null ? UI.NEEDS_BODEGA : this.failed() ? UI.LOAD_ERROR : UI.EMPTY);

  private onChange: (value: number | null) => void = () => {};
  protected onTouched: () => void = () => {};

  constructor() {
    this.queries.pipe(
      tap(() => { this.loading.set(true); this.failed.set(false); }),
      switchMap(q => q.bodegaId == null ? of([]) : this.containers.load(q.bodegaId, q.productoId).pipe(
        catchError(() => { this.failed.set(true); return of([]); }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(list => {
      this.loaded.set(list);
      this.loading.set(false);
      this.productos.ensure(list.map(c => c.productoId));
      this.warehouses.loadBodegas();
      this.warehouses.ensureLocations(list.map(c => c.bodegaId));
      const current = this.control.value;
      if (current != null && !list.some(c => c.contenedorId === current)) this.control.setValue(null);
    });

    effect(() => {
      const query = { bodegaId: this.bodegaId(), productoId: this.productoId() };
      untracked(() => this.queries.next(query));
      this.syncDisabled();
    });

    this.control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.onChange(id);
      this.picked.emit(id == null ? null : this.loaded().find(c => c.contenedorId === id) ?? null);
    });
  }

  writeValue(id: number | null): void {
    this.control.setValue(id, { emitEvent: false });
  }

  registerOnChange(fn: (value: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void {
    this.externallyDisabled = disabled;
    this.syncDisabled();
  }

  private syncDisabled(): void {
    const disabled = this.externallyDisabled || this.bodegaId() == null;
    if (disabled) { this.control.disable({ emitEvent: false }); } else { this.control.enable({ emitEvent: false }); }
  }
}
