import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ToastModule } from 'primeng/toast';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { ADMINISTRACION_UI } from '@core/constants';
import type {
  AparienciaRequest, AparienciaResponse, Densidad, ModoColor, NavegacionDisposicion, Redondeo,
} from '@core/models';
import { AppearanceService, BrandingService } from '@core/services';
import { GS_SUBSTITUTES } from '@core/services/scan/reader-preferences.service';
import { contrastChecks, effectiveColor, normalizeHex } from '@core/utils/appearance-theme';
import { adminErrorMessage } from '../admin-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

type AppearanceForm = FormGroup<{
  usarColoresMarca: FormControl<boolean>;
  colorPrimario: FormControl<string>;
  colorSecundario: FormControl<string>;
  modoColor: FormControl<ModoColor>;
  densidad: FormControl<Densidad>;
  redondeo: FormControl<Redondeo>;
  navegacion: FormControl<NavegacionDisposicion>;
  menuColapsado: FormControl<boolean>;
  sustitutoGs1: FormControl<string>;
}>;

type ColorField = 'colorPrimario' | 'colorSecundario';

const HEX = /^#[0-9A-Fa-f]{6}$/;
const FALLBACK_SWATCH = '#4f46e5';
const nonNull = { nonNullable: true } as const;
const optionalHex = { ...nonNull, validators: [Validators.pattern(HEX)] };

@Component({
  selector: 'app-apariencia-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [FormFieldComponent, FormSectionComponent, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, ProgressSpinnerModule, SelectButtonModule, SelectModule, ToastModule, ToggleSwitchModule],
  templateUrl: './apariencia-page.component.html',
  styleUrl: './apariencia-page.component.scss',
})
export class AparienciaPageComponent implements OnInit, OnDestroy {
  private readonly appearance = inject(AppearanceService);
  private readonly branding = inject(BrandingService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = ADMINISTRACION_UI.APPEARANCE;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly options = {
    modoColor: [...ADMINISTRACION_UI.APPEARANCE.OPTIONS.modoColor],
    densidad: [...ADMINISTRACION_UI.APPEARANCE.OPTIONS.densidad],
    redondeo: [...ADMINISTRACION_UI.APPEARANCE.OPTIONS.redondeo],
    navegacion: [...ADMINISTRACION_UI.APPEARANCE.OPTIONS.navegacion],
  };
  readonly substitutes = [
    { label: ADMINISTRACION_UI.APPEARANCE.NO_SUBSTITUTE, value: '' },
    ...GS_SUBSTITUTES.map(value => ({ label: value, value })),
  ];
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly conflict = signal(false);
  readonly submitted = signal(false);
  readonly saved = signal<AparienciaResponse | null>(null);
  private readonly brandColors = signal<{ primary: string | null; secondary: string | null }>({ primary: null, secondary: null });

  readonly form: AppearanceForm = new FormGroup({
    usarColoresMarca: new FormControl(false, nonNull),
    colorPrimario: new FormControl('', optionalHex),
    colorSecundario: new FormControl('', optionalHex),
    modoColor: new FormControl<ModoColor>('SISTEMA', nonNull),
    densidad: new FormControl<Densidad>('COMODA', nonNull),
    redondeo: new FormControl<Redondeo>('MEDIO', nonNull),
    navegacion: new FormControl<NavegacionDisposicion>('LATERAL', nonNull),
    menuColapsado: new FormControl(false, nonNull),
    sustitutoGs1: new FormControl('', nonNull),
  });

  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  readonly usesBrand = computed(() => !!this.values().usarColoresMarca);
  readonly primarySwatch = computed(() => normalizeHex(this.values().colorPrimario) ?? this.effectivePrimary() ?? FALLBACK_SWATCH);
  readonly secondarySwatch = computed(() => normalizeHex(this.values().colorSecundario) ?? this.effectiveSecondary() ?? FALLBACK_SWATCH);
  readonly checks = computed(() => {
    const checks = contrastChecks(this.values().colorPrimario ?? '', this.values().modoColor ?? 'SISTEMA');
    return checks.map(check => ({
      ...check,
      label: this.ui.CONTRAST_MODE[check.mode],
      ratioText: this.ui.CONTRAST_RATIO(check.ratio),
      status: check.ok ? this.ui.CONTRAST_OK : this.ui.CONTRAST_FAIL,
    }));
  });
  readonly contrastWarning = computed(() => {
    const failing = this.checks().filter(check => !check.ok).map(check => check.label.toLowerCase());
    return failing.length ? this.ui.CONTRAST_WARNING(failing.join(' y ')) : '';
  });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.updatePreview());
  }

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.appearance.restore();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.conflict.set(false);
    this.saveError.set('');
    this.branding.current().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: brand => this.brandColors.set({ primary: brand.colorPrimario, secondary: brand.colorSecundario }),
      error: () => this.brandColors.set({ primary: null, secondary: null }),
    });
    this.appearance.current().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => {
        this.apply(settings);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(adminErrorMessage(error, this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  showColorError(name: ColorField): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  setColor(name: ColorField, event: Event): void {
    const control = this.form.controls[name];
    control.markAsDirty();
    control.setValue((event.target as HTMLInputElement).value.toUpperCase());
  }

  discard(): void {
    const settings = this.saved();
    if (settings) this.apply(settings);
    this.submitted.set(false);
    this.saveError.set('');
    this.conflict.set(false);
    this.appearance.restore();
  }

  save(): void {
    this.submitted.set(true);
    const settings = this.saved();
    if (this.saving() || !settings) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const request: AparienciaRequest = {
      ...value,
      colorPrimario: value.colorPrimario.trim() || null,
      colorSecundario: value.colorSecundario.trim() || null,
      version: settings.version,
    };
    this.saving.set(true);
    this.saveError.set('');
    this.conflict.set(false);
    this.appearance.save(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.apply(response);
        this.saving.set(false);
        this.submitted.set(false);
        this.messages.add({ severity: 'success', summary: this.ui.SAVE_SUCCESS, life: 4000 });
      },
      error: error => {
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.conflict.set(error?.status === 409);
        this.saveError.set(this.saveMessage(error));
      },
    });
  }

  private saveMessage(error: { status?: number; userMessage?: string }): string {
    if (error?.status === 409) return this.ui.CONFLICT;
    if (error?.status === 422 && error.userMessage) return error.userMessage;
    return adminErrorMessage(error, this.ui.SAVE_ERROR);
  }

  private effectivePrimary(): string | null {
    return effectiveColor(this.usesBrand(), this.brandColors().primary, null);
  }

  private effectiveSecondary(): string | null {
    return effectiveColor(this.usesBrand(), this.brandColors().secondary, null);
  }

  private updatePreview(): void {
    const saved = this.saved();
    if (!saved || this.form.pristine) {
      this.appearance.restore();
      return;
    }
    const value = this.form.getRawValue();
    const brand = this.brandColors();
    this.appearance.preview({
      ...saved,
      ...value,
      colorPrimarioEfectivo: effectiveColor(value.usarColoresMarca, brand.primary, value.colorPrimario),
      colorSecundarioEfectivo: effectiveColor(value.usarColoresMarca, brand.secondary, value.colorSecundario),
    });
  }

  private apply(settings: AparienciaResponse): void {
    this.saved.set(settings);
    this.form.reset({
      usarColoresMarca: settings.usarColoresMarca,
      colorPrimario: settings.colorPrimario ?? '',
      colorSecundario: settings.colorSecundario ?? '',
      modoColor: settings.modoColor,
      densidad: settings.densidad,
      redondeo: settings.redondeo,
      navegacion: settings.navegacion,
      menuColapsado: settings.menuColapsado,
      sustitutoGs1: settings.sustitutoGs1 ?? '',
    });
  }
}
