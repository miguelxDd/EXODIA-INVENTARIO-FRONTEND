import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { RadioButtonModule } from 'primeng/radiobutton';
import { TabsModule } from 'primeng/tabs';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { INVENTORY_SETTINGS_UI, WAREHOUSE_SETUP_UI } from '@core/constants';
import { InventorySettings, InventorySettingsService } from '@core/services/inventory-settings.service';
import { codedErrorMessage, inventarioErrorMessage } from '@core/utils/inventario-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { changedSettings, inventorySettingsForm } from './inventory-settings.form';
import { WarehouseDefaultsComponent } from './warehouse-defaults.component';
import { WarehouseTypesComponent } from './warehouse-types.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { secondSignatureText } from '@core/utils/second-signature';

const TABS = ['exits', 'expiry', 'codes', 'approval', 'types', 'defaults'] as const;
type Tab = typeof TABS[number];

@Component({
  selector: 'app-inventory-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDeshabilitarDirective, DayTimePipe,
    ReactiveFormsModule, RouterLink, ButtonModule, InputNumberModule, InputTextModule, MessageModule, ProgressSpinnerModule,
    RadioButtonModule, TabsModule, ToggleSwitchModule, FormFieldComponent, FormSectionComponent, WarehouseTypesComponent, WarehouseDefaultsComponent,
  ],
  templateUrl: './inventory-settings-page.component.html',
  styles: `
    .switch-row, .radio-row { display: flex; gap: 0.75rem; align-items: flex-start; }
    .switch-row div, .radio-row div { display: flex; flex-direction: column; gap: 0.25rem; }
    .form-actions[hidden] { display: none; }
    .retry { display: inline-block; margin-top: 0.75rem; }
  `,
})
export class InventorySettingsPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly service = inject(InventorySettingsService);

  private readonly route = inject(ActivatedRoute);

  readonly ui = INVENTORY_SETTINGS_UI;
  readonly approvalHelp = secondSignatureText(this.ui.APPROVAL.HELP, this.ui.APPROVAL.HELP_EXEMPT);
  readonly warehouseUi = WAREHOUSE_SETUP_UI;
  readonly form = inventorySettingsForm();
  readonly tab = signal<Tab>(TABS.find(t => t === this.route.snapshot.queryParamMap.get('seccion')) ?? 'exits');
  // The warehouse sections keep their own unsaved values, so they stay alive once opened.
  readonly opened = linkedSignal<Tab, ReadonlySet<Tab>>({
    source: this.tab,
    computation: (tab, previous) => new Set([...(previous?.value ?? []), tab]),
  });
  readonly generalTab = computed(() => this.tab() !== 'types' && this.tab() !== 'defaults');
  readonly saved = signal<InventorySettings | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly notice = signal<{ severity: 'success' | 'error' | 'info'; text: string } | null>(null);

  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  readonly pending = computed(() => {
    this.value();
    const saved = this.saved();
    return !!saved && Object.keys(changedSettings(this.form, saved)).length > 0;
  });
  readonly preview = computed(() => {
    const { barcodePrefijo, barcodeLongitudPadding } = this.value();
    const digits = Math.min(Math.max(barcodeLongitudPadding ?? 1, 1), 18);
    return `${barcodePrefijo ?? ''}${'1'.padStart(digits, '0')}`;
  });
  readonly overThreshold = computed(() => this.value().ajusteAprobacion === 'SOBRE_UMBRAL');
  readonly thresholdMissing = computed(() => {
    this.value();
    return this.form.hasError('thresholdRequired');
  });
  readonly criticalOver = computed(() => {
    this.value();
    return this.form.hasError('criticalOverAlert');
  });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.load();
  }

  load(): void {
    this.loadError.set(null);
    this.saved.set(null);
    this.service.settings().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => this.apply(settings),
      error: (err: unknown) => this.loadError.set(inventarioErrorMessage(err, INVENTORY_SETTINGS_UI.LOAD_ERROR)),
    });
  }

  discard(): void {
    this.notice.set(null);
    this.apply(this.saved()!);
  }

  save(): void {
    const saved = this.saved();
    if (!saved || this.saving() || !this.generalTab()) return;
    this.notice.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.showFirstInvalidTab();
      this.notice.set({ severity: 'error', text: INVENTORY_SETTINGS_UI.INVALID });
      focusFirstError(this.injector);
      return;
    }
    const change = changedSettings(this.form, saved);
    if (!Object.keys(change).length) {
      this.notice.set({ severity: 'info', text: INVENTORY_SETTINGS_UI.UNCHANGED });
      return;
    }
    this.saving.set(true);
    this.service.update(change).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => {
        this.saving.set(false);
        this.apply(settings);
        this.notice.set({ severity: 'success', text: INVENTORY_SETTINGS_UI.SAVED });
      },
      error: (err: unknown) => {
    if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.notice.set({ severity: 'error', text: codedErrorMessage(err, INVENTORY_SETTINGS_UI.SAVE_ERROR) });
      },
    });
  }

  private apply(settings: InventorySettings): void {
    const complete: InventorySettings = {
      ...settings,
      ajusteAprobacion: settings.ajusteAprobacion ?? 'NUNCA',
      ajusteUmbralUnidades: settings.ajusteUmbralUnidades ?? null,
      ajusteUmbralValor: settings.ajusteUmbralValor ?? null,
    };
    this.saved.set(complete);
    this.form.reset(complete);
  }

  private showFirstInvalidTab(): void {
    const controls = this.form.controls;
    if (controls.expiracionReservaHoras.invalid) this.tab.set('exits');
    else if (controls.diasAlertaVencimiento.invalid || controls.diasAlertaCritica.invalid || this.criticalOver()) this.tab.set('expiry');
    else if (controls.ajusteUmbralUnidades.invalid || controls.ajusteUmbralValor.invalid || this.thresholdMissing()) this.tab.set('approval');
    else this.tab.set('codes');
  }
}
