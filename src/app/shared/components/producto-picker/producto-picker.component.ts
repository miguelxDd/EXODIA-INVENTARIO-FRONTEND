// Uso: <app-producto-picker formControlName="productoId" /> (guarda el id del producto; opcional [placeholder], [invalid], inputId).
// Con [stock] (ProductStockService) es para sacar mercadería: muestra la existencia y no deja elegir lo que no hay.
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, forwardRef, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  AbstractControl, ControlValueAccessor, FormControl, NG_VALIDATORS, NG_VALUE_ACCESSOR, ReactiveFormsModule, ValidationErrors, Validator,
} from '@angular/forms';
import { AutoCompleteCompleteEvent, AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { Observable, Subject, catchError, concat, last, map, of, switchMap, tap } from 'rxjs';
import { CATALOGO_UI, REFERENCE_UI, SCAN_UI } from '@core/constants';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { ProductoImagenComponent } from '@shared/components/producto-imagen/producto-imagen.component';
import { ProductStock, ProductStockSource, ProductoImagen, ProductoResponse } from '@core/models';
import { ProductoService } from '@core/services';

interface ProductoOption {
  id: number;
  label: string;
  image?: ProductoImagen | null;
  stock?: ProductStock;
  disabled?: boolean;
  kit?: boolean;
}

const toOption = (p: ProductoResponse): ProductoOption =>
  ({ id: p.id, label: `${p.sku} · ${p.nombre}`, image: p.imagen, kit: p.tipo === 'KIT' });

@Component({
  selector: 'app-producto-picker',
  styles: [`
    .picker, .picker-option { display: flex; align-items: center; gap: 0.5rem; }
    .picker { container-type: inline-size; }
    .picker p-autocomplete { flex: 1; min-width: 0; }
    @container (max-width: 20rem) { .picker-thumb { display: none; } }
    .picker-option span { white-space: normal; }
    .picker-stock { display: block; color: var(--p-text-muted-color); }
    .picker-scan-message { display: block; margin-top: 0.25rem; color: var(--p-text-muted-color); }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, AutoCompleteModule, ButtonModule, ScanInputDirective, ProductoImagenComponent],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ProductoPickerComponent), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => ProductoPickerComponent), multi: true },
  ],
  template: `
    <div class="picker" [attr.title]="selected()?.label ?? null">
    @if (selected(); as option) {
      <app-producto-imagen class="picker-thumb" [image]="option.image" [size]="32" [alt]="option.label" />
    }
    <p-autoComplete
      [formControl]="control"
      [suggestions]="options()"
      optionDisabled="disabled"
      appendTo="body"
      (completeMethod)="search($event)"
      optionLabel="label"
      [forceSelection]="true"
      [dropdown]="true"
      [minLength]="0"
      [placeholder]="needsWarehouse() ? ui.STOCK.PICK_WAREHOUSE : placeholder()"
      [inputId]="inputId()"
      [invalid]="invalid() || unavailable()"
      [showClear]="true"
      [emptyMessage]="searchFailed() ? ui.SEARCH_ERROR : ui.NO_RESULTS"
      [ariaLabel]="ui.PRODUCT_PLACEHOLDER"
      (onBlur)="onTouched()"
      scanInput
      (scanned)="selectByCode($event)"
      styleClass="w-full"
      [style]="{ width: '100%' }"
      [inputStyle]="{ width: '100%', textOverflow: 'ellipsis' }"
    >
      <ng-template let-option #item>
        <span class="picker-option">
          <app-producto-imagen [image]="option.image" [alt]="option.label" />
          <span>{{ option.label }}
            @if (option.stock; as stock) { <small class="picker-stock">{{ stock.text }}</small> }
          </span>
        </span>
      </ng-template>
    </p-autoComplete>
    </div>
    @if (scanMessage(); as message) {
      <small class="picker-scan-message" role="status">{{ message }}</small>
    }
    @if (unavailable() && removeLabel(); as label) {
      <p-button type="button" [label]="label" icon="pi pi-trash" severity="danger" [text]="true" size="small" (onClick)="remove.emit()" />
    }
  `,
})
export class ProductoPickerComponent implements ControlValueAccessor, Validator {
  private readonly productos = inject(ProductoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queries = new Subject<string>();

  readonly placeholder = input<string>(CATALOGO_UI.PICKER.PRODUCT_PLACEHOLDER);
  readonly inputId = input<string>();
  readonly invalid = input(false);
  readonly stock = input<ProductStockSource | null>(null);
  readonly needsWarehouse = computed(() => this.stock()?.warehouseId === null);
  private readonly formDisabled = signal(false);
  /** Offered when the chosen product cannot be taken from the warehouse. */
  readonly removeLabel = input<string | null>(null);
  readonly remove = output<void>();
  readonly availabilityChange = output<boolean>();
  readonly unavailable = signal(false);
  private readonly chosen = signal<{ id: number; kit: boolean } | null>(null);
  private host: AbstractControl | null = null;

  readonly ui = CATALOGO_UI.PICKER;
  readonly control = new FormControl<ProductoOption | string | null>(null);
  readonly options = signal<ProductoOption[]>([]);
  readonly searchFailed = signal(false);
  readonly scanMessage = signal<string | null>(null);
  readonly selected = signal<ProductoOption | null>(null);

  private onChange: (value: number | null) => void = () => {};
  protected onTouched: () => void = () => {};

  constructor() {
    this.queries.pipe(
      switchMap(texto => this.productos.listar({ texto, tamano: 10 }).pipe(
        tap(() => this.searchFailed.set(false)),
        map(page => page?.contenido.map(toOption) ?? []),
        catchError(() => { this.searchFailed.set(true); return of([] as ProductoOption[]); }),
        switchMap(options => this.withStock(options)),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(options => this.options.set(options));

    this.control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(value => {
      const option = value !== null && typeof value === 'object' ? value : null;
      // Typing the exact name of an option that cannot be taken still selects it.
      if (option?.disabled) {
        this.reject(option);
        this.control.setValue(null);
        return;
      }
      if (option) this.scanMessage.set(null);
      this.selected.set(option);
      this.choose(option);
      this.onChange(option?.id ?? null);
    });

    effect(() => {
      const disabled = this.formDisabled() || this.needsWarehouse();
      this.stock();
      untracked(() => {
        this.options.set([]);
        this.scanMessage.set(null);
        if (disabled) { this.control.disable({ emitEvent: false }); } else { this.control.enable({ emitEvent: false }); }
      });
    });

    // The warehouse may change after the product was chosen.
    toObservable(computed(() => ({ chosen: this.chosen(), source: this.stock() }))).pipe(
      tap(() => this.setUnavailable(false)),
      switchMap(({ chosen, source }) => {
        if (!chosen || !source || source.warehouseId === null) return of(false);
        if (chosen.kit && source.kitsAreNotStock) return of(true);
        return source.load([chosen.id]).pipe(map(found => found.get(chosen.id)?.available === false));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(unavailable => this.setUnavailable(unavailable));
  }

  validate(control: AbstractControl): ValidationErrors | null {
    this.host = control;
    return this.unavailable() ? { sinExistencias: true } : null;
  }

  clearMessage(): void {
    this.scanMessage.set(null);
  }

  private choose(option: ProductoOption | null): void {
    const next = option ? { id: option.id, kit: !!option.kit } : null;
    const current = this.chosen();
    if (next?.id !== current?.id || next?.kit !== current?.kit) this.chosen.set(next);
  }

  private setUnavailable(unavailable: boolean): void {
    if (this.unavailable() === unavailable) return;
    this.unavailable.set(unavailable);
    const host = this.host;
    if (host) {
      // Without events: the form must not take this as a change of product.
      host.updateValueAndValidity({ emitEvent: false });
      // The touched events are what make the field show or drop the message.
      if (unavailable) { host.markAsUntouched(); host.markAsTouched(); } else { host.markAsTouched(); host.markAsUntouched(); }
    }
    this.availabilityChange.emit(unavailable);
  }

  selectByCode(code: string): void {
    this.scanMessage.set(null);
    if (this.needsWarehouse()) return;
    this.productos.porCodigo(code).pipe(
      switchMap(product => this.withStock([toOption(product)])),
      last(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ([option]) => option.disabled ? this.reject(option) : this.control.setValue(option),
      error: (err: { status?: number }) => this.scanMessage.set(
        err.status === 404 || err.status === 400 ? SCAN_UI.PICKER_NOT_FOUND(code) : SCAN_UI.PICKER_FAILED(code)),
    });
  }

  search(event: AutoCompleteCompleteEvent): void {
    this.queries.next(event.query);
  }

  // What cannot be taken goes last.
  // The names show at once; the stock completes them when it arrives.
  private withStock(options: ProductoOption[]): Observable<ProductoOption[]> {
    const source = this.stock();
    if (!source || !options.length) return of(options);
    const kit = (o: ProductoOption) => !!source.kitsAreNotStock && !!o.kit;
    const describe = (found: ReadonlyMap<number, ProductStock> | null) => options
      .map(o => {
        const stock: ProductStock = kit(o) ? { available: false, text: this.ui.STOCK.KIT }
          : found === null ? { available: null, text: this.ui.STOCK.CHECKING }
            : found.get(o.id) ?? { available: null, text: this.ui.STOCK.UNKNOWN };
        return { ...o, stock, disabled: stock.available === false };
      })
      .sort((a, b) => Number(a.disabled) - Number(b.disabled));
    const ids = options.filter(o => !kit(o)).map(o => o.id);
    return concat(of(describe(null)), source.load(ids).pipe(map(describe)));
  }

  private reject(option: ProductoOption): void {
    const source = this.stock();
    this.scanMessage.set(option.kit && source?.kitsAreNotStock ? this.ui.STOCK.KIT_REJECTED(option.label)
      : this.ui.STOCK.REJECTED(option.label, source?.warehouseName ?? ''));
  }

  writeValue(id: number | null): void {
    const current = this.control.value;
    if (id == null) {
      this.write(null);
    } else if (typeof current !== 'object' || current?.id !== id) {
      this.write({ id, label: REFERENCE_UI.LOADING });
      this.selected.set(null);
      this.productos.obtenerPorId(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: p => this.write(toOption(p)),
        error: () => { this.write({ id, label: REFERENCE_UI.PICKER_LOAD_ERROR }); this.selected.set(null); },
      });
    }
  }

  private write(option: ProductoOption | null): void {
    this.control.setValue(option, { emitEvent: false });
    this.selected.set(option);
    this.choose(option);
  }

  registerOnChange(fn: (value: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void {
    this.formDisabled.set(disabled);
    if (disabled) { this.control.disable({ emitEvent: false }); } else if (!this.needsWarehouse()) { this.control.enable({ emitEvent: false }); }
  }
}
