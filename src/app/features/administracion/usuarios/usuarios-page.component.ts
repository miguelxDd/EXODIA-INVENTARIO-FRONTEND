import { DOCUMENT, DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, Signal, computed, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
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
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { ToastModule } from 'primeng/toast';
import { map, of, startWith, switchMap } from 'rxjs';
import { ADMIN_MODULES, ADMINISTRACION_UI, FORM_UI, PASSWORD_RULES, ROLES_UI, USER_SECURITY_UI } from '@core/constants';
import type { InvitacionResponse, Rol, UsuarioResponse } from '@core/models';
import { BodegaService, EstructuraEmpresaService, RolService, SessionService, UsuarioService } from '@core/services';
import { ScopeDialogComponent } from '../alcance/scope-dialog.component';
import { ScopeEditorComponent } from '../alcance/scope-editor.component';
import { buildScopeForm, isOpenScope, scopeFromForm, type ScopeForm } from '../alcance/scope-form';
import { loadScopeStructure, type ScopeStructure } from '../alcance/scope-structure';
import { scopeSummary } from '../alcance/scope-summary';
import { adminErrorMessage } from '../admin-errors';
import { roleErrorMessage } from '../roles/role-errors';
import { AccessPreviewComponent } from './access-preview.component';
import { RolePickerComponent, type RoleOption } from './role-picker.component';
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
  roles: FormControl<number[]>;
}>;

interface UserRow extends UsuarioResponse {
  self: boolean;
  restricted: boolean;
  scopeLines: string[];
}

const PAGE_SIZE = 50;
const USERNAME = /^[a-zA-Z0-9_.@-]{1,120}$/;
const PASSWORD = /^[^\r\n\0]+$/;
const EMAIL = /^[^@\s<>,;"]{1,64}@[^@\s<>,;"]{1,189}\.[^@\s<>,;".]{2,}$/;
const nonNull = { nonNullable: true } as const;
const ADMIN_ROLE = 'heredado_administracion';

function altaNeedsConfig(control: AbstractControl): ValidationErrors | null {
  const modules: string[] = control.value ?? [];
  return modules.includes('alta_empresas') && !modules.includes('configuracion') ? { altaNeedsConfig: true } : null;
}

@Component({
  selector: 'app-usuarios-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [DatePipe, NgTemplateOutlet, AccessPreviewComponent, RolePickerComponent, SelectModule, TooltipModule, FormFieldComponent, RequiereDeshabilitarDirective, ScopeDialogComponent, ScopeEditorComponent,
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
  private readonly roleService = inject(RolService);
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
  readonly picker = ADMINISTRACION_UI.USERS.ROLE_PICKER;

  readonly rolesUi = ROLES_UI.LIST;
  /** A pinned column would cover the whole table on a phone. */
  readonly pinActions = signal(true);
  readonly userUi = ROLES_UI.USER;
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
  readonly roleFilter = new FormControl<number | null>(null);
  readonly stateFilter = new FormControl<boolean | null>(null);
  private readonly roleValue = toSignal(this.roleFilter.valueChanges, { initialValue: null });
  private readonly stateValue = toSignal(this.stateFilter.valueChanges, { initialValue: null });
  readonly stateOptions = [
    { value: true, label: ADMINISTRACION_UI.USERS.ACTIVE }, { value: false, label: ADMINISTRACION_UI.USERS.SUSPENDED },
  ];
  // The roles somebody already holds, so the filter needs no extra permission.
  readonly roleOptions = computed(() => [...new Map(this.users().flatMap(u => u.roles ?? []).map(r => [r.id, r.nombre]))]
    .map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'es')));
  readonly filtered = computed(() => !!this.search() || this.roleValue() !== null || this.stateValue() !== null);
  readonly busyId = signal<number | null>(null);

  readonly moduleOptions = computed(() => {
    const allowed = this.grantable();
    return ADMIN_MODULES.filter(m => !allowed || allowed.includes(m.value));
  });

  // Choosing roles takes the same permissions as assigning them later.
  readonly companyRoles = signal<Rol[]>([]);
  readonly rolesFailed = signal(false);
  readonly canPickRoles = computed(() => this.session.can('accesos.rol.consultar')
    && this.session.can('accesos.usuario.asignar_permisos'));
  readonly roleChoices = computed(() => this.choices(r => r.tipo !== 'HEREDADO'));
  // The per module grants of an invitation, which has no `modulos` field.
  readonly moduleRoleChoices = computed(() => this.choices(r => r.tipo === 'HEREDADO'
    && (r.codigo !== ADMIN_ROLE || this.session.isAdmin()), false));

  readonly rows = computed<UserRow[]>(() => {
    const structure = this.structure();
    const term = this.search().trim().toLowerCase();
    const me = this.session.username().toLowerCase();
    const role = this.roleValue();
    const active = this.stateValue();
    return this.users()
      .filter(u => !term || [u.usuario, u.nombre, u.correo].some(text => text?.toLowerCase().includes(term)))
      .filter(u => role === null || u.roles?.some(r => r.id === role))
      .filter(u => active === null || u.activo === active)
      .map(u => ({
        ...u,
        self: u.usuario.toLowerCase() === me,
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
    roles: new FormControl<number[]>([], nonNull),
  });

  readonly createRoles = toSignal(this.createForm.controls.roles.valueChanges, { initialValue: [] as number[] });
  readonly createModules = toSignal(this.createForm.controls.modulos.valueChanges, { initialValue: [] as string[] });
  readonly createAdmin = toSignal(this.createForm.controls.administrador.valueChanges, { initialValue: false });
  readonly createReach = this.reach(this.createScope);

  // Invite dialog
  readonly inviteVisible = signal(false);
  readonly inviting = signal(false);
  readonly inviteError = signal('');
  readonly invitation = signal<InvitacionResponse | null>(null);
  readonly inviteUser = new FormControl('', { ...nonNull, validators: [Validators.required, Validators.pattern(USERNAME)] });
  readonly inviteEmail = new FormControl('', { ...nonNull, validators: [Validators.maxLength(254), trimmedPattern(EMAIL)] });
  readonly inviteRoles = new FormControl<number[]>([], nonNull);
  readonly inviteModuleRoles = new FormControl<number[]>([], nonNull);
  private readonly inviteRoleValue = toSignal(this.inviteRoles.valueChanges, { initialValue: [] as number[] });
  private readonly inviteModuleValue = toSignal(this.inviteModuleRoles.valueChanges, { initialValue: [] as number[] });
  readonly inviteChosen = computed(() => [...this.inviteRoleValue(), ...this.inviteModuleValue()]);
  readonly inviteReach = this.reach(this.inviteScope);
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
    const narrow = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 768px)') : null;
    if (narrow) {
      const sync = () => this.pinActions.set(!narrow.matches);
      sync();
      narrow.addEventListener('change', sync);
      this.destroyRef.onDestroy(() => narrow.removeEventListener('change', sync));
    }
    this.load();
    this.loadStructure();
    this.loadRoles();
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

  loadRoles(): void {
    this.rolesFailed.set(false);
    if (!this.canPickRoles()) return;
    this.roleService.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: roles => this.companyRoles.set(roles),
      error: () => this.rolesFailed.set(true),
    });
  }

  private choices(accept: (role: Rol) => boolean, withType = true): RoleOption[] {
    return this.companyRoles()
      .filter(r => r.asignable && accept(r))
      .map(r => ({ value: r.id, label: withType ? `${r.nombre} · ${ROLES_UI.TYPES[r.tipo]}` : r.nombre }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es'));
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

  /** The scope being edited in a dialog, in words, as it changes. */
  private reach(form: Signal<ScopeForm | null>) {
    const value = toSignal(toObservable(form).pipe(
      switchMap(f => f ? f.valueChanges.pipe(startWith(null), map(() => f)) : of(null)),
      map(f => this.chosenScope(f)),
    ));
    return computed(() => ({ restricted: !!value(), lines: scopeSummary(value(), this.structure()) }));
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
    this.createForm.reset({ usuario: '', clave: '', administrador: false, modulos: [], roles: [] });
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
      ...(value.roles.length ? { roles: value.roles } : {}),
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
          this.createError.set(roleErrorMessage(error, this.ui.CREATE.ERROR, this.ui.CREATE.CONFLICT));
          this.creating.set(false);
        },
      });
  }

  closeCreate(): void {
    this.createForm.reset({ usuario: '', clave: '', administrador: false, modulos: [], roles: [] });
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
    const roles = [...this.inviteRoles.value, ...this.inviteModuleRoles.value];
    this.service.invite(this.inviteUser.value.trim(), email, this.chosenScope(scopeForm), roles)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: invitation => {
        // With an email the code travels by mail only, so it is not kept on screen.
        if (email) this.sentTo.set(email);
        else this.invitation.set(invitation);
        this.inviting.set(false);
      },
      error: error => {
        this.inviteError.set(roleErrorMessage(error, this.ui.INVITE_DIALOG.ERROR, this.ui.INVITE_DIALOG.ERROR));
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
    this.inviteRoles.reset([]);
    this.inviteModuleRoles.reset([]);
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
