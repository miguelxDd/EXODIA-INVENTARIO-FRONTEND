// Uso: <app-unidad-picker [productoId]="id" uso="compra" [cantidad]="qty" (selectionChange)="unit.set($event)" />
// Con [initial]="{ presentacionId }" o "{ unidadId }" preselecciona la de una línea guardada; sin él, la unidad base.
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { catchError, combineLatest, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import {
  EquivalenciaResponse, EquivalenciasProductoResponse, OpcionUnidad, UnidadSeleccion, UsoUnidad,
} from '@core/models';
import { PresentacionService, ProductoService } from '@core/services';
import { formatQuantity } from '@core/utils/format-quantity';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { serverMessage } from '@core/utils/api-error';

const keyOf = (option: OpcionUnidad): string =>
  option.presentacionId != null ? `p${option.presentacionId}` : `u${option.unidadId}`;

@Component({
  selector: 'app-unidad-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, InputTextModule, SelectModule, SkeletonModule, ScanInputDirective],
  template: `
    @if (loading()) {
      <p-skeleton height="2.5rem" />
    } @else if (loadError()) {
      <small class="error" role="alert">{{ loadError() }}</small>
      <p-button type="button" [label]="ui.RETRY" icon="pi pi-refresh" [text]="true" severity="secondary" (onClick)="reload()" />
    } @else {
      <div class="picker" scanInput (scanned)="selectByCode($event)">
        <p-select [inputId]="inputId()" [options]="options()" optionLabel="label" optionValue="key" appendTo="body"
          [ngModel]="selectedKey()" (ngModelChange)="selectedKey.set($event)" [disabled]="disabled() || !productoId()"
          [ariaLabel]="ui.LABEL" [style]="{ width: '100%' }" />
        @if (hasPresentations()) {
          <input pInputText type="text" class="code-input" [placeholder]="ui.CODE_PLACEHOLDER" [attr.aria-label]="ui.CODE_LABEL"
            [disabled]="disabled()" autocomplete="off" #code (keydown.enter)="$event.preventDefault(); selectByCode(code.value); code.value = ''" />
        }
      </div>
      <div role="status">
        @if (error()) {
          <small class="error">{{ error() }}</small>
        } @else if (equivalence()) {
          <small class="muted">{{ equivalence() }}</small>
        }
        @if (scanMessage()) { <small class="error">{{ scanMessage() }}</small> }
      </div>
    }
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .picker { display: flex; flex-direction: column; gap: 0.35rem; }
    .code-input { width: 100%; }
    small { display: block; margin-top: 0.25rem; }
    .muted { color: var(--p-text-muted-color); }
    .error { color: var(--p-red-500); }
  `,
})
export class UnidadPickerComponent {
  private readonly presentations = inject(PresentacionService);
  private readonly products = inject(ProductoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly productoId = input<number | null>(null);
  readonly uso = input.required<UsoUnidad>();
  readonly cantidad = input<number | null>(null);
  readonly initial = input<OpcionUnidad | null>(null);
  readonly inputId = input<string>();
  readonly disabled = input(false);
  readonly selectionChange = output<UnidadSeleccion | null>();

  readonly ui = CATALOGO_UI.UNIT_PICKER;
  private readonly data = signal<EquivalenciasProductoResponse | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly selectedKey = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly equivalence = signal<string | null>(null);
  readonly scanMessage = signal<string | null>(null);
  private readonly attempt = signal(0);

  private readonly baseName = computed(() =>
    this.data()?.opciones.find(o => o.presentacionId == null && o.unidadId === this.data()!.unidadBaseId)?.nombre
      ?? this.ui.BASE_FALLBACK);
  private readonly available = computed<EquivalenciaResponse[]>(() =>
    (this.data()?.opciones ?? []).filter(o => this.uso() === 'compra' ? o.paraCompra : o.paraVenta));
  readonly options = computed(() => this.available().map(o => {
    const name = o.nombre ?? this.ui.BASE_FALLBACK;
    const isBase = o.presentacionId == null && o.unidadId === this.data()!.unidadBaseId;
    return { key: keyOf(o), label: isBase ? name : this.ui.OPTION(name, formatQuantity(o.factor), this.baseName()) };
  }));
  readonly hasPresentations = computed(() => this.available().some(o => o.presentacionId != null));
  private readonly selected = computed(() => this.available().find(o => keyOf(o) === this.selectedKey()) ?? null);

  constructor() {
    combineLatest([toObservable(this.productoId), toObservable(this.attempt)]).pipe(
      switchMap(([id]) => {
        this.data.set(null);
        this.selectedKey.set(null);
        this.loadError.set(null);
        this.scanMessage.set(null);
        this.loading.set(id != null);
        if (id == null) return of(null);
        return this.presentations.equivalencias(id).pipe(catchError((err: HttpErrorResponse) => {
          this.loadError.set(serverMessage(err) ?? this.ui.LOAD_ERROR);
          return of(null);
        }));
      }),
      takeUntilDestroyed(),
    ).subscribe(data => {
      this.data.set(data);
      this.loading.set(false);
      this.selectDefault();
    });

    const request = computed(() => ({ id: this.data()?.productoId, option: this.selected(), quantity: this.cantidad() }));
    toObservable(request).pipe(
      debounceTime(200),
      switchMap(({ id, option, quantity }) => {
        this.error.set(null);
        this.equivalence.set(null);
        this.scanMessage.set(null);
        if (id == null || !option) return of(null);
        const selection = this.selectionOf(option);
        if (quantity == null || quantity <= 0) return of(selection);
        // The base converts to itself, so there is nothing to show.
        const isBase = option.presentacionId == null && option.unidadId === this.data()!.unidadBaseId;
        this.equivalence.set(isBase ? null : this.ui.CALCULATING);
        return this.presentations.convertir(id, quantity, option).pipe(
          map(result => {
            this.equivalence.set(isBase ? null : this.ui.EQUIVALENCE(formatQuantity(quantity), selection.nombre,
              formatQuantity(result.cantidadBase), this.baseName()));
            return { ...selection, factor: result.factor, cantidadBase: result.cantidadBase };
          }),
          catchError((err: HttpErrorResponse) => {
            const message: string = serverMessage(err) ?? this.ui.CONVERT_ERROR;
            this.equivalence.set(null);
            this.error.set(message);
            return of({ ...selection, error: message });
          }),
          startWith(null),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(selection => this.selectionChange.emit(selection));
  }

  reload(): void { this.attempt.update(n => n + 1); }

  selectByCode(code: string): void {
    const value = code.trim();
    const productId = this.productoId();
    if (!value || productId == null || this.disabled()) return;
    this.scanMessage.set(null);
    this.products.porCodigo(value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: product => {
        if (product.id !== productId) {
          this.scanMessage.set(this.ui.OTHER_PRODUCT(value, `${product.sku} · ${product.nombre}`));
          return;
        }
        const target = product.presentacion
          ? { presentacionId: product.presentacion.id }
          : { unidadId: product.unidadBaseId };
        if (this.available().some(o => keyOf(o) === keyOf(target))) {
          this.selectedKey.set(keyOf(target));
        } else {
          this.scanMessage.set(this.ui.NOT_AVAILABLE(product.presentacion?.nombre ?? value));
        }
      },
      error: (err: HttpErrorResponse) => this.scanMessage.set(
        err.status === 404 || err.status === 400 ? this.ui.NOT_FOUND(value) : this.ui.SCAN_ERROR(value)),
    });
  }

  private selectDefault(): void {
    const data = this.data();
    if (!data) return;
    const initial = this.initial();
    const wanted = [initial && keyOf(initial), keyOf({ unidadId: data.unidadBaseId })];
    const found = wanted.find(key => key && this.available().some(o => keyOf(o) === key));
    this.selectedKey.set(found ?? null);
  }

  private selectionOf(option: EquivalenciaResponse): UnidadSeleccion {
    return {
      ...(option.presentacionId != null ? { presentacionId: option.presentacionId } : { unidadId: option.unidadId! }),
      nombre: option.nombre ?? this.ui.BASE_FALLBACK,
      factor: option.factor,
      decimales: option.decimales ?? 0,
      cantidadBase: null,
      error: null,
    };
  }
}
