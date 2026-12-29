import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, Subject, catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { ADMINISTRACION_UI } from '@core/constants';
import type { EmpresaPlataforma } from '@core/models';
import { PlataformaService } from '@core/services';
import { readApiError } from '@core/utils/api-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { notBlank } from '@shared/forms/form-validators';
import { adminErrorMessage } from '../admin-errors';
import { CompanyCreateDialogComponent } from './company-create-dialog.component';
import { CompanyProvisioningDialogComponent } from './company-provisioning-dialog.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

const PAGE_SIZE = 20;
const UI = ADMINISTRACION_UI.PLATFORM;

@Component({
  selector: 'app-plataforma-empresas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, PaginatorModule,
    ProgressSpinnerModule, TableModule, TagModule, TextareaModule, ToastModule, FormFieldComponent, RequiereDeshabilitarDirective,
    CompanyCreateDialogComponent, CompanyProvisioningDialogComponent,
  ],
  templateUrl: './plataforma-empresas-page.component.html',
  styleUrl: './plataforma-empresas-page.component.scss',
})
export class PlataformaEmpresasPageComponent implements OnInit {
  private readonly service = inject(PlataformaService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = UI;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly search = new FormControl('', { nonNullable: true });
  readonly companies = signal<EmpresaPlataforma[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal('');

  readonly selected = signal<EmpresaPlataforma | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal('');
  readonly form = new FormGroup({
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(200)] }),
  });
  readonly dialogText = computed(() => UI.DIALOG_TEXT(this.selected()?.razonSocial ?? ''));

  readonly creating = signal(false);
  readonly provisioning = signal<{ id: number; name: string } | null>(null);

  private readonly requests = new Subject<void>();

  constructor() {
    this.requests.pipe(
      switchMap(() => this.service.companies(this.search.value.trim(), this.first() / PAGE_SIZE, PAGE_SIZE).pipe(
        tap(page => {
          this.companies.set(page.contenido);
          this.total.set(page.totalElementos);
          this.loading.set(false);
        }),
        catchError(error => {
          this.loadError.set(adminErrorMessage(error, UI.LOAD_ERROR));
          this.loading.set(false);
          return EMPTY;
        }),
      )),
      takeUntilDestroyed(),
    ).subscribe();
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed()).subscribe(() => {
      this.first.set(0);
      this.load();
    });
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.requests.next();
  }

  onPage(event: PaginatorState): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  showProvisioning(company: EmpresaPlataforma): void {
    this.provisioning.set({ id: company.id, name: company.razonSocial });
  }

  onCreated(company: { id: number; name: string }): void {
    this.creating.set(false);
    this.provisioning.set(company);
    this.load();
  }

  closeProvisioning(): void {
    this.provisioning.set(null);
    this.load();
  }

  setupLabel(state: NonNullable<EmpresaPlataforma['aprovisionamiento']>): string {
    return UI.SETUP_STATES[state];
  }

  setupSeverity(state: EmpresaPlataforma['aprovisionamiento']): 'success' | 'info' | 'danger' {
    return state === 'COMPLETO' ? 'success' : state === 'CON_ERRORES' ? 'danger' : 'info';
  }

  open(company: EmpresaPlataforma): void {
    this.form.reset();
    this.saveError.set('');
    this.selected.set(company);
  }

  close(): void {
    this.selected.set(null);
  }

  reactivate(): void {
    const company = this.selected();
    if (!company || this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.service.reactivate(company.id, this.form.controls.motivo.value.trim(), company.version)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.saving.set(false);
          this.close();
          this.messages.add({ severity: 'success', summary: UI.SUCCESS(company.razonSocial), life: 4000 });
          this.load();
        },
        error: error => {
          this.saving.set(false);
          const code = readApiError(error).codigo;
          if (code === 'CFG-047' || code === 'CFG-008') {
            this.close();
            this.messages.add({ severity: 'warn', summary: code === 'CFG-047' ? UI.ALREADY_ACTIVE : UI.CHANGED, life: 6000 });
            this.load();
          } else {
            this.saveError.set(adminErrorMessage(error, UI.ERROR));
          }
        },
      });
  }
}
