// Uso: <app-producto-picker formControlName="productoId" /> (guarda el id del producto; opcional [placeholder], [invalid], inputId).
import { ChangeDetectionStrategy, Component, DestroyRef, forwardRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { AutoCompleteCompleteEvent, AutoCompleteModule } from 'primeng/autocomplete';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { CATALOGO_UI, REFERENCE_UI, SCAN_UI } from '@core/constants';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { ProductoImagenComponent } from '@shared/components/producto-imagen/producto-imagen.component';
import { ProductoImagen, ProductoResponse } from '@core/models';
import { ProductoService } from '@core/services';

interface ProductoOption {
  id: number;
  label: string;
  image?: ProductoImagen | null;
}

const toOption = (p: ProductoResponse): ProductoOption => ({ id: p.id, label: `${p.sku} · ${p.nombre}`, image: p.imagen });

@Component({
  selector: 'app-producto-picker',
  styles: [`
    .picker, .picker-option { display: flex; align-items: center; gap: 0.5rem; }
    .picker { container-type: inline-size; }
    .picker p-autocomplete { flex: 1; min-width: 0; }
    @container (max-width: 20rem) { .picker-thumb { display: none; } }
    .picker-option span { white-space: normal; }
    .picker-scan-message { display: block; margin-top: 0.25rem; color: var(--p-text-muted-color); }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, AutoCompleteModule, ScanInputDirective, ProductoImagenComponent],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ProductoPickerComponent), multi: true }],
  template: `
    <div class="picker" [attr.title]="selected()?.label ?? null">
    @if (selected(); as option) {
      <app-producto-imagen class="picker-thumb" [image]="option.image" [size]="32" [alt]="option.label" />
    }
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
      scanInput
      (scanned)="selectByCode($event)"
      styleClass="w-full"
      [style]="{ width: '100%' }"
      [inputStyle]="{ width: '100%', textOverflow: 'ellipsis' }"
    >
      <ng-template let-option #item>
        <span class="picker-option">
          <app-producto-imagen [image]="option.image" [alt]="option.label" />
          <span>{{ option.label }}</span>
        </span>
      </ng-template>
    </p-autoComplete>
    </div>
    @if (scanMessage(); as message) {
      <small class="picker-scan-message" role="status">{{ message }}</small>
    }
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
  readonly scanMessage = signal<string | null>(null);
  readonly selected = signal<ProductoOption | null>(null);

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
      const option = value !== null && typeof value === 'object' ? value : null;
      this.selected.set(option);
      this.onChange(option?.id ?? null);
    });
  }

  selectByCode(code: string): void {
    this.scanMessage.set(null);
    this.productos.porCodigo(code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: product => this.control.setValue(toOption(product)),
      error: (err: { status?: number }) => this.scanMessage.set(
        err.status === 404 || err.status === 400 ? SCAN_UI.PICKER_NOT_FOUND(code) : SCAN_UI.PICKER_FAILED(code)),
    });
  }

  search(event: AutoCompleteCompleteEvent): void {
    this.queries.next(event.query);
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
  }

  registerOnChange(fn: (value: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void {
    if (disabled) { this.control.disable({ emitEvent: false }); } else { this.control.enable({ emitEvent: false }); }
  }
}
