import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { ADMINISTRACION_UI } from '@core/constants';
import type { EmpresaRequest, EmpresaResponse } from '@core/models';
import { EmpresaService, SessionService } from '@core/services';
import { adminErrorMessage } from '../admin-errors';

type CompanyForm = FormGroup<{
  codigo: FormControl<string>;
  razonSocial: FormControl<string>;
  nombreComercial: FormControl<string>;
  nit: FormControl<string>;
  nrc: FormControl<string>;
  giro: FormControl<string>;
  direccion: FormControl<string>;
  telefono: FormControl<string>;
  correo: FormControl<string>;
}>;

const nonNull = { nonNullable: true } as const;

@Component({
  selector: 'app-empresa-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, ProgressSpinnerModule, TagModule, TextareaModule, ToastModule],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      @if (company(); as c) {
        <p-tag [value]="c.activo ? ui.ACTIVE : ui.INACTIVE" [severity]="c.activo ? 'success' : 'secondary'" />
      }
    </div>

    @if (loading()) {
      <div class="loading-center" role="status" aria-live="polite"><p-progressSpinner strokeWidth="3" /></div>
    } @else if (loadError()) {
      <p-message severity="error" [text]="loadError()" />
      <p-button class="retry" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
    } @else {
      <form class="company-form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (saveError()) {
          <p-message severity="error" [text]="saveError()" />
        }
        <div class="form-grid">
          <div class="form-field">
            <label for="emp-codigo">{{ labels.codigo }}</label>
            <input id="emp-codigo" pInputText formControlName="codigo" maxlength="20" autocomplete="off" aria-describedby="emp-codigo-help" />
            <small id="emp-codigo-help" class="field-hint">{{ ui.CODE_HELP }}</small>
            @if (showError('codigo')) { <small class="field-error">{{ common.REQUIRED }}</small> }
          </div>
          <div class="form-field">
            <label for="emp-razon">{{ labels.razonSocial }}</label>
            <input id="emp-razon" pInputText formControlName="razonSocial" maxlength="250" autocomplete="off" />
            @if (showError('razonSocial')) { <small class="field-error">{{ common.REQUIRED }}</small> }
          </div>
          <div class="form-field">
            <label for="emp-comercial">{{ labels.nombreComercial }}</label>
            <input id="emp-comercial" pInputText formControlName="nombreComercial" maxlength="250" autocomplete="off" />
          </div>
          <div class="form-field">
            <label for="emp-nit">{{ labels.nit }}</label>
            <input id="emp-nit" pInputText formControlName="nit" maxlength="20" autocomplete="off" />
          </div>
          <div class="form-field">
            <label for="emp-nrc">{{ labels.nrc }}</label>
            <input id="emp-nrc" pInputText formControlName="nrc" maxlength="20" autocomplete="off" />
          </div>
          <div class="form-field">
            <label for="emp-giro">{{ labels.giro }}</label>
            <input id="emp-giro" pInputText formControlName="giro" maxlength="250" autocomplete="off" />
          </div>
          <div class="form-field wide">
            <label for="emp-direccion">{{ labels.direccion }}</label>
            <textarea id="emp-direccion" pTextarea formControlName="direccion" rows="2" maxlength="400"></textarea>
          </div>
          <div class="form-field">
            <label for="emp-telefono">{{ labels.telefono }}</label>
            <input id="emp-telefono" pInputText formControlName="telefono" maxlength="30" autocomplete="off" inputmode="tel" />
          </div>
          <div class="form-field">
            <label for="emp-correo">{{ labels.correo }}</label>
            <input id="emp-correo" pInputText formControlName="correo" maxlength="150" autocomplete="off" inputmode="email" />
            @if (showError('correo')) { <small class="field-error">{{ common.INVALID_EMAIL }}</small> }
          </div>
        </div>
        <div class="form-actions">
          <p-button type="button" [label]="common.DISCARD" severity="secondary" [outlined]="true"
            [disabled]="form.pristine || saving()" (onClick)="reset()" />
          <p-button type="submit" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()" [disabled]="form.pristine" />
        </div>
      </form>
    }
  `,
  styles: `
    .company-form { display: flex; flex-direction: column; gap: 1rem; max-width: 56rem; }
    .wide { grid-column: 1 / -1; }
    .field-hint { color: var(--p-text-muted-color); }
    .field-error { color: var(--p-red-500); }
    .form-actions { display: flex; flex-wrap: wrap; gap: 0.75rem; justify-content: flex-end; }
    .retry { display: inline-block; margin-top: 0.75rem; }
  `,
})
export class EmpresaPageComponent implements OnInit {
  private readonly service = inject(EmpresaService);
  private readonly session = inject(SessionService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = ADMINISTRACION_UI.COMPANY;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly labels = ADMINISTRACION_UI.COMPANY.FIELDS;
  readonly company = signal<EmpresaResponse | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly submitted = signal(false);

  readonly form: CompanyForm = new FormGroup({
    codigo: new FormControl('', { ...nonNull, validators: [Validators.required, Validators.maxLength(20)] }),
    razonSocial: new FormControl('', { ...nonNull, validators: [Validators.required, Validators.maxLength(250)] }),
    nombreComercial: new FormControl('', { ...nonNull, validators: [Validators.maxLength(250)] }),
    nit: new FormControl('', { ...nonNull, validators: [Validators.maxLength(20)] }),
    nrc: new FormControl('', { ...nonNull, validators: [Validators.maxLength(20)] }),
    giro: new FormControl('', { ...nonNull, validators: [Validators.maxLength(250)] }),
    direccion: new FormControl('', { ...nonNull, validators: [Validators.maxLength(400)] }),
    telefono: new FormControl('', { ...nonNull, validators: [Validators.maxLength(30)] }),
    correo: new FormControl('', { ...nonNull, validators: [Validators.email, Validators.maxLength(150)] }),
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const id = this.session.companyId();
    if (id === undefined) {
      this.loading.set(false);
      this.loadError.set(this.ui.NO_SESSION);
      return;
    }
    this.loading.set(true);
    this.loadError.set('');
    this.service.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: company => {
        this.apply(company);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(adminErrorMessage(error, this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  showError(name: keyof CompanyForm['controls']): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  reset(): void {
    const company = this.company();
    if (company) this.apply(company);
    this.submitted.set(false);
    this.saveError.set('');
  }

  save(): void {
    const company = this.company();
    this.submitted.set(true);
    if (!company || this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const blank = (text: string): string | null => text.trim() || null;
    const request: EmpresaRequest = {
      codigo: value.codigo.trim(),
      razonSocial: value.razonSocial.trim(),
      nombreComercial: blank(value.nombreComercial),
      nit: blank(value.nit),
      nrc: blank(value.nrc),
      giro: blank(value.giro),
      direccion: blank(value.direccion),
      telefono: blank(value.telefono),
      correo: blank(value.correo),
    };
    this.saving.set(true);
    this.saveError.set('');
    this.service.update(company.id, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.apply(updated);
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

  private apply(company: EmpresaResponse): void {
    this.company.set(company);
    this.form.reset({
      codigo: company.codigo,
      razonSocial: company.razonSocial,
      nombreComercial: company.nombreComercial ?? '',
      nit: company.nit ?? '',
      nrc: company.nrc ?? '',
      giro: company.giro ?? '',
      direccion: company.direccion ?? '',
      telefono: company.telefono ?? '',
      correo: company.correo ?? '',
    });
  }
}
