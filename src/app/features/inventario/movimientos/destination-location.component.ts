// Uso: <app-destination-location [control]="form.controls.ubicacionId" [bodegaId]="bodegaId()" />
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { INVENTARIO_UI, MOVEMENT_UI } from '@core/constants';
import { WarehouseCacheService } from '@core/services';
import { locationOptionLabel } from '@core/utils/location-path';
import { destinationsFor } from './movement-rules';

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
        [filter]="true" filterBy="label" [showClear]="true" appendTo="body" [loading]="loading()" [ariaLabel]="ui.DESTINATION"
        [placeholder]="bodegaId() == null ? ui.DESTINATION_NEEDS_ORIGIN : ui.DESTINATION_PLACEHOLDER"
        [virtualScroll]="options().length > 100" [virtualScrollItemSize]="38" [style]="{ width: '100%' }" />
      @if (empty()) {
        <small class="field-hint" role="status">{{ ui.DESTINATION_EMPTY }}</small>
      }
    }
  `,
  styles: `:host { display: block; min-width: 0; }`,
})
export class DestinationLocationComponent {
  private readonly warehouses = inject(WarehouseCacheService);

  readonly control = input.required<FormControl<number | null>>();
  readonly bodegaId = input<number | null>(null);
  readonly excludedId = input<number | null | undefined>(null);
  readonly operativeOnly = input(false);
  readonly inputId = input('move-destination');

  protected readonly ui = MOVEMENT_UI;
  protected readonly warehouseUi = INVENTARIO_UI.WAREHOUSE;
  protected readonly retryLabel = INVENTARIO_UI.COMMON.RETRY;

  protected readonly failed = computed(() => this.bodegaId() != null && this.warehouses.failedBodegas().has(this.bodegaId()!));
  protected readonly loading = computed(() =>
    this.bodegaId() != null && !this.failed() && !this.warehouses.locationsByBodega().has(this.bodegaId()!));
  readonly options = computed(() => destinationsFor(this.warehouses.locationsOf(this.bodegaId()), this.excludedId(), this.operativeOnly())
    .map(u => ({ id: u.id, label: locationOptionLabel(this.warehouses.pathOfLocation(u), u.codigo) })));
  protected readonly empty = computed(() => this.bodegaId() != null && !this.loading() && this.options().length === 0);

  constructor() {
    effect(() => {
      const bodegaId = this.bodegaId();
      if (bodegaId != null) untracked(() => {
        this.warehouses.loadBodegas();
        this.warehouses.ensureLocations([bodegaId]);
      });
    });
  }

  protected retry(): void {
    this.warehouses.ensureLocations([this.bodegaId()], true);
  }
}
