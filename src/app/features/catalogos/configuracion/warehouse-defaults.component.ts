import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import {
  DestinationFilter, DestinationLocationComponent,
} from '../../inventario/movimientos/destination-location.component';
import { WAREHOUSE_SETUP_UI } from '@core/constants';
import { DefaultLocationKind, DefaultLocations } from '@core/models';
import { WarehouseCacheService, WarehouseSetupService } from '@core/services';
import { pathText } from '@core/utils/location-path';
import { codedErrorMessage, inventarioErrorMessage } from '@core/utils/inventario-errors';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

const UI = WAREHOUSE_SETUP_UI;
const KINDS: readonly DefaultLocationKind[] = ['recibo', 'merma', 'despacho', 'cuarentena'];

// Mirrors the backend rule: each purpose only takes its zone, and reception also the reception location type.
const FILTERS: Record<DefaultLocationKind, readonly DestinationFilter[]> = {
  recibo: [{ tipoZona: 'RECIBO' }, { tipoUbicacion: 'RECEPCION' }],
  merma: [{ tipoZona: 'MERMA' }],
  despacho: [{ tipoZona: 'DESPACHO' }],
  cuarentena: [{ tipoZona: 'CUARENTENA' }],
};

@Component({
  selector: 'app-warehouse-defaults',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDeshabilitarDirective, ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, SelectModule, DestinationLocationComponent],
  template: `
    <div class="stack">
      <p class="field-hint">{{ ui.DEFAULTS.INTRO }}</p>
      <div class="field">
        <label for="defaults-warehouse">{{ ui.DEFAULTS.WAREHOUSE }}</label>
        <p-select inputId="defaults-warehouse" [formControl]="warehouseControl" [options]="warehouses.bodegaOptions()" optionLabel="label"
          optionValue="id" [filter]="true" filterBy="label" [loading]="warehouses.bodegasLoading()" [placeholder]="ui.DEFAULTS.WAREHOUSE_PLACEHOLDER" />
      </div>
      @if (warehouses.bodegasFailed()) {
        <p-message severity="error" [text]="ui.LOAD_ERROR" />
        <p-button type="button" [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="warehouses.loadBodegas(true)" />
      }
      <div aria-live="polite">
        @if (notice(); as message) { <p-message [severity]="message.severity" [text]="message.text" /> }
      </div>
      @if (loadError()) {
        <p-message severity="error" [text]="loadError()!" />
        <p-button type="button" [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      } @else if (loading()) {
        <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" [attr.aria-label]="ui.LOADING" /></div>
      } @else if (!saved()) {
        <p-message severity="info" [text]="ui.DEFAULTS.SELECT_WAREHOUSE" />
      } @else {
        <div class="form-grid">
          @for (row of rows(); track row.kind) {
            <div class="field">
              <label [for]="'default-' + row.kind">{{ row.label }}</label>
              <app-destination-location [inputId]="'default-' + row.kind" [control]="form.controls[row.kind]" [bodegaId]="saved()!.bodegaId"
                [filters]="row.filters" [label]="row.label" [placeholder]="ui.DEFAULTS.AUTOMATIC" [emptyText]="ui.DEFAULTS.NO_CANDIDATES" />
              <small class="field-hint">{{ row.hint }}</small>
            </div>
          }
        </div>
        <a [routerLink]="['/catalogos/estructura']" [queryParams]="{ bodegaId: saved()!.bodegaId, vista: 'ubicaciones' }">{{ ui.DEFAULTS.OPEN_LOCATIONS }}</a>
        <div class="form-actions form-actions--sticky">
          @if (pending()) { <span class="field-hint" role="status">{{ ui.PENDING }}</span> }
          <p-button type="button" [label]="ui.DISCARD" severity="secondary" [text]="true" [disabled]="!pending() || saving()" (onClick)="discard()" />
          <p-button appRequiereDeshabilitar="inventario.parametro.gestionar" type="button" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" [disabled]="!pending()" (onClick)="save()" />
        </div>
      }
    </div>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
    .stack > .field { max-width: 24rem; }
    p { margin: 0; }
  `,
})
export class WarehouseDefaultsComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(WarehouseSetupService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = UI;
  readonly warehouseControl = new FormControl<number | null>(null);
  readonly form = new FormGroup({
    recibo: new FormControl<number | null>(null),
    merma: new FormControl<number | null>(null),
    despacho: new FormControl<number | null>(null),
    cuarentena: new FormControl<number | null>(null),
  });
  readonly saved = signal<DefaultLocations | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  private readonly value = toSignal(this.form.valueChanges);
  readonly pending = computed(() => {
    this.value();
    const saved = this.saved();
    return !!saved && KINDS.some(kind => (this.form.controls[kind].value ?? null) !== (saved[kind].configuradaId ?? null));
  });
  readonly rows = computed(() => {
    const saved = this.saved();
    if (!saved) return [];
    return KINDS.map(kind => {
      const choice = saved[kind];
      const location = choice.efectivaId == null ? undefined : this.warehouses.locationOf(choice.efectivaId);
      const name = location
        ? `${pathText(this.warehouses.pathOfLocation(location).slice(1))} (${location.codigo})`
        : choice.efectivaCodigo ?? '';
      return {
        kind,
        label: UI.DEFAULTS.FIELDS[kind],
        filters: FILTERS[kind],
        hint: choice.origen === 'NINGUNA' ? UI.DEFAULTS.ORIGIN.NINGUNA : UI.DEFAULTS.ORIGIN[choice.origen](name),
      };
    });
  });

  constructor() {
    this.warehouses.loadBodegas();
    this.warehouseControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.notice.set(null);
      this.load();
    });
  }

  load(): void {
    const bodegaId = this.warehouseControl.value;
    this.saved.set(null);
    this.loadError.set(null);
    this.loading.set(bodegaId != null);
    if (bodegaId == null) return;
    this.warehouses.ensureTrees([bodegaId], true);
    this.service.defaultLocations(bodegaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: defaults => {
        if (bodegaId !== this.warehouseControl.value) return;
        this.loading.set(false);
        this.apply(defaults);
      },
      error: (err: unknown) => {
        if (bodegaId !== this.warehouseControl.value) return;
        this.loading.set(false);
        this.loadError.set(inventarioErrorMessage(err, UI.LOAD_ERROR));
      },
    });
  }

  discard(): void {
    this.notice.set(null);
    this.apply(this.saved()!);
  }

  save(): void {
    const saved = this.saved();
    if (!saved || this.saving() || !this.pending()) return;
    this.saving.set(true);
    this.notice.set(null);
    const { recibo, merma, despacho, cuarentena } = this.form.getRawValue();
    this.service.saveDefaultLocations(saved.bodegaId, {
      version: saved.version, recibo: recibo ?? null, merma: merma ?? null, despacho: despacho ?? null, cuarentena: cuarentena ?? null,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: defaults => {
        this.saving.set(false);
        this.apply(defaults);
        this.notice.set({ severity: 'success', text: UI.DEFAULTS.SAVED });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const conflict = (err as { codigoError?: string }).codigoError === 'INV-008';
        this.notice.set({ severity: 'error', text: conflict ? UI.VERSION_CONFLICT : codedErrorMessage(err, UI.SAVE_ERROR) });
        if (conflict) this.load();
      },
    });
  }

  private apply(defaults: DefaultLocations): void {
    this.saved.set(defaults);
    this.warehouses.ensureLocations(KINDS.map(kind => ({ bodegaId: defaults.bodegaId, ubicacionId: defaults[kind].efectivaId })));
    this.form.reset({
      recibo: defaults.recibo.configuradaId ?? null,
      merma: defaults.merma.configuradaId ?? null,
      despacho: defaults.despacho.configuradaId ?? null,
      cuarentena: defaults.cuarentena.configuradaId ?? null,
    });
  }
}
