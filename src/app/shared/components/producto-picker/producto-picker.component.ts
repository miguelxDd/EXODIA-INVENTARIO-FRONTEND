// Uso: <app-producto-picker formControlName="productoId" /> (guarda el id del producto; opcional [placeholder], [invalid], inputId).
// Con [stock] (ProductStockService) es para sacar mercadería: muestra la existencia y no deja elegir lo que no hay.
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, forwardRef, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  AbstractControl, ControlValueAccessor, FormControl, NG_VALIDATORS, NG_VALUE_ACCESSOR, ReactiveFormsModule, ValidationErrors, Validator,
} from '@angular/forms';
import { AutoCompleteCompleteEvent, AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { Observable, Subject, catchError, concat, concatMap, last, map, of, switchMap, tap } from 'rxjs';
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
  blocked?: boolean;
  checking?: boolean;
  kit?: boolean;
}

interface SearchResult {
  options: ProductoOption[];
  truncated: boolean;
}

const PAGE_SIZE = 10;
// Sales answers the stock of 25 products at most.
const STOCK_PAGE_SIZE = 25;
const STOCK_MAX_PAGES = 4;
const WANTED_AVAILABLE = 10;

const blockedLast = (options: ProductoOption[]): ProductoOption[] =>
  [...options].sort((a, b) => Number(a.stock?.available === false) - Number(b.stock?.available === false));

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
    .picker-option--blocked { color: var(--p-text-muted-color); cursor: not-allowed; }
    .picker-option--blocked app-producto-imagen { opacity: 0.5; }
    .picker-more { display: block; padding: 0.5rem 0.75rem; color: var(--p-text-muted-color); }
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
      [pt]="passThrough"
      (onSelect)="onOptionPicked($event.value)"
      (onHide)="announcePick()"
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
        <span class="picker-option" [class.picker-option--blocked]="option.blocked">
          <app-producto-imagen [image]="option.image" [alt]="option.label" />
          <span>{{ option.label }}
            @if (option.stock; as stock) { <small class="picker-stock">{{ stock.text }}</small> }
          </span>
        </span>
      </ng-template>
      <ng-template #footer>
        @if (truncated()) { <small class="picker-more" role="status">{{ ui.STOCK.MORE }}</small> }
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
  /** The user chose a product and the list is already closed, so the focus can move on. */
  readonly picked = output<void>();
  private pendingPick = false;
  readonly unavailable = signal(false);
  private readonly chosen = signal<{ id: number; kit: boolean } | null>(null);
  private host: AbstractControl | null = null;

  readonly ui = CATALOGO_UI.PICKER;
  readonly control = new FormControl<ProductoOption | string | null>(null);
  readonly options = signal<ProductoOption[]>([]);
  readonly searchFailed = signal(false);
  readonly scanMessage = signal<string | null>(null);
  readonly selected = signal<ProductoOption | null>(null);
  readonly truncated = signal(false);
  // The list announces each option by its label alone: the stock has to travel with it.
  readonly passThrough = {
    option: ({ context }: { context: { option: ProductoOption } }) => {
      const { label, stock, blocked } = context.option;
      return stock ? { 'aria-label': `${label}. ${stock.text}`, 'aria-disabled': String(!!blocked) } : {};
    },
  };

  private onChange: (value: number | null) => void = () => {};
  protected onTouched: () => void = () => {};

  constructor() {
    this.queries.pipe(
      tap(() => this.truncated.set(false)),
      switchMap(texto => this.find(texto, 0, [])),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(result => {
      this.options.set(result.options);
      this.truncated.set(result.truncated);
    });

    this.control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(value => {
      const option = value !== null && typeof value === 'object' ? value : null;
      if (option?.blocked) {
        this.reject(option);
        this.control.setValue(this.selected(), { emitEvent: false });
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
        this.truncated.set(false);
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
      next: ([option]) => {
        if (option.blocked) { this.reject(option); return; }
        this.control.setValue(option);
        this.picked.emit();
      },
      error: (err: { status?: number }) => this.scanMessage.set(
        err.status === 404 || err.status === 400 ? SCAN_UI.PICKER_NOT_FOUND(code) : SCAN_UI.PICKER_FAILED(code)),
    });
  }

  search(event: AutoCompleteCompleteEvent): void {
    this.queries.next(event.query);
  }

  onOptionPicked(option: ProductoOption): void {
    this.pendingPick = !option.blocked;
  }

  announcePick(): void {
    if (!this.pendingPick) return;
    this.pendingPick = false;
    this.picked.emit();
  }

  // With a warehouse, the search goes on while too few of the products found can be taken.
  private find(texto: string, page: number, previous: ProductoOption[]): Observable<SearchResult> {
    const size = this.stock() ? STOCK_PAGE_SIZE : PAGE_SIZE;
    return this.productos.listar({ texto, tamano: size, pagina: page }).pipe(
      tap(() => this.searchFailed.set(false)),
      map(found => ({ batch: found?.contenido.map(toOption) ?? [], more: !!found && (page + 1) * size < found.total })),
      catchError(() => {
        if (page === 0) this.searchFailed.set(true);
        return of({ batch: [] as ProductoOption[], more: page > 0 });
      }),
      switchMap(({ batch, more }) => this.withStock(batch).pipe(concatMap(described => {
        const options = blockedLast([...previous, ...described]);
        const truncated = more && !!this.stock() && !described.some(o => o.checking);
        const current = of({ options, truncated });
        const goOn = truncated && page + 1 < STOCK_MAX_PAGES
          && options.filter(o => o.stock?.available !== false).length < WANTED_AVAILABLE;
        return goOn ? concat(current, this.find(texto, page + 1, options)) : current;
      }))),
    );
  }

  // The names show at once; the stock completes them when it arrives.
  private withStock(options: ProductoOption[]): Observable<ProductoOption[]> {
    const source = this.stock();
    if (!source || !options.length) return of(options);
    const kit = (o: ProductoOption) => !!source.kitsAreNotStock && !!o.kit;
    const describe = (found: ReadonlyMap<number, ProductStock> | null) => options.map(o => {
      const checking = !kit(o) && found === null;
      const stock: ProductStock = kit(o) ? { available: false, text: this.ui.STOCK.KIT }
        : found === null ? { available: null, text: this.ui.STOCK.CHECKING }
          : found.get(o.id) ?? { available: null, text: this.ui.STOCK.UNKNOWN };
      return { ...o, stock, checking, blocked: checking || stock.available === false };
    });
    const ids = options.filter(o => !kit(o)).map(o => o.id);
    return concat(of(describe(null)), source.load(ids).pipe(map(describe)));
  }

  private reject(option: ProductoOption): void {
    const source = this.stock();
    this.scanMessage.set(option.checking ? this.ui.STOCK.WAIT(option.label)
      : option.kit && source?.kitsAreNotStock ? this.ui.STOCK.KIT_REJECTED(option.label)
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
