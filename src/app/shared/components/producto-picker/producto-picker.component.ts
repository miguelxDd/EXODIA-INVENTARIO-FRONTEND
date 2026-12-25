// Uso: <app-producto-picker formControlName="productoId" /> (guarda el id del producto; opcional [placeholder], [invalid], inputId).
import { ChangeDetectionStrategy, Component, DestroyRef, forwardRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { AutoCompleteCompleteEvent, AutoCompleteModule } from 'primeng/autocomplete';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { ProductoResponse } from '@core/models';
import { ProductoService } from '@core/services';

interface ProductoOption {
  id: number;
  label: string;
}

const toOption = (p: ProductoResponse): ProductoOption => ({ id: p.id, label: `${p.sku} · ${p.nombre}` });

@Component({
  selector: 'app-producto-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, AutoCompleteModule],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ProductoPickerComponent), multi: true }],
  template: `
    <p-autoComplete
      [formControl]="control"
      [suggestions]="options()"
      (completeMethod)="search($event)"
      optionLabel="label"
      [forceSelection]="true"
      [dropdown]="true"
      [minLength]="0"
      [placeholder]="placeholder()"
      [inputId]="inputId()"
      [invalid]="invalid()"
      [showClear]="true"
      [emptyMessage]="searchFailed() ? ui.SEARCH_ERROR : ui.NO_RESULTS"
      [ariaLabel]="ui.PRODUCT_PLACEHOLDER"
      (onBlur)="onTouched()"
      styleClass="w-full"
      [style]="{ width: '100%' }"
      [inputStyle]="{ width: '100%' }"
    />
  `,
})
export class ProductoPickerComponent implements ControlValueAccessor {
  private readonly productos = inject(ProductoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queries = new Subject<string>();

  readonly placeholder = input<string>(CATALOGO_UI.PICKER.PRODUCT_PLACEHOLDER);
  readonly inputId = input<string>();
  readonly invalid = input(false);

  readonly ui = CATALOGO_UI.PICKER;
  readonly control = new FormControl<ProductoOption | string | null>(null);
  readonly options = signal<ProductoOption[]>([]);
  readonly searchFailed = signal(false);

  private onChange: (value: number | null) => void = () => {};
  protected onTouched: () => void = () => {};

  constructor() {
    this.queries.pipe(
      switchMap(texto => this.productos.listar({ texto, tamano: 10 }).pipe(
        tap(() => this.searchFailed.set(false)),
        catchError(() => { this.searchFailed.set(true); return of(null); }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(page => this.options.set(page ? page.contenido.map(toOption) : []));

    this.control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(value => {
      this.onChange(value !== null && typeof value === 'object' ? value.id : null);
    });
  }

  search(event: AutoCompleteCompleteEvent): void {
    this.queries.next(event.query);
  }

  writeValue(id: number | null): void {
    const current = this.control.value;
    if (id == null) {
      this.control.setValue(null, { emitEvent: false });
    } else if (typeof current !== 'object' || current?.id !== id) {
      this.control.setValue({ id, label: `#${id}` }, { emitEvent: false });
      this.productos.obtenerPorId(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: p => this.control.setValue(toOption(p), { emitEvent: false }),
        error: () => undefined,
      });
    }
  }

  registerOnChange(fn: (value: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void {
    if (disabled) { this.control.disable({ emitEvent: false }); } else { this.control.enable({ emitEvent: false }); }
  }
}
