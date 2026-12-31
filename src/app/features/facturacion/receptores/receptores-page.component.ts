import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { DOCUMENT_ID_TYPES, FACTURACION_UI } from '@core/constants';
import { ReceptorRequest, ReceptorResponse } from '@core/models';
import { ReceptorService } from '@core/services';
import { documentNumberValidator, nullable, trimmed } from '../facturacion-form.utils';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { SvAddressComponent } from '@shared/components/sv-address/sv-address.component';
import { svAddressControls } from '@shared/forms/sv-address';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { serverFieldErrors } from '@core/utils/server-field-errors';

type ReceptorForm = FormGroup<{
  tipoDocumento: FormControl<string>;
  numDocumento: FormControl<string>;
  nrc: FormControl<string>;
  nombre: FormControl<string>;
  nombreComercial: FormControl<string>;
  codActividad: FormControl<string>;
  descActividad: FormControl<string>;
  departamento: FormControl<string>;
  municipio: FormControl<string>;
  distrito: FormControl<string>;
  complemento: FormControl<string>;
  telefono: FormControl<string>;
  correo: FormControl<string>;
}>;

const PAGE_SIZE = 20;

@Component({
  selector: 'app-receptores-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [FormFieldComponent, FormSectionComponent, SvAddressComponent,
    ReactiveFormsModule, TableModule, ButtonModule, DialogModule, InputTextModule, SelectModule,
    MessageModule, ToastModule, ConfirmDialogModule, RequiereDirective,
  ],
  templateUrl: './receptores-page.component.html',
  styleUrl: './receptores-page.component.scss',
})
export class ReceptoresPageComponent {
  private readonly injector = inject(Injector);
  private readonly service = inject(ReceptorService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ui = FACTURACION_UI.RECEIVERS;
  protected readonly formUi = FACTURACION_UI.FORM;
  protected readonly docTypes = DOCUMENT_ID_TYPES;

  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly rows = signal<ReceptorResponse[]>([]);
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly searching = signal(false);
  protected readonly pageSize = PAGE_SIZE;

  protected readonly dialogVisible = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  protected readonly submitted = signal(false);

  protected readonly form: ReceptorForm = new FormGroup({
    tipoDocumento: new FormControl('36', { nonNullable: true }),
    numDocumento: new FormControl('', { nonNullable: true }),
    nrc: new FormControl('', { nonNullable: true }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(250)] }),
    nombreComercial: new FormControl('', { nonNullable: true }),
    codActividad: new FormControl('', { nonNullable: true }),
    descActividad: new FormControl('', { nonNullable: true }),
    ...svAddressControls(),
    telefono: new FormControl('', { nonNullable: true }),
    correo: new FormControl('', { nonNullable: true, validators: [Validators.email] }),
  }, { validators: (group: AbstractControl): ValidationErrors | null => {
    const g = group as ReceptorForm;
    return documentNumberValidator(g.controls.tipoDocumento.value, g.controls.numDocumento.value);
  } });

  private readonly pageRequests = new Subject<number>();

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.pageRequests.pipe(
      tap(() => {
        this.loading.set(true);
        this.error.set('');
      }),
      switchMap(page => this.service.list(this.search.value, page, PAGE_SIZE).pipe(
        catchError((err: { userMessage?: string }) => {
          this.error.set(err.userMessage || this.ui.LOAD_ERROR);
          this.loading.set(false);
          return of(null);
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(result => {
      if (result) {
        this.rows.set(result.contenido);
        this.total.set(result.totalElementos);
        this.loading.set(false);
      }
    });
  }

  protected onLazyLoad(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    this.first.set(first);
    this.load(Math.floor(first / PAGE_SIZE));
  }

  protected reload(): void {
    this.load(Math.floor(this.first() / PAGE_SIZE));
  }

  protected runSearch(): void {
    this.searching.set(!!this.search.value.trim());
    this.first.set(0);
    this.load(0);
  }

  protected clearSearch(): void {
    this.search.reset();
    this.runSearch();
  }

  private load(page: number): void {
    this.pageRequests.next(page);
  }

  protected openNew(): void {
    this.editingId.set(null);
    this.form.reset({ tipoDocumento: '36' });
    this.openDialog();
  }

  protected openEdit(row: ReceptorResponse): void {
    this.editingId.set(row.id);
    this.form.reset({
      tipoDocumento: row.tipoDocumento ?? '36', numDocumento: row.numDocumento ?? '', nrc: row.nrc ?? '',
      nombre: row.nombre, nombreComercial: row.nombreComercial ?? '', codActividad: row.codActividad ?? '',
      descActividad: row.descActividad ?? '', departamento: row.departamento ?? '', municipio: row.municipio ?? '', distrito: row.distrito ?? '',
      complemento: row.complemento ?? '', telefono: row.telefono ?? '', correo: row.correo ?? '',
    });
    this.openDialog();
  }

  protected closeDialog(): void {
    this.dialogVisible.set(false);
  }

  protected save(): void {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    const request: ReceptorRequest = {
      tipoDocumento: nullable(v.tipoDocumento),
      numDocumento: v.numDocumento.replace(/[-\s]/g, '') || null,
      nrc: nullable(v.nrc), nombre: trimmed(v.nombre), nombreComercial: nullable(v.nombreComercial),
      codActividad: nullable(v.codActividad), descActividad: nullable(v.descActividad),
      departamento: nullable(v.departamento), municipio: nullable(v.municipio), distrito: nullable(v.distrito),
      complemento: nullable(v.complemento),
      telefono: nullable(v.telefono), correo: nullable(v.correo),
    };
    const id = this.editingId();
    this.saving.set(true);
    this.saveError.set('');
    (id ? this.service.update(id, request) : this.service.create(request))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.dialogVisible.set(false);
          this.messages.add({ severity: 'success', summary: this.ui.TITLE, detail: this.ui.SAVE_OK });
          this.reload();
        },
        error: (err: { userMessage?: string }) => {
          if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
          this.saving.set(false);
          this.saveError.set(err.userMessage || this.ui.SAVE_ERROR);
        },
      });
  }

  protected confirmDelete(row: ReceptorResponse): void {
    this.confirmation.confirm({
      header: `${this.ui.DELETE} · ${row.nombre}`,
      message: this.ui.DELETE_CONFIRM,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.DELETE,
      rejectLabel: this.ui.CANCEL,
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => {
        this.service.remove(row.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: this.ui.TITLE, detail: this.ui.DELETE_OK });
            this.reload();
          },
          error: (err: { userMessage?: string }) =>
            this.messages.add({ severity: 'error', summary: this.ui.TITLE, detail: err.userMessage || this.ui.DELETE_ERROR }),
        });
      },
    });
  }

  protected invalid(name: keyof ReceptorForm['controls']): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected get documentError(): boolean {
    return !!this.form.errors && (this.form.controls.numDocumento.touched || this.submitted());
  }

  protected get documentMessage(): string {
    return this.form.errors?.['nit'] ? this.formUi.INVALID_NIT : this.formUi.INVALID_DUI;
  }

  private openDialog(): void {
    this.saveError.set('');
    this.submitted.set(false);
    this.dialogVisible.set(true);
  }
}
