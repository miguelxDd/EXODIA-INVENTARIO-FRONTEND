import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { ADMIN_MODULES, ADMINISTRACION_UI, FORM_UI, PASSWORD_RULES, USER_SECURITY_UI } from '@core/constants';
import type { InvitacionResponse, UsuarioResponse } from '@core/models';
import { BodegaService, EstructuraEmpresaService, SessionService, UsuarioService } from '@core/services';
import { ScopeDialogComponent } from '../alcance/scope-dialog.component';
import { ScopeEditorComponent } from '../alcance/scope-editor.component';
import { buildScopeForm, isOpenScope, scopeFromForm, type ScopeForm } from '../alcance/scope-form';
import { loadScopeStructure, type ScopeStructure } from '../alcance/scope-structure';
import { scopeSummary } from '../alcance/scope-summary';
import { adminErrorMessage } from '../admin-errors';
import { UserSecurityDialogComponent } from './user-security-dialog.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { trimmedPattern } from '@shared/forms/form-validators';

type CreateForm = FormGroup<{
  usuario: FormControl<string>;
  clave: FormControl<string>;
  administrador: FormControl<boolean>;
  modulos: FormControl<string[]>;
}>;

type PermissionsForm = FormGroup<{
  administrador: FormControl<boolean>;
  modulos: FormControl<string[]>;
}>;

interface UserRow extends UsuarioResponse {
  self: boolean;
  moduleLabels: string[];
  restricted: boolean;
  scopeLines: string[];
}

const PAGE_SIZE = 50;
const USERNAME = /^[a-zA-Z0-9_.@-]{1,120}$/;
const PASSWORD = /^[^\r\n\0]+$/;
const EMAIL = /^[^@\s<>,;"]{1,64}@[^@\s<>,;"]{1,189}\.[^@\s<>,;".]{2,}$/;
const nonNull = { nonNullable: true } as const;
const MODULE_LABELS: ReadonlyMap<string, string> = new Map(ADMIN_MODULES.map(m => [m.value, m.label]));

function altaNeedsConfig(control: AbstractControl): ValidationErrors | null {
  const modules: string[] = control.value ?? [];
  return modules.includes('alta_empresas') && !modules.includes('configuracion') ? { altaNeedsConfig: true } : null;
}

@Component({
  selector: 'app-usuarios-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [FormFieldComponent, RequiereDeshabilitarDirective, ScopeDialogComponent, ScopeEditorComponent,
    ReactiveFormsModule, RouterLink, TableModule, ButtonModule, CheckboxModule, ConfirmDialogModule, DialogModule,
    InputTextModule, MessageModule, ProgressSpinnerModule, TagModule, ToastModule, UserSecurityDialogComponent,
  ],
  templateUrl: './usuarios-page.component.html',
  styleUrl: './usuarios-page.component.scss',
})
export class UsuariosPageComponent implements OnInit {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly service = inject(UsuarioService);
  private readonly session = inject(SessionService);
  private readonly branches = inject(EstructuraEmpresaService);
  private readonly warehouses = inject(BodegaService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = ADMINISTRACION_UI.USERS;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly passwordRules = PASSWORD_RULES;
  readonly emailError = FORM_UI.ERRORS.EMAIL;
  readonly scopeUi = ADMINISTRACION_UI.USERS.SCOPE;

  readonly securityUi = USER_SECURITY_UI;
  readonly securityTarget = signal<UsuarioResponse | null>(null);

  readonly structure = signal<ScopeStructure | null>(null);
  readonly structureFailed = signal(false);
  readonly scopeTarget = signal<UsuarioResponse | null>(null);
  private readonly createOpening = signal(0);
  private readonly inviteOpening = signal(0);
  readonly createScope = computed(() => this.newScope(this.createOpening()));
  readonly inviteScope = computed(() => this.newScope(this.inviteOpening()));

  readonly users = signal<UsuarioResponse[]>([]);
  readonly grantable = signal<readonly string[] | null>(null);
  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  readonly hasMore = signal(false);
  readonly loadError = signal('');
  readonly search = signal('');
  readonly busyId = signal<number | null>(null);

  readonly moduleOptions = computed(() => {
    const allowed = this.grantable();
    return ADMIN_MODULES.filter(m => !allowed || allowed.includes(m.value));
  });

  readonly rows = computed<UserRow[]>(() => {
    const structure = this.structure();
    const term = this.search().trim().toLowerCase();
    const me = this.session.username().toLowerCase();
    return this.users()
      .filter(u => !term || u.usuario.toLowerCase().includes(term))
      .map(u => ({
        ...u,
        self: u.usuario.toLowerCase() === me,
        moduleLabels: u.modulos.map(m => MODULE_LABELS.get(m as never) ?? m),
        restricted: !isOpenScope(u.alcance),
        scopeLines: scopeSummary(u.alcance, structure),
      }));
  });

  // Create dialog
  readonly createVisible = signal(false);
  readonly creating = signal(false);
  readonly createError = signal('');
  readonly createSubmitted = signal(false);
  readonly createForm: CreateForm = new FormGroup({
    usuario: new FormControl('', { ...nonNull, validators: [Validators.required, Validators.pattern(USERNAME)] }),
    clave: new FormControl('', {
      ...nonNull,
      validators: [Validators.required, Validators.minLength(PASSWORD_RULES.MIN), Validators.maxLength(PASSWORD_RULES.MAX), Validators.pattern(PASSWORD)],
    }),
    administrador: new FormControl(false, nonNull),
    modulos: new FormControl<string[]>([], { ...nonNull, validators: [altaNeedsConfig] }),
  });

  // Permissions dialog
  readonly permissionsVisible = signal(false);
  readonly permissionsTarget = signal<UsuarioResponse | null>(null);
  readonly savingPermissions = signal(false);
  readonly permissionsError = signal('');
  readonly permissionsForm: PermissionsForm = new FormGroup({
    administrador: new FormControl(false, nonNull),
    modulos: new FormControl<string[]>([], { ...nonNull, validators: [altaNeedsConfig] }),
  });

  // Invite dialog
  readonly inviteVisible = signal(false);
  readonly inviting = signal(false);
  readonly inviteError = signal('');
  readonly invitation = signal<InvitacionResponse | null>(null);
  readonly inviteUser = new FormControl('', { ...nonNull, validators: [Validators.required, Validators.pattern(USERNAME)] });
  readonly inviteEmail = new FormControl('', { ...nonNull, validators: [Validators.maxLength(254), trimmedPattern(EMAIL)] });
  readonly sentTo = signal('');
  readonly inviteLink = computed(() => {
    const invitation = this.invitation();
    return invitation ? new URL(`invitacion?empresa=${invitation.empresaId}`, this.document.baseURI).href : '';
  });
  readonly inviteExpiry = computed(() => {
    const invitation = this.invitation();
    return invitation
      ? this.ui.INVITE_DIALOG.EXPIRES(new Date(invitation.expiraEn).toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' }))
      : '';
  });

  ngOnInit(): void {
    this.load();
    this.loadStructure();
    this.service.grantableModules().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.grantable.set(list),
      error: () => this.grantable.set(null),
    });
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.list(0, PAGE_SIZE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.users.set(page);
        this.hasMore.set(page.length === PAGE_SIZE);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(adminErrorMessage(error, this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  loadStructure(): void {
    this.structureFailed.set(false);
    loadScopeStructure(this.branches, this.warehouses).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: structure => this.structure.set(structure),
      error: () => this.structureFailed.set(true),
    });
  }

  onScopeSaved(result: { user: UsuarioResponse; closed: boolean }): void {
    this.replace(result.user);
    this.scopeTarget.set(null);
    this.messages.add({ severity: 'success', summary: result.closed ? this.scopeUi.SUCCESS_CLOSED : this.scopeUi.SUCCESS, life: 5000 });
  }

  private newScope(opening: number): ScopeForm | null {
    const structure = this.structure();
    return opening && structure ? buildScopeForm(structure) : null;
  }

  // undefined keeps the default of the server: every branch.
  private chosenScope(form: ScopeForm | null) {
    const structure = this.structure();
    if (!form || !structure) return undefined;
    const scope = scopeFromForm(form, structure);
    return isOpenScope(scope) ? undefined : scope;
  }

  loadMore(): void {
    const last = this.users().at(-1);
    if (!last || this.loadingMore()) return;
    this.loadingMore.set(true);
    this.service.list(last.usuarioId, PAGE_SIZE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.users.update(current => [...current, ...page]);
        this.hasMore.set(page.length === PAGE_SIZE);
        this.loadingMore.set(false);
      },
      error: error => {
        this.loadingMore.set(false);
        this.toastError(adminErrorMessage(error, this.ui.LOAD_ERROR));
      },
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  // Create
  openCreate(): void {
    this.createForm.reset({ usuario: '', clave: '', administrador: false, modulos: [] });
    this.createSubmitted.set(false);
    this.createError.set('');
    this.createOpening.update(n => n + 1);
    this.createVisible.set(true);
  }

  create(): void {
    this.createSubmitted.set(true);
    if (this.creating()) return;
    const scopeForm = this.createScope();
    if (this.createForm.invalid || scopeForm?.invalid) {
      scopeForm?.markAllAsTouched();
      this.createForm.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.createForm.getRawValue();
    this.creating.set(true);
    this.createError.set('');
    const alcance = this.chosenScope(scopeForm);
    this.service.create({
      usuario: value.usuario.trim(), clave: value.clave, administrador: value.administrador, modulos: value.modulos,
      ...(alcance ? { alcance } : {}),
    })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: created => {
          this.users.update(current => [...current, created]);
          this.createForm.reset();
          this.creating.set(false);
          this.createVisible.set(false);
          this.messages.add({ severity: 'success', summary: this.ui.CREATE.SUCCESS, life: 4000 });
        },
        error: error => {
          this.createError.set(adminErrorMessage(error, this.ui.CREATE.ERROR, this.ui.CREATE.CONFLICT));
          this.creating.set(false);
        },
      });
  }

  closeCreate(): void {
    this.createForm.reset({ usuario: '', clave: '', administrador: false, modulos: [] });
  }

  // Permissions
  openPermissions(user: UsuarioResponse): void {
    this.permissionsTarget.set(user);
    this.permissionsForm.reset({ administrador: user.administrador, modulos: [...user.modulos] });
    this.permissionsError.set('');
    this.permissionsVisible.set(true);
  }

  savePermissions(): void {
    const target = this.permissionsTarget();
    if (!target || this.savingPermissions()) return;
    if (this.permissionsForm.invalid) {
      this.permissionsForm.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.savingPermissions.set(true);
    this.permissionsError.set('');
    this.service.changePermissions(target.usuarioId, this.permissionsForm.getRawValue())
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: updated => {
          this.replace(updated);
          this.savingPermissions.set(false);
          this.permissionsVisible.set(false);
          this.messages.add({ severity: 'success', summary: this.ui.PERMISSIONS.SUCCESS, life: 5000 });
        },
        error: error => {
          this.permissionsError.set(adminErrorMessage(error, this.ui.PERMISSIONS.ERROR));
          this.savingPermissions.set(false);
        },
      });
  }

  // State and sessions (confirmed)
  confirmToggle(user: UsuarioResponse): void {
    const activate = !user.activo;
    this.confirmation.confirm({
      header: activate ? this.ui.CONFIRM.ACTIVATE_HEADER : this.ui.CONFIRM.DEACTIVATE_HEADER,
      message: activate ? this.ui.CONFIRM.ACTIVATE(user.usuario) : this.ui.CONFIRM.DEACTIVATE(user.usuario),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.CONFIRM.ACCEPT,
      rejectLabel: this.ui.CONFIRM.REJECT,
      acceptButtonStyleClass: activate ? undefined : 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.toggle(user, activate),
    });
  }

  confirmCloseSessions(user: UsuarioResponse): void {
    this.confirmation.confirm({
      header: this.ui.CONFIRM.SESSIONS_HEADER,
      message: this.ui.CONFIRM.SESSIONS(user.usuario),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.CONFIRM.ACCEPT,
      rejectLabel: this.ui.CONFIRM.REJECT,
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.closeSessions(user),
    });
  }

  // Invite
  openInvite(): void {
    this.resetInvite();
    this.inviteError.set('');
    this.inviteOpening.update(n => n + 1);
    this.inviteVisible.set(true);
  }

  invite(): void {
    if (this.inviting()) return;
    const scopeForm = this.inviteScope();
    if (this.inviteUser.invalid || this.inviteEmail.invalid || scopeForm?.invalid) {
      scopeForm?.markAllAsTouched();
      this.inviteUser.markAsTouched();
      this.inviteEmail.markAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.inviting.set(true);
    this.inviteError.set('');
    const email = this.inviteEmail.value.trim();
    this.service.invite(this.inviteUser.value.trim(), email, this.chosenScope(scopeForm)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: invitation => {
        // With an email the code travels by mail only, so it is not kept on screen.
        if (email) this.sentTo.set(email);
        else this.invitation.set(invitation);
        this.inviting.set(false);
      },
      error: error => {
        this.inviteError.set(adminErrorMessage(error, this.ui.INVITE_DIALOG.ERROR, this.ui.INVITE_DIALOG.ERROR));
        this.inviting.set(false);
      },
    });
  }

  copyCode(): Promise<void> {
    return this.copy(this.invitation()?.codigo, this.ui.INVITE_DIALOG.COPIED);
  }

  copyLink(): Promise<void> {
    return this.copy(this.inviteLink(), this.ui.INVITE_DIALOG.LINK_COPIED);
  }

  closeInvite(): void {
    this.resetInvite();
  }

  private resetInvite(): void {
    this.invitation.set(null);
    this.sentTo.set('');
    this.inviteUser.reset('');
    this.inviteEmail.reset('');
  }

  private async copy(text: string | undefined, copied: string): Promise<void> {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.messages.add({ severity: 'info', summary: copied, life: 2500 });
    } catch {
      // The text stays visible so it can be copied by hand.
    }
  }

  private toggle(user: UsuarioResponse, active: boolean): void {
    this.busyId.set(user.usuarioId);
    this.service.setActive(user.usuarioId, active).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.replace(updated);
        this.busyId.set(null);
        this.messages.add({ severity: 'success', summary: this.ui.STATE_SUCCESS, life: 4000 });
      },
      error: error => {
        this.busyId.set(null);
        this.toastError(adminErrorMessage(error, this.ui.STATE_ERROR));
      },
    });
  }

  private closeSessions(user: UsuarioResponse): void {
    this.busyId.set(user.usuarioId);
    this.service.closeSessions(user.usuarioId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busyId.set(null);
        this.messages.add({ severity: 'success', summary: this.ui.SESSIONS_SUCCESS, life: 4000 });
      },
      error: error => {
        this.busyId.set(null);
        this.toastError(adminErrorMessage(error, this.ui.SESSIONS_ERROR));
      },
    });
  }

  private replace(updated: UsuarioResponse): void {
    this.users.update(current => current.map(u => (u.usuarioId === updated.usuarioId ? updated : u)));
  }

  private toastError(detail: string): void {
    this.messages.add({ severity: 'error', summary: detail, life: 7000 });
  }
}
