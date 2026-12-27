import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, switchMap, tap } from 'rxjs';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { PanelModule } from 'primeng/panel';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { ADMINISTRACION_UI } from '@core/constants';
import type { PuntoVenta, Sucursal } from '@core/models';
import { EstructuraEmpresaService, SessionService } from '@core/services';
import { adminErrorMessage } from '../admin-errors';
import { CajaFormDialogComponent } from './caja-form-dialog.component';
import { EstadoDialogComponent, StateTarget } from './estado-dialog.component';
import { DetailTarget, FichaDialogComponent } from './ficha-dialog.component';
import { SucursalFormDialogComponent } from './sucursal-form-dialog.component';

const UI = ADMINISTRACION_UI.BRANCHES;
const NARROW = '(max-width: 640px)';

interface Status {
  value: string;
  severity: 'success' | 'secondary' | 'warn';
}

function status(branch: Sucursal): Status {
  if (branch.estado === 'DESACTIVANDO') return { value: UI.DEACTIVATING, severity: 'warn' };
  return branch.activa ? { value: UI.ACTIVE, severity: 'success' } : { value: UI.INACTIVE, severity: 'secondary' };
}

@Component({
  selector: 'app-sucursales-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonModule, MessageModule, PanelModule, ProgressSpinnerModule, TagModule, CajaFormDialogComponent,
    EstadoDialogComponent, FichaDialogComponent, SucursalFormDialogComponent,
  ],
  templateUrl: './sucursales-tab.component.html',
  styleUrl: './sucursales-tab.component.scss',
})
export class SucursalesTabComponent {
  private readonly service = inject(EstructuraEmpresaService);
  private readonly session = inject(SessionService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = UI;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly canManage = this.session.can('configuracion') || this.session.isAdmin();
  readonly companyName = computed(() => this.session.companyName() || UI.COMPANY_FALLBACK);
  readonly branches = signal<Sucursal[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly collapsed = signal<ReadonlySet<number>>(new Set());

  readonly branchForm = signal<{ branch: Sucursal | null } | null>(null);
  readonly registerForm = signal<{ branch: Sucursal; register: PuntoVenta | null } | null>(null);
  readonly stateChange = signal<StateTarget | null>(null);
  readonly detail = signal<DetailTarget | null>(null);

  readonly nodes = computed(() => this.branches().map(branch => ({
    branch,
    status: status(branch),
    codes: [UI.ESTABLISHMENT(branch.codEstable), UI.ESTABLISHMENT_TYPES[branch.tipoEstablecimiento]].join(' · '),
    toggle: { ariaLabel: UI.TOGGLE(branch.nombre) },
    registers: branch.puntosVenta.map(register => ({
      register,
      point: UI.POINT(register.codPuntoVenta),
      status: register.activo
        ? { value: UI.ACTIVE, severity: 'success' as const }
        : { value: UI.INACTIVE, severity: 'secondary' as const },
    })),
  })));

  private readonly requests = new Subject<void>();
  private loaded = false;

  constructor() {
    this.requests.pipe(
      switchMap(() => this.service.list(this.canManage).pipe(
        tap(branches => this.apply(branches)),
        catchError(error => {
          this.loadError.set(adminErrorMessage(error, UI.LOAD_ERROR));
          this.loading.set(false);
          return EMPTY;
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
    this.load();
  }

  load(): void {
    this.loadError.set('');
    this.loading.set(!this.loaded);
    this.requests.next();
  }

  toggle(id: number, collapsed: boolean | undefined): void {
    const next = new Set(this.collapsed());
    if (collapsed) next.add(id);
    else next.delete(id);
    this.collapsed.set(next);
  }

  onBranchSaved(saved: Sucursal): void {
    const created = !this.branchForm()?.branch;
    this.branchForm.set(null);
    this.toggle(saved.id, false);
    this.notify(created ? UI.FORM.CREATED : UI.FORM.SAVED);
  }

  onRegisterSaved(saved: PuntoVenta): void {
    const created = !this.registerForm()?.register;
    this.registerForm.set(null);
    this.toggle(saved.sucursalId, false);
    this.notify(created ? UI.REGISTER_FORM.CREATED : UI.REGISTER_FORM.SAVED);
  }

  onStateChanged(message: string): void {
    this.stateChange.set(null);
    this.notify(message);
  }

  private notify(summary: string): void {
    this.messages.add({ severity: 'success', summary, life: 4000 });
    this.load();
  }

  private apply(branches: Sucursal[]): void {
    if (!this.loaded && typeof window !== 'undefined' && window.matchMedia(NARROW).matches) {
      this.collapsed.set(new Set(branches.filter(branch => !branch.esCasaMatriz).map(branch => branch.id)));
    }
    this.loaded = true;
    this.branches.set(branches);
    this.loading.set(false);
  }
}
