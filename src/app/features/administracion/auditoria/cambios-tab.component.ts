import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { EMPTY, Subject, catchError, forkJoin, of, switchMap, tap } from 'rxjs';
import { ADMINISTRACION_UI, ADMIN_MODULES, ROLES_UI } from '@core/constants';
import type { AccionCambio, Alcance, CambioPermiso, CambiosFiltros, ServicioAcciones } from '@core/models';
import { BodegaService, EstructuraEmpresaService, RolService, SessionService, UsuarioService } from '@core/services';
import { loadScopeStructure, type ScopeStructure } from '../alcance/scope-structure';
import { scopeSummary } from '../alcance/scope-summary';
import { allMembers } from '../all-members';
import { indexActions } from '../roles/matrix-utils';
import { roleErrorMessage } from '../roles/role-errors';
import { dayKey } from './auditoria-utils';
import { changeRow } from './cambios-utils';

const PAGE_SIZE = 20;
const UI = ROLES_UI.AUDIT;
const MODULES: ReadonlyMap<string, string> = new Map(ADMIN_MODULES.map(m => [m.value, m.label]));

/** Who changed roles, permissions, scope or policy, and what changed. */
@Component({
  selector: 'app-cambios-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, ReactiveFormsModule, ButtonModule, DatePickerModule, MessageModule, PaginatorModule, ProgressSpinnerModule,
    SelectModule, TableModule,
  ],
  templateUrl: './cambios-tab.component.html',
  styleUrl: './auditoria-page.component.scss',
})
export class CambiosTabComponent {
  private readonly service = inject(RolService);
  private readonly users = inject(UsuarioService);
  private readonly session = inject(SessionService);
  private readonly branches = inject(EstructuraEmpresaService);
  private readonly warehouses = inject(BodegaService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;

  readonly ui = UI;
  readonly retry = ADMINISTRACION_UI.COMMON.RETRY;
  readonly pageSize = PAGE_SIZE;
  // ALCANCE only appears in old records; the API does not filter by it.
  readonly actionOptions = (Object.keys(UI.ACTIONS) as AccionCambio[]).filter(a => a !== 'ALCANCE')
    .map(value => ({ value, label: UI.ACTIONS[value] }));
  readonly canSeeRoles = computed(() => this.session.can('accesos.rol.consultar'));
  readonly canSeeUsers = computed(() => this.session.can('accesos.usuario.consultar'));

  readonly filters = new FormGroup({
    usuarioId: new FormControl<number | null>(this.fromUrl('usuarioId')),
    rolId: new FormControl<number | null>(this.fromUrl('rolId')),
    accion: new FormControl<AccionCambio | null>(null),
    desde: new FormControl<Date | null>(null),
    hasta: new FormControl<Date | null>(null),
  });
  private readonly values = toSignal(this.filters.valueChanges, { initialValue: this.filters.value });
  readonly hasFilters = computed(() => Object.values(this.values()).some(value => value !== null && value !== undefined));
  readonly rangeInvalid = computed(() => {
    const { desde, hasta } = this.values();
    return !!desde && !!hasta && dayKey(desde) > dayKey(hasta);
  });

  readonly userOptions = signal<{ value: number; label: string }[]>([]);
  readonly roleOptions = signal<{ value: number; label: string }[]>([]);
  readonly optionsError = signal(false);
  private readonly catalog = signal<ServicioAcciones[]>([]);
  private readonly structure = signal<ScopeStructure | null>(null);
  private readonly changes = signal<CambioPermiso[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal('');

  readonly rows = computed(() => {
    const actions = indexActions(this.catalog());
    const structure = this.structure();
    const context = {
      actionName: (code: string) => actions.get(code)?.nombre,
      moduleName: (code: string) => MODULES.get(code) ?? code,
      scopeText: (scope: Alcance) => scopeSummary(scope, structure).join('; '),
    };
    return this.changes().map(change => changeRow(change, context));
  });

  private readonly requests = new Subject<CambiosFiltros | null>();

  constructor() {
    this.requests.pipe(
      switchMap(query => !query ? EMPTY : this.service.changes(query).pipe(
        tap(page => {
          this.changes.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
        }),
        catchError(error => {
          this.loadError.set(roleErrorMessage(error, UI.LOAD_ERROR));
          this.loading.set(false);
          return EMPTY;
        }),
      )),
      takeUntilDestroyed(),
    ).subscribe();
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.reload());
    this.loadOptions();
    this.load();
    // Both only make the detail readable.
    this.service.catalog().pipe(catchError(() => of([])), takeUntilDestroyed()).subscribe(list => this.catalog.set(list));
    loadScopeStructure(this.branches, this.warehouses).pipe(catchError(() => of(null)), takeUntilDestroyed())
      .subscribe(structure => this.structure.set(structure));
  }

  loadOptions(): void {
    this.optionsError.set(false);
    forkJoin({
      users: this.canSeeUsers() ? allMembers(this.users) : of([]),
      roles: this.canSeeRoles() ? this.service.list(true) : of([]),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ users, roles }) => {
        const byName = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, 'es');
        this.userOptions.set(users.map(u => ({ value: u.usuarioId, label: u.usuario })).sort(byName));
        this.roleOptions.set(roles.map(r => ({ value: r.id, label: r.nombre })).sort(byName));
      },
      error: () => this.optionsError.set(true),
    });
  }

  load(): void {
    const { usuarioId, rolId, accion, desde, hasta } = this.filters.getRawValue();
    this.loadError.set('');
    if (this.rangeInvalid()) {
      this.loading.set(false);
      this.requests.next(null);
      return;
    }
    this.loading.set(true);
    this.requests.next({
      usuarioId: usuarioId ?? undefined,
      rolId: rolId ?? undefined,
      accion: accion ?? undefined,
      desde: desde ? dayKey(desde) : undefined,
      hasta: hasta ? dayKey(hasta) : undefined,
      pagina: this.first() / PAGE_SIZE,
      tamano: PAGE_SIZE,
    });
  }

  reload(): void {
    this.first.set(0);
    this.load();
  }

  onPage(event: PaginatorState): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  clearFilters(): void {
    this.filters.reset();
  }

  private fromUrl(name: string): number | null {
    const id = Number(this.params.get(name));
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }
}
