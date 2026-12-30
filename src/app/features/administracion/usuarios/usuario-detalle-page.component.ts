import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { EMPTY, Subject, catchError, combineLatest, forkJoin, map, of, startWith, switchMap, tap } from 'rxjs';
import { ADMINISTRACION_UI, ROLES_UI, USER_SECURITY_UI } from '@core/constants';
import type { AccionEfectiva, Rol, ServicioAcciones, SimulacionUsuario, UsuarioResponse } from '@core/models';
import { BodegaService, EstructuraEmpresaService, RolService, SessionService, UsuarioService } from '@core/services';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { ScopeDialogComponent } from '../alcance/scope-dialog.component';
import { loadScopeStructure, type ScopeStructure } from '../alcance/scope-structure';
import { scopeSummary } from '../alcance/scope-summary';
import { EffectiveActionsComponent } from '../roles/effective-actions.component';
import { indexActions } from '../roles/matrix-utils';
import { roleErrorMessage } from '../roles/role-errors';
import { SimulationSummaryComponent } from '../roles/simulation-summary.component';
import { isAdministrator } from './access-summary';
import { UserExtrasComponent } from './user-extras.component';
import { UserSecurityDialogComponent } from './user-security-dialog.component';

const UI = ROLES_UI.USER;

@Component({
  selector: 'app-usuario-detalle-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    DatePipe, ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, MultiSelectModule, ProgressSpinnerModule,
    TagModule, ToastModule, RequiereDeshabilitarDirective, ScopeDialogComponent, UserSecurityDialogComponent,
    EffectiveActionsComponent, SimulationSummaryComponent, UserExtrasComponent,
  ],
  templateUrl: './usuario-detalle-page.component.html',
  styleUrl: './usuario-detalle-page.component.scss',
})
export class UsuarioDetallePageComponent {
  private readonly users = inject(UsuarioService);
  private readonly service = inject(RolService);
  private readonly session = inject(SessionService);
  private readonly branches = inject(EstructuraEmpresaService);
  private readonly warehouses = inject(BodegaService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = UI;
  readonly common = ROLES_UI;
  readonly userUi = ADMINISTRACION_UI.USERS;
  readonly securityAction = USER_SECURITY_UI.ACTION;

  readonly user = signal<UsuarioResponse | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  private readonly roles = signal<Rol[]>([]);
  readonly rolesError = signal(false);
  readonly catalog = signal<ServicioAcciones[]>([]);
  readonly actions = signal<AccionEfectiva[] | null>(null);
  readonly actionsError = signal('');
  readonly structure = signal<ScopeStructure | null>(null);
  readonly structureFailed = signal(false);
  readonly scopeOpen = signal(false);
  readonly securityOpen = signal(false);
  readonly simulation = signal<SimulacionUsuario | null>(null);
  readonly simulating = signal(false);
  readonly simulationError = signal('');
  readonly saving = signal(false);
  readonly saveError = signal('');

  readonly selection = new FormControl<number[]>([], { nonNullable: true });
  readonly closeSessions = new FormControl(false, { nonNullable: true });
  private readonly selected = toSignal(this.selection.valueChanges, { initialValue: this.selection.value });
  private readonly preview = new Subject<void>();

  readonly self = computed(() => this.user()?.usuario.toLowerCase() === this.session.username().toLowerCase());
  readonly canAssign = computed(() => !this.self()
    && this.session.can('accesos.rol.consultar') && this.session.can('accesos.usuario.asignar_permisos'));
  readonly administrator = computed(() => isAdministrator(this.user() ?? {}));
  readonly names = computed(() => new Map([...indexActions(this.catalog())].map(([code, a]) => [code, a.nombre])));
  readonly roleNames = computed(() => new Map(
    [...this.roles(), ...this.user()?.roles ?? []].map(r => [r.id, r.nombre] as const)));
  readonly options = computed(() => {
    const current = this.user()?.roles ?? [];
    const listed = this.roles().filter(r => r.asignable);
    const extra = current.filter(c => !listed.some(r => r.id === c.id));
    return [...listed, ...extra]
      .map(r => ({ value: r.id, label: `${r.nombre} · ${ROLES_UI.TYPES[r.tipo]}` }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es'));
  });
  readonly changed = computed(() => {
    const current = this.user()?.roles?.map(r => r.id) ?? [];
    const next = this.selected();
    return current.length !== next.length || current.some(id => !next.includes(id));
  });
  readonly canSave = computed(() => this.changed() && !!this.simulation()?.permitido && !this.simulating());
  readonly scopeLines = computed(() => scopeSummary(this.user()?.alcance, this.structure()));

  constructor() {
    combineLatest([
      this.preview.pipe(startWith(null)),
      this.selection.valueChanges,
      this.closeSessions.valueChanges.pipe(startWith(false)),
    ]).pipe(
      tap(() => {
        this.simulation.set(null);
        this.simulationError.set('');
        this.saveError.set('');
      }),
      switchMap(([, roles, close]) => {
        this.simulating.set(this.changed() && this.canAssign());
        if (!this.simulating()) return EMPTY;
        return this.service.simulateUser(this.id, roles, close ? true : null).pipe(
          tap(result => {
            this.simulation.set(result);
            this.simulating.set(false);
          }),
          catchError(error => {
            this.simulationError.set(roleErrorMessage(error, UI.SIMULATION_ERROR));
            this.simulating.set(false);
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe();
    this.load();
    this.loadStructure();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    if (!Number.isSafeInteger(this.id) || this.id <= 0) {
      this.loadError.set(UI.NOT_FOUND);
      this.loading.set(false);
      return;
    }
    forkJoin({
      user: this.users.one(this.id),
      // Names only; the screen still works without them.
      catalog: this.service.catalog().pipe(catchError(() => of<ServicioAcciones[]>([]))),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ user, catalog }) => {
        this.catalog.set(catalog);
        this.show(user);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set((error as { status?: number }).status === 404
          ? UI.NOT_FOUND : roleErrorMessage(error, UI.LOAD_ERROR));
        this.loading.set(false);
      },
    });
    this.loadRoles();
    this.loadActions();
  }

  loadRoles(): void {
    this.rolesError.set(false);
    if (!this.session.can('accesos.rol.consultar')) return;
    this.service.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: roles => this.roles.set(roles),
      error: () => this.rolesError.set(true),
    });
  }

  loadActions(): void {
    this.actions.set(null);
    this.actionsError.set('');
    this.service.userActions(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: actions => this.actions.set(actions),
      error: error => this.actionsError.set(roleErrorMessage(error, UI.ACTIONS_ERROR)),
    });
  }

  loadStructure(): void {
    this.structureFailed.set(false);
    loadScopeStructure(this.branches, this.warehouses).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: structure => this.structure.set(structure),
      error: () => this.structureFailed.set(true),
    });
  }

  onExtrasChanged(actions: AccionEfectiva[]): void {
    this.actions.set(actions);
    this.preview.next();
  }

  discard(): void {
    this.closeSessions.setValue(false);
    this.selection.setValue(this.user()?.roles?.map(r => r.id) ?? []);
  }

  retryPreview(): void {
    this.preview.next();
  }

  save(): void {
    if (!this.canSave() || this.saving()) return;
    this.saving.set(true);
    this.saveError.set('');
    this.service.assign(this.id, this.selection.value, this.closeSessions.value ? true : null)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: user => {
          this.saving.set(false);
          this.show(user);
          this.loadActions();
          this.messages.add({ severity: 'success', summary: UI.SAVED, life: 4000 });
        },
        error: error => {
          this.saving.set(false);
          this.saveError.set(roleErrorMessage(error, UI.SAVE_ERROR));
        },
      });
  }

  onScopeSaved(result: { user: UsuarioResponse; closed: boolean }): void {
    this.scopeOpen.set(false);
    this.user.set(result.user);
    const scope = this.userUi.SCOPE;
    this.messages.add({ severity: 'success', summary: result.closed ? scope.SUCCESS_CLOSED : scope.SUCCESS, life: 5000 });
  }

  private show(user: UsuarioResponse): void {
    this.user.set(user);
    this.closeSessions.setValue(false);
    this.selection.setValue(user.roles?.map(r => r.id) ?? []);
  }
}
