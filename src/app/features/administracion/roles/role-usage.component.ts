import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { EMPTY, Subscription, catchError, switchMap, tap } from 'rxjs';
import { ROLES_UI } from '@core/constants/roles.constants';
import type { Rol, RolDetalle, SimulacionUsuario, UsuarioDeRol, UsuarioResponse } from '@core/models';
import { RolService } from '@core/services/rol.service';
import { SessionService } from '@core/services/session.service';
import { UsuarioService } from '@core/services/usuario.service';
import { allMembers } from '../all-members';
import { EffectiveActionsComponent } from './effective-actions.component';
import { roleErrorMessage } from './role-errors';
import { SimulationSummaryComponent } from './simulation-summary.component';

const UI = ROLES_UI.EDITOR;

/** Who holds a saved role, and what a person could do if given it. */
@Component({
  selector: 'app-role-usage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, SelectModule,
    EffectiveActionsComponent, SimulationSummaryComponent,
  ],
  template: `
    <section class="surface-panel" aria-labelledby="role-members">
      <h2 id="role-members">{{ ui.MEMBERS_SECTION }}</h2>
      @if (membersError()) {
        <div class="note" role="alert">
          <p-message severity="error" [text]="membersError()" />
          <p-button type="button" [label]="retry" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="loadMembers()" />
        </div>
      } @else if (members(); as list) {
        <ul class="members">
          @for (member of list; track member.usuarioId) {
            <li>
              @if (canSeeUsers()) {
                <a [routerLink]="['/administracion/usuarios', member.usuarioId]">{{ member.usuario }}</a>
              } @else {
                <span>{{ member.usuario }}</span>
              }
              @if (member.nombre) { <span class="field-hint">{{ member.nombre }}</span> }
            </li>
          } @empty {
            <li class="field-hint">{{ ui.MEMBERS_EMPTY }}</li>
          }
        </ul>
      } @else {
        <div class="loading-center" role="status" [attr.aria-label]="ui.LOADING"><p-progressSpinner strokeWidth="3" /></div>
      }
    </section>

    @if (canSimulate()) {
      <section class="surface-panel" aria-labelledby="role-simulation">
        <h2 id="role-simulation">{{ ui.SIMULATION_SECTION }}</h2>
        <p class="field-hint">{{ ui.SIMULATION_HELP }}</p>
        @if (usersError()) {
          <div class="note" role="alert">
            <p-message severity="error" [text]="ui.SIMULATION_USERS_ERROR" />
            <p-button type="button" [label]="retry" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="loadUsers()" />
          </div>
        } @else {
          <div class="form-field picker">
            <label for="simulation-user">{{ ui.SIMULATION_USER }}</label>
            <p-select inputId="simulation-user" [formControl]="user" [options]="userOptions()" optionLabel="label" optionValue="value"
              [filter]="true" filterBy="label" [showClear]="true" [placeholder]="ui.SIMULATION_PICK" appendTo="body" />
          </div>
        }
        @if (simulating()) {
          <div class="loading-center" role="status" [attr.aria-label]="ui.LOADING"><p-progressSpinner strokeWidth="3" /></div>
        }
        @if (simulationError()) { <p-message severity="error" role="alert" [text]="simulationError()" /> }
        @if (simulation(); as result) {
          <app-simulation-summary [simulation]="result" [names]="actionNames()" />
          <h3>{{ effectiveTitle }}</h3>
          <app-effective-actions [actions]="result.acciones" [roleNames]="roleNames()" />
          <a class="assign" [routerLink]="['/administracion/usuarios', user.value]">{{ ui.ASSIGN_LINK }}</a>
        }
      </section>
    }
  `,
  styles: [`
    :host { display: grid; gap: 1rem; margin-top: 1rem; min-width: 0; }
    h2 { margin: 0 0 0.75rem; font-size: 1.05rem; }
    h3 { margin: 1rem 0 0.25rem; font-size: 0.95rem; }
    .members { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr)); gap: 0.5rem 1rem; margin: 0; padding: 0; list-style: none; }
    .members li { min-width: 0; overflow-wrap: anywhere; }
    a { color: var(--p-primary-color); font-weight: 600; }
    .assign { display: inline-block; margin-top: 0.75rem; }
    .picker { max-width: 24rem; margin-bottom: 0.75rem; }
    .note { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  `],
})
export class RoleUsageComponent {
  private readonly service = inject(RolService);
  private readonly users = inject(UsuarioService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly role = input.required<RolDetalle>();
  readonly roles = input.required<Rol[]>();
  readonly actionNames = input.required<ReadonlyMap<string, string>>();

  readonly ui = UI;
  readonly retry = ROLES_UI.RETRY;
  readonly effectiveTitle = ROLES_UI.EFFECTIVE.TITLE;
  readonly members = signal<UsuarioDeRol[] | null>(null);
  readonly membersError = signal('');
  private readonly allUsers = signal<UsuarioResponse[]>([]);
  readonly usersError = signal(false);
  readonly user = new FormControl<number | null>(null);
  readonly simulating = signal(false);
  readonly simulation = signal<SimulacionUsuario | null>(null);
  readonly simulationError = signal('');
  private membersRequest?: Subscription;

  readonly canSeeUsers = computed(() => this.session.can('accesos.usuario.consultar'));
  readonly canSimulate = computed(() => this.role().asignable && this.canSeeUsers()
    && this.session.can('accesos.usuario.asignar_permisos'));
  // Nobody assigns roles to themselves.
  readonly userOptions = computed(() => this.allUsers()
    .filter(u => u.usuario.toLowerCase() !== this.session.username().toLowerCase())
    .map(u => ({ value: u.usuarioId, label: u.nombre ? `${u.usuario} · ${u.nombre}` : u.usuario }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es')));
  readonly roleNames = computed(() => new Map(
    [...this.roles(), this.role()].map(r => [r.id, r.nombre] as const)));

  constructor() {
    // A saved change invalidates what was listed and simulated.
    effect(() => {
      this.role();
      untracked(() => {
        this.loadMembers();
        this.user.reset();
      });
    });
    this.user.valueChanges.pipe(
      tap(() => {
        this.simulation.set(null);
        this.simulationError.set('');
        this.simulating.set(false);
      }),
      switchMap(id => {
        const target = this.allUsers().find(u => u.usuarioId === id);
        if (!target) return EMPTY;
        this.simulating.set(true);
        const roles = [...new Set([...target.roles?.map(r => r.id) ?? [], this.role().id])];
        return this.service.simulateUser(target.usuarioId, roles, null).pipe(
          tap(result => {
            this.simulation.set(result);
            this.simulating.set(false);
          }),
          catchError(error => {
            this.simulationError.set(roleErrorMessage(error, UI.SIMULATION_USER_ERROR));
            this.simulating.set(false);
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe();
    if (this.session.can('accesos.usuario.consultar')) this.loadUsers();
  }

  loadMembers(): void {
    this.membersRequest?.unsubscribe();
    this.members.set(null);
    this.membersError.set('');
    this.membersRequest = this.service.members(this.role().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.members.set(list),
      error: error => this.membersError.set(roleErrorMessage(error, UI.MEMBERS_ERROR)),
    });
  }

  loadUsers(): void {
    this.usersError.set(false);
    allMembers(this.users).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.allUsers.set(list),
      error: () => this.usersError.set(true),
    });
  }
}
