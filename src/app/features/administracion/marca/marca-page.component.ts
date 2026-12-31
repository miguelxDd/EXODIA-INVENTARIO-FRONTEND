import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, OnInit, computed, effect, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { ADMINISTRACION_UI, LOGO_RULES } from '@core/constants';
import { HttpErrorResponse } from '@angular/common/http';
import type { LogoType, MarcaRequest, MarcaResponse } from '@core/models';
import { AppearanceService, BrandingService } from '@core/services';
import { readApiError } from '@core/utils/api-error';
import { brandErrorMessage, logoFileProblem, warningSeverity } from './logo-rules';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { SessionService } from '@core/services/session.service';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { serverFieldErrors } from '@core/utils/server-field-errors';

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
  retry: boolean;
  warnings: string[];
}

const HEX = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;
const DEFAULT_PRIMARY = '#4f46e5';
const DEFAULT_SECONDARY = '#64748b';
const nonNull = { nonNullable: true } as const;
const emptyLogo = (): LogoState => ({ url: null, loading: false, error: '', retry: false, warnings: [] });

@Component({
  selector: 'app-marca-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [FormFieldComponent, FormSectionComponent, ReactiveFormsModule, RouterLink, ButtonModule, ConfirmDialogModule, InputTextModule, MessageModule, ProgressSpinnerModule, TextareaModule, ToastModule, RequiereDeshabilitarDirective],
  templateUrl: './marca-page.component.html',
  styleUrl: './marca-page.component.scss',
})
export class MarcaPageComponent implements OnInit, OnDestroy {
  private readonly injector = inject(Injector);
  private readonly service = inject(BrandingService);
  private readonly appearance = inject(AppearanceService);
  private readonly messages = inject(MessageService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);

  readonly ui = ADMINISTRACION_UI.BRAND;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly labels = ADMINISTRACION_UI.BRAND.FIELDS;
  readonly rules = LOGO_RULES;
  readonly warningSeverity = warningSeverity;
  private readonly logoRequests: Record<LogoType, number> = { principal: 0, reducido: 0 };
  readonly brand = signal<MarcaResponse | null>(null);
  readonly documentName = signal('');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly submitted = signal(false);
  readonly logos = signal<Record<LogoType, LogoState>>({ principal: emptyLogo(), reducido: emptyLogo() });
  readonly uploading = signal<LogoType | null>(null);
  readonly removing = signal<LogoType | null>(null);
  readonly canEdit = computed(() => this.session.can('configuracion.marca.editar'));
  readonly busy = computed(() => this.uploading() !== null || this.removing() !== null);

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
  readonly logoCards = computed(() => {
    const pending = this.brand()?.logosPendientes ?? [];
    const card = (type: LogoType, label: string, help: string, present: boolean | undefined) =>
      ({ type, label, help, present, state: this.logos()[type], pending: pending.find(item => item.tipo === type) });
    return [
      card('principal', this.ui.LOGO_MAIN, this.ui.LOGO_MAIN_HELP, this.brand()?.tieneLogo),
      card('reducido', this.ui.LOGO_SMALL, this.ui.LOGO_SMALL_HELP, this.brand()?.tieneLogoReducido),
    ];
  });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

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
        this.loadLogos(brand);
      },
      error: error => {
        this.loadError.set(brandErrorMessage(error, this.ui.LOAD_ERROR));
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
      version: this.brand()?.version,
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
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        const message = brandErrorMessage(error, this.ui.SAVE_ERROR);
        const conflict = readApiError(error).estado === 409;
        this.saveError.set(conflict ? `${message} ${this.ui.SAVE_CONFLICT}` : message);
        this.saving.set(false);
        if (conflict) this.refresh();
      },
    });
  }

  onFileSelected(type: LogoType, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = logoFileProblem(file);
    if (problem) {
      this.patchLogo(type, { error: problem, retry: false, warnings: [] });
      return;
    }
    this.uploading.set(type);
    this.patchLogo(type, { error: '', retry: false, warnings: [] });
    this.service.uploadLogo(type, file).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.brand.set(result);
        this.uploading.set(null);
        // The server may have rewritten the file, so the stored one is shown instead of the local one.
        this.setLogoUrl(type, null);
        this.patchLogo(type, { warnings: result.advertencias ?? [] });
        this.loadLogo(type, true, Date.now());
        this.messages.add({ severity: 'success', summary: this.ui.LOGO_UPLOAD_SUCCESS, life: 4000 });
      },
      error: (error: HttpErrorResponse) => {
        this.uploading.set(null);
        const message = brandErrorMessage(error, this.ui.LOGO_UPLOAD_ERROR);
        const conflict = readApiError(error).estado === 409;
        this.patchLogo(type, { error: conflict ? `${message} ${this.ui.LOGO_CONFLICT}` : message });
        if (conflict) this.refresh();
      },
    });
  }

  confirmRemove(type: LogoType, label: string): void {
    this.confirmation.confirm({
      header: this.ui.LOGO_REMOVE_TITLE(label),
      message: this.ui.LOGO_REMOVE_CONFIRM,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.LOGO_REMOVE,
      rejectLabel: this.common.CANCEL,
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.removeLogo(type),
    });
  }

  private removeLogo(type: LogoType): void {
    this.removing.set(type);
    this.patchLogo(type, { error: '', retry: false });
    this.service.removeLogo(type).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: brand => {
        this.brand.set(brand);
        this.removing.set(null);
        this.patchLogo(type, { warnings: [] });
        this.loadLogo(type, false);
        this.messages.add({ severity: 'success', summary: this.ui.LOGO_REMOVE_SUCCESS, life: 4000 });
      },
      error: (error: HttpErrorResponse) => {
        this.removing.set(null);
        const message = brandErrorMessage(error, this.ui.LOGO_REMOVE_ERROR);
        const conflict = readApiError(error).estado === 409;
        this.patchLogo(type, { error: conflict ? `${message} ${this.ui.LOGO_REMOVE_CONFLICT}` : message });
        if (conflict) this.refresh();
      },
    });
  }

  retryLogo(type: LogoType): void {
    this.loadLogo(type, true, Date.now());
  }

  // Reloads after a conflict without discarding the fields the user has edited.
  private refresh(): void {
    this.service.current().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: brand => {
        const edits = Object.entries(this.form.controls)
          .filter(([, control]) => control.dirty)
          .map(([name, control]) => ({ name: name as keyof BrandForm['controls'], value: control.value }));
        this.apply(brand);
        for (const { name, value } of edits) {
          this.form.controls[name].setValue(value);
          this.form.controls[name].markAsDirty();
        }
        this.loadLogos(brand, Date.now());
      },
      error: error => this.saveError.set(brandErrorMessage(error, this.ui.LOAD_ERROR)),
    });
  }

  private loadLogos(brand: MarcaResponse, version?: number): void {
    this.loadLogo('principal', brand.tieneLogo, version);
    this.loadLogo('reducido', brand.tieneLogoReducido, version);
  }

  private loadLogo(type: LogoType, present: boolean, version?: number): void {
    const request = ++this.logoRequests[type];
    if (!present) {
      this.setLogoUrl(type, null);
      this.patchLogo(type, { loading: false });
      return;
    }
    // A successful load clears its own failure, never an upload message.
    const failedBefore = this.logos()[type].retry;
    this.patchLogo(type, { loading: true, retry: false, ...(failedBefore ? { error: '' } : {}) });
    this.service.logo(type, version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        if (request !== this.logoRequests[type]) return;
        this.setLogoUrl(type, URL.createObjectURL(blob));
        this.patchLogo(type, { loading: false });
      },
      error: error => {
        if (request !== this.logoRequests[type]) return;
        const missing = readApiError(error).estado === 404;
        this.setLogoUrl(type, null);
        this.patchLogo(type, {
          loading: false,
          retry: !missing,
          ...(missing ? {} : { error: brandErrorMessage(error, this.ui.LOGO_LOAD_ERROR) }),
        });
      },
    });
  }

  private setLogoUrl(type: LogoType, url: string | null): void {
    const previous = this.logos()[type].url;
    if (previous) URL.revokeObjectURL(previous);
    this.patchLogo(type, { url });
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
