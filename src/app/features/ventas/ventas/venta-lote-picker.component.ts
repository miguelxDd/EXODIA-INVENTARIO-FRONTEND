import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { VENTAS_UI } from '@core/constants';
import { LoteDisponible } from '@core/models';
import { VentaService } from '@core/services';
import { quantityText } from '@core/utils/unidad-opcion';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';

export interface LotChoice {
  readonly numeroLote: string | null;
  readonly contenedorId: number | null;
}

interface LotOption extends LotChoice {
  readonly key: string;
  readonly title: string;
  readonly detail: string;
  readonly disponible: number | null;
}

const AUTO = 'auto';

const keyOf = (choice: LotChoice): string => choice.contenedorId != null ? `c${choice.contenedorId}`
  : choice.numeroLote != null ? `l${choice.numeroLote}` : AUTO;

@Component({
  selector: 'app-venta-lote-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, SelectModule],
  template: `
    <div class="form-field">
      <label [for]="inputId()">{{ ui.LABEL }}</label>
      <p-select [inputId]="inputId()" [options]="options()" optionLabel="title" optionValue="key" appendTo="body"
        [ngModel]="selected().key" (ngModelChange)="pick($event)" [loading]="loading()" [style]="{ width: '100%' }">
        <ng-template #item let-option>
          <div class="option">
            <span>{{ option.title }}</span>
            @if (option.detail) { <small>{{ option.detail }}</small> }
          </div>
        </ng-template>
      </p-select>
      <div role="status" class="status">
        @if (loading()) {
          <small class="muted">{{ ui.LOADING }}</small>
        } @else if (failed()) {
          <small class="field-error">{{ ui.ERROR }}</small>
          <p-button type="button" [label]="retry" icon="pi pi-refresh" [text]="true" size="small" (onClick)="reload()" />
        } @else if (missing()) {
          <small class="field-error">{{ ui.UNAVAILABLE_HINT }}</small>
        } @else if (shortage()) {
          <small class="field-error">{{ shortage() }}</small>
        } @else if (selected().detail) {
          <small class="muted">{{ selected().detail }}</small>
        } @else if (empty()) {
          <small class="muted">{{ ui.EMPTY }}</small>
        }
      </div>
    </div>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .option { display: flex; flex-direction: column; white-space: normal; }
    .option small, .muted { color: var(--p-text-muted-color); }
    .status { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  `,
})
export class VentaLotePickerComponent {
  private readonly ventas = inject(VentaService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dates = new IsoDatePipe();

  readonly inputId = input.required<string>();
  readonly productoId = input.required<number>();
  readonly bodegaId = input.required<number>();
  readonly numeroLote = input<string | null>(null);
  readonly contenedorId = input<number | null>(null);
  readonly contenedorCodigo = input<string | null>(null);
  readonly cantidadBase = input<number | null>(null);
  readonly unidad = input('');
  readonly choose = output<LotChoice>();

  protected readonly ui = VENTAS_UI.LOTS;
  protected readonly retry = VENTAS_UI.COMMON.RETRY;
  private readonly attempt = signal(0);
  private readonly lots = signal<readonly LoteDisponible[] | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly empty = computed(() => this.lots()?.length === 0);

  private readonly listed = computed((): LotOption[] => {
    const lots = this.lots() ?? [];
    const chosen = this.numeroLote();
    const anyContainer = new Map<string, number>();
    const containers = new Map<string, number>();
    for (const lot of lots) {
      if (lot.numeroLote == null) continue;
      containers.set(lot.numeroLote, (containers.get(lot.numeroLote) ?? 0) + 1);
      anyContainer.set(lot.numeroLote, (anyContainer.get(lot.numeroLote) ?? 0) + lot.disponible);
    }
    // A whole lot is offered when it spans containers, or when the saved line chose it that way.
    const wholeLots = [...anyContainer]
      .filter(([lot]) => containers.get(lot)! > 1 || (this.contenedorId() == null && lot === chosen))
      .map(([lot, total]): LotOption => ({
        key: `l${lot}`, numeroLote: lot, contenedorId: null, disponible: total, title: this.ui.LOT(lot),
        detail: [this.ui.ANY_CONTAINER, this.available(total)].join(' · '),
      }));
    return [...wholeLots, ...lots.map((lot): LotOption => ({
      key: `c${lot.contenedorId}`,
      numeroLote: lot.numeroLote,
      contenedorId: lot.contenedorId,
      disponible: lot.disponible,
      title: `${lot.numeroLote ? this.ui.LOT(lot.numeroLote) : this.ui.NO_LOT} · ${lot.codigoContenedor}`,
      detail: [
        lot.fechaVencimiento ? this.ui.EXPIRES(this.dates.transform(lot.fechaVencimiento)) : null,
        this.ui.CONTAINER(lot.codigoContenedor),
        this.available(lot.disponible),
      ].filter(Boolean).join(' · '),
    }))];
  });

  readonly missing = computed(() => {
    const key = keyOf({ numeroLote: this.numeroLote(), contenedorId: this.contenedorId() });
    return this.lots() !== null && key !== AUTO && !this.listed().some(o => o.key === key);
  });

  // The saved choice stays visible even when the list is not here or no longer offers it.
  readonly options = computed((): LotOption[] => {
    const auto: LotOption = { key: AUTO, numeroLote: null, contenedorId: null, disponible: null, title: this.ui.AUTO, detail: '' };
    const current = { numeroLote: this.numeroLote(), contenedorId: this.contenedorId() };
    const key = keyOf(current);
    const listed = this.listed();
    if (key === AUTO || listed.some(o => o.key === key)) return [auto, ...listed];
    const code = this.contenedorCodigo();
    const title = [
      current.numeroLote ? this.ui.LOT(current.numeroLote) : null,
      current.contenedorId == null ? null : code ? this.ui.CONTAINER(code) : this.ui.CHOSEN_CONTAINER,
      this.lots() !== null ? this.ui.UNAVAILABLE : null,
    ].filter(Boolean).join(' · ');
    return [auto, { key, ...current, disponible: null, title, detail: '' }, ...listed];
  });

  readonly selected = computed(() => {
    const key = keyOf({ numeroLote: this.numeroLote(), contenedorId: this.contenedorId() });
    return this.options().find(o => o.key === key)!;
  });

  readonly shortage = computed(() => {
    const available = this.selected().disponible;
    const wanted = this.cantidadBase();
    return available !== null && wanted !== null && wanted > available
      ? this.ui.SHORT(quantityText(available, this.unidad())) : null;
  });

  constructor() {
    combineLatest([toObservable(this.productoId), toObservable(this.bodegaId), toObservable(this.attempt)]).pipe(
      switchMap(([productoId, bodegaId]) => this.ventas.lotes(productoId, bodegaId).pipe(
        map(lots => ({ lots, loading: false, failed: false })),
        catchError(() => of({ lots: null, loading: false, failed: true })),
        startWith({ lots: null, loading: true, failed: false }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(state => {
      this.lots.set(state.lots);
      this.loading.set(state.loading);
      this.failed.set(state.failed);
    });
  }

  reload(): void { this.attempt.update(n => n + 1); }

  pick(key: string): void {
    const option = this.options().find(o => o.key === key);
    if (option) this.choose.emit({ numeroLote: option.numeroLote, contenedorId: option.contenedorId });
  }

  private available(quantity: number): string {
    return this.ui.AVAILABLE(quantityText(quantity, this.unidad()));
  }
}
