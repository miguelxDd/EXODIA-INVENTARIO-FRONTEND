// Uso: <app-contenedor-picker formControlName="contenedorId" [bodegaId]="id" [productoId]="id" purpose="transfer" (picked)="..." /> (guarda el id del contenedor).
// `purpose` decide qué cantidad se muestra y qué contenedores no se pueden elegir.
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, forwardRef, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { INVENTARIO_UI, REFERENCE_UI } from '@core/constants';
import { pathText } from '@core/utils/location-path';
import { ContainerPurpose, containerAvailability } from '@core/utils/container-availability';
import { ContenedorStockResponse } from '@core/models';
import { ContenedorCacheService, ProductoCacheService, UnidadService, WarehouseCacheService } from '@core/services';
import { InventorySettingsService } from '@core/services/inventory-settings.service';
import { businessNow } from '@core/utils/business-date';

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
  styles: `
    .option { white-space: normal; }
    .option--blocked { color: var(--p-text-muted-color); cursor: not-allowed; }
    .notice { display: block; margin-top: 0.25rem; color: var(--p-text-muted-color); }
  `,
  template: `
    <p-select
      [formControl]="control"
      [options]="options()"
      optionLabel="label"
      optionValue="id"
      [pt]="passThrough"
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
    >
      <ng-template let-option #item>
        <span class="option" [class.option--blocked]="option.blocked">{{ option.label }}</span>
      </ng-template>
    </p-select>
    @if (failed()) {
      <small class="field-error" role="alert">{{ ui.LOAD_ERROR }}</small>
    }
    @if (notice(); as message) {
      <small class="notice" role="status">{{ message }}</small>
    }
  `,
})
export class ContenedorPickerComponent implements ControlValueAccessor {
  private readonly containers = inject(ContenedorCacheService);
  private readonly productos = inject(ProductoCacheService);
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly units = inject(UnidadService);
  private readonly settings = inject(InventorySettingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queries = new Subject<ContenedorQuery>();
  private externallyDisabled = false;

  readonly bodegaId = input<number | null>(null);
  readonly productoId = input<number | null>(null);
  readonly purpose = input<ContainerPurpose>('count');
  readonly placeholder = input<string>(UI.PLACEHOLDER);
  readonly inputId = input<string>();
  readonly invalid = input(false);
  readonly picked = output<ContenedorStockResponse | null>();

  readonly ui = UI;
  readonly control = new FormControl<number | null>(null);
  readonly loaded = signal<ContenedorStockResponse[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);
  private readonly unitNames = signal<ReadonlyMap<number, string>>(new Map());
  private readonly sellsExpired = signal<boolean | null>(null);
  private readonly current = signal<number | null>(null);
  private readonly rejected = signal<string | null>(null);

  readonly passThrough = {
    option: ({ context }: { context: { option: { blocked: string | null } } }) =>
      ({ 'aria-disabled': String(!!context.option.blocked) }),
  };

  readonly options = computed(() => {
    this.productos.entries();
    const unitNames = this.unitNames();
    const standbyLocationId = this.bodegaId() == null ? undefined
      : this.warehouses.bodegaById().get(this.bodegaId()!)?.ubicacionStandbyId;
    const context = { purpose: this.purpose(), standbyLocationId, sellsExpired: this.sellsExpired(), today: businessNow().toLocaleDateString('en-CA') };
    return this.loaded().map(c => {
      const product = this.productos.state(c.productoId);
      const name = product.status === 'ready' ? `${product.value.sku} · ${product.value.nombre}`
        : product.status === 'loading' ? REFERENCE_UI.LOADING : REFERENCE_UI.PRODUCT_UNAVAILABLE;
      const path = c.ubicacionId ? this.warehouses.locationPathOf(c.ubicacionId) : undefined;
      const { amount, blocked, notes } = containerAvailability(c, {
        ...context,
        unit: unitNames.get(c.unidadId),
        location: c.ubicacionId ? this.warehouses.locationOf(c.ubicacionId) : undefined,
      });
      const label = [
        c.codigoBarras,
        name,
        c.numeroLote ? `${UI.LOT} ${c.numeroLote}` : null,
        [amount, ...notes.map(note => `(${note})`)].join(' '),
        blocked ? UI.BLOCKED(blocked) : null,
        path ? pathText(path.slice(1)) : null,
        c.sscc ? `SSCC ${c.sscc}` : null,
      ].filter(Boolean).join(' · ');
      return { id: c.contenedorId, code: c.codigoBarras, label, blocked };
    });
  });
  // A value set from outside (a scan) may be one that cannot be taken: say so.
  readonly notice = computed(() => {
    const rejected = this.rejected();
    if (rejected) return rejected;
    const chosen = this.options().find(o => o.id === this.current());
    return chosen?.blocked ? UI.CHOSEN_BLOCKED(chosen.code, chosen.blocked) : null;
  });
  readonly emptyMessage = computed(() => this.bodegaId() == null ? UI.NEEDS_BODEGA : this.failed() ? UI.LOAD_ERROR : UI.EMPTY);

  private onChange: (value: number | null) => void = () => {};
  protected onTouched: () => void = () => {};

  constructor() {
    this.queries.pipe(
      tap(() => { this.loading.set(true); this.failed.set(false); this.rejected.set(null); }),
      switchMap(q => q.bodegaId == null ? of([]) : this.containers.load(q.bodegaId, q.productoId).pipe(
        catchError(() => { this.failed.set(true); return of([]); }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(list => {
      this.loaded.set(list);
      this.loading.set(false);
      this.productos.ensure(list.map(c => c.productoId));
      this.warehouses.loadBodegas();
      this.warehouses.ensureLocations(list);
      const current = this.control.value;
      if (current != null && !list.some(c => c.contenedorId === current)) this.control.setValue(null);
    });

    effect(() => {
      const query = { bodegaId: this.bodegaId(), productoId: this.productoId() };
      untracked(() => this.queries.next(query));
      this.syncDisabled();
    });

    effect(() => {
      const purpose = this.purpose();
      untracked(() => this.loadReferences(purpose));
    });

    this.control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      const option = id == null ? undefined : this.options().find(o => o.id === id);
      if (option?.blocked) {
        this.rejected.set(UI.REJECTED(option.code, option.blocked));
        // The select writes the chosen value after this callback returns.
        queueMicrotask(() => this.control.setValue(this.current(), { emitEvent: false }));
        return;
      }
      this.rejected.set(null);
      this.current.set(id);
      this.onChange(id);
      this.picked.emit(id == null ? null : this.loaded().find(c => c.contenedorId === id) ?? null);
    });
  }

  writeValue(id: number | null): void {
    this.control.setValue(id, { emitEvent: false });
    this.current.set(id);
    this.rejected.set(null);
  }

  registerOnChange(fn: (value: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void {
    this.externallyDisabled = disabled;
    this.syncDisabled();
  }

  // Without the names the amounts still show; without the setting an expired lot is only labelled.
  private loadReferences(purpose: ContainerPurpose): void {
    this.units.listar().pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe(units => this.unitNames.set(new Map(units.map(u => [u.id, u.nombre]))));
    if (purpose !== 'picking' && purpose !== 'order') return;
    this.settings.settings().pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe(settings => this.sellsExpired.set(settings?.venderVencidos ?? null));
  }

  private syncDisabled(): void {
    const disabled = this.externallyDisabled || this.bodegaId() == null;
    if (disabled) { this.control.disable({ emitEvent: false }); } else { this.control.enable({ emitEvent: false }); }
  }
}
