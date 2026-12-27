import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, OnInit, computed, effect, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { ADMINISTRACION_UI, LOGO_RULES } from '@core/constants';
import type { LogoType, MarcaRequest, MarcaResponse } from '@core/models';
import { AppearanceService, BrandingService } from '@core/services';
import { adminErrorMessage } from '../admin-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

type BrandForm = FormGroup<{
  eslogan: FormControl<string>;
  colorPrimario: FormControl<string>;
  colorSecundario: FormControl<string>;
  web: FormControl<string>;
  telefono: FormControl<string>;
  correoSoporte: FormControl<string>;
  piePaginaDocumentos: FormControl<string>;
  terminosCondiciones: FormControl<string>;
}>;

interface LogoState {
  url: string | null;
  loading: boolean;
  error: string;
}

const HEX = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;
const DEFAULT_PRIMARY = '#4f46e5';
const DEFAULT_SECONDARY = '#64748b';
const nonNull = { nonNullable: true } as const;
const emptyLogo = (): LogoState => ({ url: null, loading: false, error: '' });

@Component({
  selector: 'app-marca-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [FormFieldComponent, FormSectionComponent, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, ProgressSpinnerModule, TextareaModule, ToastModule],
  templateUrl: './marca-page.component.html',
  styleUrl: './marca-page.component.scss',
})
export class MarcaPageComponent implements OnInit, OnDestroy {
  private readonly injector = inject(Injector);
  private readonly service = inject(BrandingService);
  private readonly appearance = inject(AppearanceService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = ADMINISTRACION_UI.BRAND;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly labels = ADMINISTRACION_UI.BRAND.FIELDS;
  readonly rules = LOGO_RULES;
  readonly brand = signal<MarcaResponse | null>(null);
  readonly documentName = signal('');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly submitted = signal(false);
  readonly logos = signal<Record<LogoType, LogoState>>({ principal: emptyLogo(), reducido: emptyLogo() });
  readonly uploading = signal<LogoType | null>(null);

  readonly form: BrandForm = new FormGroup({
    eslogan: new FormControl('', { ...nonNull, validators: [Validators.maxLength(300)] }),
    colorPrimario: new FormControl(DEFAULT_PRIMARY, { ...nonNull, validators: [Validators.pattern(HEX)] }),
    colorSecundario: new FormControl(DEFAULT_SECONDARY, { ...nonNull, validators: [Validators.pattern(HEX)] }),
    web: new FormControl('', { ...nonNull, validators: [Validators.maxLength(200)] }),
    telefono: new FormControl('', { ...nonNull, validators: [Validators.maxLength(30)] }),
    correoSoporte: new FormControl('', { ...nonNull, validators: [Validators.email, Validators.maxLength(150)] }),
    piePaginaDocumentos: new FormControl('', { ...nonNull, validators: [Validators.maxLength(500)] }),
    terminosCondiciones: new FormControl('', { ...nonNull, validators: [Validators.maxLength(4000)] }),
  });

  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  readonly previewPrimary = computed(() => this.validColor(this.values().colorPrimario, DEFAULT_PRIMARY));
  readonly previewSecondary = computed(() => this.validColor(this.values().colorSecundario, DEFAULT_SECONDARY));
  readonly previewSlogan = computed(() => (this.values().eslogan ?? '').trim() || this.ui.PREVIEW_SLOGAN_EMPTY);
  readonly previewFooter = computed(() => (this.values().piePaginaDocumentos ?? '').trim() || this.ui.PREVIEW_FOOTER_EMPTY);
  private readonly livePreview = effect(() => {
    const primary = this.previewPrimary();
    const secondary = this.previewSecondary();
    if (this.brand()) this.appearance.previewBrandColors(primary, secondary);
  });
  readonly logoCards = computed(() => [
    { type: 'principal' as LogoType, label: this.ui.LOGO_MAIN, help: this.ui.LOGO_MAIN_HELP, state: this.logos().principal },
    { type: 'reducido' as LogoType, label: this.ui.LOGO_SMALL, help: this.ui.LOGO_SMALL_HELP, state: this.logos().reducido },
  ]);

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.appearance.restore();
    this.revokeAll();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.current().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: brand => {
        this.apply(brand);
        this.loading.set(false);
        this.loadLogo('principal', brand.tieneLogo);
        this.loadLogo('reducido', brand.tieneLogoReducido);
      },
      error: error => {
        this.loadError.set(adminErrorMessage(error, this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
    this.service.documentProfile().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: profile => this.documentName.set(profile.nombreComercial || profile.razonSocial),
      error: () => this.documentName.set(''),
    });
  }

  setColor(name: 'colorPrimario' | 'colorSecundario', event: Event): void {
    const control = this.form.controls[name];
    control.setValue((event.target as HTMLInputElement).value);
    control.markAsDirty();
  }

  colorValue(name: 'colorPrimario' | 'colorSecundario'): string {
    return name === 'colorPrimario' ? this.previewPrimary() : this.previewSecondary();
  }

  reset(): void {
    const brand = this.brand();
    if (brand) this.apply(brand);
    this.submitted.set(false);
    this.saveError.set('');
  }

  save(): void {
    this.submitted.set(true);
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    const blank = (text: string): string | null => text.trim() || null;
    const request: MarcaRequest = {
      eslogan: blank(value.eslogan),
      colorPrimario: blank(value.colorPrimario),
      colorSecundario: blank(value.colorSecundario),
      web: blank(value.web),
      telefono: blank(value.telefono),
      correoSoporte: blank(value.correoSoporte),
      piePaginaDocumentos: blank(value.piePaginaDocumentos),
      terminosCondiciones: blank(value.terminosCondiciones),
    };
    this.saving.set(true);
    this.saveError.set('');
    this.service.update(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: brand => {
        this.apply(brand);
        this.saving.set(false);
        this.submitted.set(false);
        this.messages.add({ severity: 'success', summary: this.ui.SAVE_SUCCESS, life: 4000 });
      },
      error: error => {
        this.saveError.set(adminErrorMessage(error, this.ui.SAVE_ERROR));
        this.saving.set(false);
      },
    });
  }

  onFileSelected(type: LogoType, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = this.validateLogo(file);
    if (problem) {
      this.patchLogo(type, { error: problem });
      return;
    }
    this.uploading.set(type);
    this.patchLogo(type, { error: '' });
    this.service.uploadLogo(type, file).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: brand => {
        this.brand.set(brand);
        this.uploading.set(null);
        this.setLogoUrl(type, URL.createObjectURL(file));
        this.messages.add({ severity: 'success', summary: this.ui.LOGO_UPLOAD_SUCCESS, life: 4000 });
      },
      error: error => {
        this.uploading.set(null);
        this.patchLogo(type, { error: adminErrorMessage(error, this.ui.LOGO_UPLOAD_ERROR) });
      },
    });
  }

  private validateLogo(file: File): string {
    const allowed: readonly string[] = LOGO_RULES.TYPES;
    if (!allowed.includes(file.type.toLowerCase())) return this.ui.LOGO_BAD_TYPE;
    if (file.size > LOGO_RULES.MAX_BYTES) return this.ui.LOGO_TOO_BIG;
    return '';
  }

  private loadLogo(type: LogoType, present: boolean): void {
    if (!present) return;
    this.patchLogo(type, { loading: true, error: '' });
    this.service.logo(type).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.setLogoUrl(type, URL.createObjectURL(blob));
        this.patchLogo(type, { loading: false });
      },
      error: () => this.patchLogo(type, { loading: false, error: this.ui.LOGO_LOAD_ERROR }),
    });
  }

  private setLogoUrl(type: LogoType, url: string): void {
    const previous = this.logos()[type].url;
    if (previous) URL.revokeObjectURL(previous);
    this.patchLogo(type, { url, error: '' });
  }

  private patchLogo(type: LogoType, patch: Partial<LogoState>): void {
    this.logos.update(current => ({ ...current, [type]: { ...current[type], ...patch } }));
  }

  private revokeAll(): void {
    for (const logo of Object.values(this.logos())) {
      if (logo.url) URL.revokeObjectURL(logo.url);
    }
  }

  private validColor(value: string | undefined, fallback: string): string {
    return value && HEX.test(value) ? value : fallback;
  }

  private apply(brand: MarcaResponse): void {
    this.brand.set(brand);
    this.form.reset({
      eslogan: brand.eslogan ?? '',
      colorPrimario: brand.colorPrimario ?? DEFAULT_PRIMARY,
      colorSecundario: brand.colorSecundario ?? DEFAULT_SECONDARY,
      web: brand.web ?? '',
      telefono: brand.telefono ?? '',
      correoSoporte: brand.correoSoporte ?? '',
      piePaginaDocumentos: brand.piePaginaDocumentos ?? '',
      terminosCondiciones: brand.terminosCondiciones ?? '',
    });
  }
}
