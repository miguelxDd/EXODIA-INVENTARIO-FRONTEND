import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { ROLES_UI } from '@core/constants/roles.constants';
import type { Rol, TipoRol } from '@core/models';
import { RolService } from '@core/services/rol.service';
import { SessionService } from '@core/services/session.service';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { plain } from './matrix-utils';
import { roleErrorMessage } from './role-errors';

const UI = ROLES_UI;
const GROUPS: readonly TipoRol[] = ['PROPIO', 'PLANTILLA', 'HEREDADO'];

interface RoleRow extends Rol {
  typeLabel: string;
  stateLabel: string;
  canChange: boolean;
}

@Component({
  selector: 'app-roles-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [
    DatePipe, RouterLink, ButtonModule, ConfirmDialogModule, InputTextModule, MessageModule, ProgressSpinnerModule,
    TableModule, TagModule, ToastModule, RequiereDeshabilitarDirective,
  ],
  templateUrl: './roles-page.component.html',
  styleUrl: './roles-page.component.scss',
})
export class RolesPageComponent {
  private readonly service = inject(RolService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = UI;
  readonly roles = signal<Rol[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly search = signal('');
  readonly showInactive = signal(false);
  readonly busyId = signal<number | null>(null);
  readonly canManage = computed(() => this.session.can('accesos.rol.gestionar'));

  readonly groups = computed(() => {
    const term = plain(this.search().trim());
    const manage = this.canManage();
    const rows = this.roles()
      .filter(r => (this.showInactive() || r.activo) && (!term || plain(r.nombre).includes(term)))
      .map(r => ({
        ...r,
        typeLabel: UI.TYPES[r.tipo],
        stateLabel: r.activo ? UI.ACTIVE : UI.INACTIVE,
        canChange: manage && r.tipo === 'PROPIO',
      } as RoleRow));
    return GROUPS.map(type => ({
      type,
      ...UI.GROUPS[type],
      emptyText: term ? UI.EMPTY_FILTER : UI.GROUPS[type].empty,
      rows: rows.filter(r => r.tipo === type).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    }));
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.list(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: roles => {
        this.roles.set(roles);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(roleErrorMessage(error, UI.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onShowInactive(event: Event): void {
    this.showInactive.set((event.target as HTMLInputElement).checked);
  }

  create(): void {
    void this.router.navigate(['/administracion/roles/nuevo']);
  }

  copy(role: Rol): void {
    void this.router.navigate(['/administracion/roles/nuevo'], { queryParams: { desde: role.id } });
  }

  confirmState(role: Rol): void {
    const activate = !role.activo;
    this.confirmation.confirm({
      header: activate ? UI.CONFIRM_REACTIVATE_HEADER : UI.CONFIRM_DEACTIVATE_HEADER,
      message: activate ? UI.CONFIRM_REACTIVATE(role.nombre) : UI.CONFIRM_DEACTIVATE(role.nombre),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: UI.ACCEPT,
      rejectLabel: UI.CANCEL,
      acceptButtonStyleClass: activate ? undefined : 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.changeState(role, activate),
    });
  }

  private changeState(role: Rol, active: boolean): void {
    this.busyId.set(role.id);
    this.service.setActive(role.id, role.version, active).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.roles.update(list => list.map(r => (r.id === updated.id ? updated : r)));
        this.busyId.set(null);
        this.messages.add({
          severity: 'success', summary: active ? UI.REACTIVATED(updated.nombre) : UI.DEACTIVATED(updated.nombre), life: 4000,
        });
      },
      error: error => {
        this.busyId.set(null);
        this.messages.add({ severity: 'error', summary: roleErrorMessage(error, UI.STATE_ERROR), life: 7000 });
        // Somebody else moved it: show what it is now.
        if ((error as { status?: number }).status === 409) this.load();
      },
    });
  }
}
