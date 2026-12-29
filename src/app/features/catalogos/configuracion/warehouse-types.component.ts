import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { WAREHOUSE_SETUP_UI } from '@core/constants';
import { WarehouseSetup, WarehouseType, ZonePriority } from '@core/models';
import { WarehouseSetupService } from '@core/services';
import { codedErrorMessage, inventarioErrorMessage } from '@core/utils/inventario-errors';
import { TypeRow, setupChange, typeRows } from './warehouse-types.form';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

const UI = WAREHOUSE_SETUP_UI;

@Component({
  selector: 'app-warehouse-types',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDeshabilitarDirective, 
    ReactiveFormsModule, ButtonModule, InputNumberModule, InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule, TagModule,
    ToggleSwitchModule,
  ],
  templateUrl: './warehouse-types.component.html',
  styleUrl: './warehouse-types.component.scss',
})
export class WarehouseTypesComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(WarehouseSetupService);

  readonly ui = UI;
  readonly priorities = [...UI.PRIORITY_OPTIONS];
  readonly saved = signal<WarehouseSetup | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  readonly form = new FormGroup({
    mermaExigeApartar: new FormControl(false, { nonNullable: true }),
    prioridadZona: new FormControl<ZonePriority>('DESEMPATE', { nonNullable: true }),
    zones: new FormArray<TypeRow>([]),
    locations: new FormArray<TypeRow>([]),
  });

  private readonly value = toSignal(this.form.valueChanges);
  readonly pending = computed(() => {
    this.value();
    const saved = this.saved();
    if (!saved) return false;
    const { version: _version, ...change } = setupChange(this.form.getRawValue(), saved);
    return Object.keys(change).length > 0;
  });
  readonly groups = computed(() => {
    const saved = this.saved();
    return saved ? [
      { key: 'zones' as const, heading: UI.ZONES, help: UI.ZONES_HELP, items: this.items(saved.tiposZona, this.form.controls.zones) },
      { key: 'locations' as const, heading: UI.LOCATIONS, help: UI.LOCATIONS_HELP, items: this.items(saved.tiposUbicacion, this.form.controls.locations) },
    ] : [];
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loadError.set(null);
    this.saved.set(null);
    this.service.read().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: setup => this.apply(setup),
      error: (err: unknown) => this.loadError.set(inventarioErrorMessage(err, UI.LOAD_ERROR)),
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
    this.service.save(setupChange(this.form.getRawValue(), saved)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: setup => {
        this.saving.set(false);
        this.apply(setup);
        this.notice.set({ severity: 'success', text: UI.SAVED });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const conflict = (err as { codigoError?: string }).codigoError === 'INV-008';
        this.notice.set({ severity: 'error', text: conflict ? UI.VERSION_CONFLICT : codedErrorMessage(err, UI.SAVE_ERROR) });
        if (conflict) this.load();
      },
    });
  }

  // The row is tracked by its control: a saved or discarded form gets new controls and needs new inputs.
  private items(types: readonly WarehouseType[], rows: FormArray<TypeRow>) {
    return types.map((type, i) => ({ type, row: rows.at(i) }));
  }

  private apply(setup: WarehouseSetup): void {
    const { zones, locations } = this.form.controls;
    zones.clear({ emitEvent: false });
    locations.clear({ emitEvent: false });
    typeRows(setup.tiposZona).forEach(row => zones.push(row, { emitEvent: false }));
    typeRows(setup.tiposUbicacion).forEach(row => locations.push(row, { emitEvent: false }));
    this.saved.set(setup);
    this.form.patchValue({ mermaExigeApartar: setup.mermaExigeApartar, prioridadZona: setup.prioridadZona });
  }
}
