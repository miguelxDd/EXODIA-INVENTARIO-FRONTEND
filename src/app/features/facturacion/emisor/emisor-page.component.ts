import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal, Injector, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { FACTURACION_UI, MH_ENVIRONMENTS } from '@core/constants';
import { EmisorRequest, EmisorResponse, ModoNumeracion } from '@core/models';
import { EmisorService, SessionService } from '@core/services';
import { CredentialsNoticeComponent, isCredentialsMissing } from '../credentials-notice.component';
import { EstablishmentOriginComponent } from './establishment-origin.component';
import { documentNumberValidator, nullable, trimmed } from '../facturacion-form.utils';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { SvAddressComponent } from '@shared/components/sv-address/sv-address.component';
import { svAddressControls } from '@shared/forms/sv-address';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { serverFieldErrors } from '@core/utils/server-field-errors';

type IssuerForm = FormGroup<{
  nit: FormControl<string>;
  nrc: FormControl<string>;
  nombre: FormControl<string>;
  nombreComercial: FormControl<string>;
  codActividad: FormControl<string>;
  descActividad: FormControl<string>;
  tipoEstablecimiento: FormControl<string>;
  departamento: FormControl<string>;
  municipio: FormControl<string>;
  distrito: FormControl<string>;
  complemento: FormControl<string>;
  telefono: FormControl<string>;
  correo: FormControl<string>;
  codEstableMH: FormControl<string>;
  codEstable: FormControl<string>;
  codPuntoVentaMH: FormControl<string>;
  codPuntoVenta: FormControl<string>;
  modoNumeracion: FormControl<ModoNumeracion>;
  resolucionNumeracion: FormControl<string>;
}>;

const required = [Validators.required];
const ESTABLISHMENT_CODE = /^[MBSP]\d{3}$/i;
const POS_CODE = /^P\d{3}$/i;
const RESOLUTION_MODE: ModoNumeracion = 'POR_PUNTO_VENTA_Y_TIPO';

const resolutionRequired: ValidatorFn = control =>
  control.parent?.get('modoNumeracion')?.value === RESOLUTION_MODE && !control.value?.trim() ? { required: true } : null;

@Component({
  selector: 'app-emisor-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [FormFieldComponent, FormSectionComponent, SvAddressComponent,
    FormsModule, ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule,
    PasswordModule, ProgressSpinnerModule, SelectModule, ToastModule, CredentialsNoticeComponent,
    EstablishmentOriginComponent, RequiereDeshabilitarDirective,
  ],
  templateUrl: './emisor-page.component.html',
  styleUrl: './emisor-page.component.scss',
})
export class EmisorPageComponent implements OnInit {
  private readonly injector = inject(Injector);
  private readonly service = inject(EmisorService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly session = inject(SessionService);

  protected readonly ui = FACTURACION_UI.ISSUER;
  protected readonly canManage = computed(() => this.session.can('facturacion.emisor.gestionar'));
  protected readonly canRegisterCredentials = computed(() => this.session.can('facturacion.emisor.credenciales'));
  protected readonly formUi = FACTURACION_UI.FORM;
  protected readonly environments = MH_ENVIRONMENTS;

  protected readonly loading = signal(false);
  protected readonly loadError = signal('');
  protected readonly credentialsMissing = signal(false);
  protected readonly issuerId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  protected readonly submitted = signal(false);
  protected readonly issuers = signal<EmisorResponse[]>([]);

  protected readonly credentialsVisible = signal(false);
  protected readonly sendingCredentials = signal(false);
  protected readonly credentialsError = signal('');
  protected readonly credentialsSubmitted = signal(false);

  protected readonly form: IssuerForm = new FormGroup({
    nit: new FormControl('', { nonNullable: true, validators: required }),
    nrc: new FormControl('', { nonNullable: true }),
    nombre: new FormControl('', { nonNullable: true, validators: required }),
    nombreComercial: new FormControl('', { nonNullable: true }),
    codActividad: new FormControl('', { nonNullable: true, validators: required }),
    descActividad: new FormControl('', { nonNullable: true, validators: required }),
    tipoEstablecimiento: new FormControl('', { nonNullable: true }),
    ...svAddressControls(),
    telefono: new FormControl('', { nonNullable: true }),
    correo: new FormControl('', { nonNullable: true, validators: [Validators.email] }),
    codEstableMH: new FormControl('', { nonNullable: true }),
    codEstable: new FormControl('', { nonNullable: true, validators: [Validators.pattern(ESTABLISHMENT_CODE)] }),
    codPuntoVentaMH: new FormControl('', { nonNullable: true }),
    codPuntoVenta: new FormControl('', { nonNullable: true, validators: [Validators.pattern(POS_CODE)] }),
    modoNumeracion: new FormControl<ModoNumeracion>('CENTRALIZADA', { nonNullable: true }),
    resolucionNumeracion: new FormControl('', { nonNullable: true, validators: [resolutionRequired, Validators.maxLength(100)] }),
  }, { validators: (group: AbstractControl): ValidationErrors | null =>
    documentNumberValidator('36', (group as IssuerForm).controls.nit.value) });

  protected readonly credentialsForm = new FormGroup({
    ambiente: new FormControl('00', { nonNullable: true, validators: required }),
    usuarioHacienda: new FormControl('', { nonNullable: true, validators: required }),
    passwordHacienda: new FormControl('', { nonNullable: true, validators: required }),
    passwordPri: new FormControl('', { nonNullable: true, validators: required }),
  });

  protected readonly numberingModes = [...FACTURACION_UI.ISSUER.NUMBERING_MODES];
  protected readonly needsResolution = toSignal(
    this.form.controls.modoNumeracion.valueChanges.pipe(map(mode => mode === RESOLUTION_MODE)),
    { initialValue: false },
  );

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form, this.credentialsForm]);

  constructor() {
    effect(() => {
      const editable = this.canManage();
      untracked(() => (editable ? this.form.enable({ emitEvent: false }) : this.form.disable({ emitEvent: false })));
    });
  }

  ngOnInit(): void {
    this.form.controls.modoNumeracion.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.resolucionNumeracion.updateValueAndValidity());
    this.load();
  }

  protected retry(): void {
    this.load();
  }

  protected choose(id: number): void {
    const issuer = this.issuers().find(i => i.id === id);
    if (issuer) {
      this.apply(issuer);
    }
  }

  protected save(): void {
    if (!this.canManage()) return;
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    const request: EmisorRequest = {
      nit: v.nit.replace(/[-\s]/g, ''), nrc: nullable(v.nrc), nombre: trimmed(v.nombre),
      nombreComercial: nullable(v.nombreComercial), codActividad: trimmed(v.codActividad),
      descActividad: trimmed(v.descActividad), tipoEstablecimiento: nullable(v.tipoEstablecimiento),
      departamento: nullable(v.departamento), municipio: nullable(v.municipio), distrito: nullable(v.distrito),
      complemento: nullable(v.complemento),
      telefono: nullable(v.telefono), correo: nullable(v.correo), codEstableMH: nullable(v.codEstableMH),
      codEstable: nullable(v.codEstable)?.toUpperCase() ?? null, codPuntoVentaMH: nullable(v.codPuntoVentaMH),
      codPuntoVenta: nullable(v.codPuntoVenta)?.toUpperCase() ?? null, modoNumeracion: v.modoNumeracion,
      resolucionNumeracion: v.modoNumeracion === RESOLUTION_MODE ? nullable(v.resolucionNumeracion) : null,
    };
    const id = this.issuerId();
    this.saving.set(true);
    this.saveError.set('');
    (id ? this.service.update(id, request) : this.service.create(request))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.saving.set(false);
          this.load(result.id);
          this.messages.add({ severity: 'success', summary: this.ui.TITLE, detail: id ? this.ui.UPDATE_OK : this.ui.CREATE_OK });
        },
        error: (err: { userMessage?: string; codigoError?: string | null }) => {
          if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
          this.saving.set(false);
          this.credentialsMissing.set(isCredentialsMissing(err));
          this.saveError.set(err.userMessage || this.ui.SAVE_ERROR);
        },
      });
  }

  protected openCredentials(): void {
    if (!this.canRegisterCredentials()) return;
    this.credentialsError.set('');
    this.credentialsSubmitted.set(false);
    this.clearCredentials();
    this.credentialsVisible.set(true);
  }

  protected closeCredentials(): void {
    this.clearCredentials();
    this.credentialsVisible.set(false);
  }

  protected sendCredentials(): void {
    const id = this.issuerId();
    this.credentialsSubmitted.set(true);
    if (!id || this.credentialsForm.invalid) {
      this.credentialsForm.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const raw = this.credentialsForm.getRawValue();
    this.sendingCredentials.set(true);
    this.credentialsError.set('');
    this.service.registerCredentials(id, { ...raw, usuarioHacienda: raw.usuarioHacienda.trim() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.sendingCredentials.set(false);
          this.closeCredentials();
          this.messages.add({ severity: 'success', summary: this.ui.CREDENTIALS, detail: this.ui.CREDENTIALS_OK });
        },
        error: (err: { userMessage?: string }) => {
          this.sendingCredentials.set(false);
          this.clearCredentials();
          if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
          this.credentialsError.set(err.userMessage || this.ui.CREDENTIALS_ERROR);
        },
      });
  }

  protected invalid(name: keyof IssuerForm['controls']): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected get nitError(): boolean {
    return !!this.form.errors && (this.form.controls.nit.touched || this.submitted());
  }

  private clearCredentials(): void {
    this.credentialsForm.reset({ ambiente: '00', usuarioHacienda: '', passwordHacienda: '', passwordPri: '' });
  }

  private load(selectId?: number): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.loading.set(false);
        this.issuers.set(list);
        const current = list.find(i => i.id === (selectId ?? this.issuerId())) ?? list[0];
        if (current) {
          this.apply(current);
          this.openCredentialsFromQuery();
        }
      },
      error: (err: { userMessage?: string; codigoError?: string | null }) => {
        this.loading.set(false);
        this.credentialsMissing.set(isCredentialsMissing(err));
        this.loadError.set(err.userMessage || this.ui.LOAD_ERROR);
      },
    });
  }

  private openCredentialsFromQuery(): void {
    if (this.route.snapshot.queryParamMap.has('credenciales') && !this.credentialsVisible()) {
      this.openCredentials();
    }
  }

  private apply(e: EmisorResponse): void {
    this.issuerId.set(e.id);
    this.submitted.set(false);
    this.form.reset({
      nit: e.nit, nrc: e.nrc ?? '', nombre: e.nombre, nombreComercial: e.nombreComercial ?? '',
      codActividad: e.codActividad, descActividad: e.descActividad, tipoEstablecimiento: e.tipoEstablecimiento ?? '',
      departamento: e.departamento ?? '', municipio: e.municipio ?? '', distrito: e.distrito ?? '', complemento: e.complemento ?? '',
      telefono: e.telefono ?? '', correo: e.correo ?? '', codEstableMH: e.codEstableMH ?? '',
      codEstable: e.codEstable ?? '', codPuntoVentaMH: e.codPuntoVentaMH ?? '', codPuntoVenta: e.codPuntoVenta ?? '',
      modoNumeracion: e.modoNumeracion ?? 'CENTRALIZADA', resolucionNumeracion: e.resolucionNumeracion ?? '',
    });
  }
}
