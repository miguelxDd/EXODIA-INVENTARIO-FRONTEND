import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { EMPTY, Subject, catchError, switchMap, tap } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ADMINISTRACION_UI } from '@core/constants';
import type { EntidadHistorial, HistorialFiltros, HistorialItem, Sucursal, UbicacionesMh } from '@core/models';
import { EstructuraEmpresaService, UbicacionMhService, UsuarioService } from '@core/services';
import { adminErrorMessage } from '../admin-errors';
import { allMembers } from '../all-members';
import { dayKey } from '../auditoria/auditoria-utils';
import { changeViews } from './historial-utils';

const PAGE_SIZE = 20;
const UI = ADMINISTRACION_UI.HISTORY;
const SINGLE: readonly EntidadHistorial[] = ['MARCA', 'APARIENCIA', 'REGIONAL', 'APROBACIONES'];

export interface HistorialTarget {
  entidad: EntidadHistorial;
  entidadId: number;
}

@Component({
  selector: 'app-historial-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, NgTemplateOutlet, ReactiveFormsModule, ButtonModule, DatePickerModule, MessageModule, PaginatorModule,
    ProgressSpinnerModule, SelectModule, SkeletonModule, TableModule, TagModule,
  ],
  templateUrl: './historial-panel.component.html',
  styleUrl: './historial-panel.component.scss',
  host: { '[class.compact]': '!!fixed()' },
})
export class HistorialPanelComponent implements OnInit {
  private readonly service = inject(EstructuraEmpresaService);
  private readonly users = inject(UsuarioService);
  private readonly places = inject(UbicacionMhService);
  private readonly destroyRef = inject(DestroyRef);

  /** Limits the history to one branch or register and hides those filters. */
  readonly fixed = input<HistorialTarget | null>(null);

  readonly ui = UI;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly entityOptions = (Object.keys(UI.ENTITIES) as EntidadHistorial[])
    .map(value => ({ value, label: UI.ENTITIES[value] }));

  readonly filters = new FormGroup({
    entidad: new FormControl<EntidadHistorial | null>(null),
    entidadId: new FormControl<number | null>({ value: null, disabled: true }),
    usuarioId: new FormControl<number | null>(null),
    desde: new FormControl<Date | null>(null),
    hasta: new FormControl<Date | null>(null),
  });
  private readonly values = toSignal(this.filters.valueChanges, { initialValue: this.filters.value });
  readonly hasFilters = computed(() => Object.values(this.values()).some(value => value !== null && value !== undefined));
  readonly rangeInvalid = computed(() => {
    const { desde, hasta } = this.values();
    return !!desde && !!hasta && dayKey(desde) > dayKey(hasta);
  });

  readonly branches = signal<Sucursal[]>([]);
  readonly optionsError = signal(false);
  private readonly names = signal<ReadonlyMap<number, string> | null>(null);
  readonly usersError = signal(false);
  private readonly catalog = signal<UbicacionesMh | null>(null);
  private readonly items = signal<HistorialItem[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal('');

  readonly userOptions = computed(() => [...this.names() ?? []]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es')));

  readonly whichOptions = computed(() => {
    const entity = this.values().entidad;
    if (entity === 'SUCURSAL') return this.branches().map(branch => ({ value: branch.id, label: branch.nombre }));
    if (entity === 'PUNTO_VENTA') {
      return this.branches().flatMap(branch => branch.puntosVenta
        .map(register => ({ value: register.id, label: UI.WHICH_REGISTER(register.nombre, branch.nombre) })));
    }
    return [];
  });
  readonly whichPlaceholder = computed(() => this.values().entidad ? UI.FILTER_WHICH_ALL : UI.FILTER_WHICH_NEEDS_WHAT);

  readonly rows = computed(() => {
    const names = this.names();
    const context = { catalog: this.catalog(), branches: this.branches() };
    return this.items().map((item, index) => {
      // Null while the members load, so the id never shows.
      const who = item.usuario ?? (item.usuarioId === undefined || item.usuarioId === null
        ? UI.SYSTEM
        : names?.get(item.usuarioId) ?? (names || this.usersError() ? UI.UNKNOWN_USER : null));
      return {
        key: `${item.ocurridoEn}-${item.entidad}-${index}`,
        date: item.ocurridoEn,
        who,
        // Brand, appearance and regional settings are one per company: their name adds nothing.
        what: SINGLE.includes(item.entidad) ? UI.ENTITIES[item.entidad] : `${UI.ENTITIES[item.entidad]}: ${item.entidadNombre}`,
        action: UI.ACTIONS[item.accion] ?? item.accion,
        severity: item.accion === 'DESACTIVACION' ? 'danger' as const : item.accion === 'CAMBIO' ? 'info' as const : 'success' as const,
        changes: changeViews(item, context),
      };
    });
  });

  private readonly requests = new Subject<HistorialFiltros | null>();

  constructor() {
    this.requests.pipe(
      switchMap(query => !query ? EMPTY : this.service.history(query).pipe(
        tap(page => {
          this.items.set(page.contenido);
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
    this.filters.controls.entidad.valueChanges.pipe(takeUntilDestroyed()).subscribe(entity => {
      const which = this.filters.controls.entidadId;
      which.reset(null, { emitEvent: false });
      if (entity) which.enable({ emitEvent: false });
      else which.disable({ emitEvent: false });
    });
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.reload());
  }

  ngOnInit(): void {
    this.loadUsers();
    this.loadStructure();
    this.places.obtener().pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: catalog => this.catalog.set(catalog), error: () => this.catalog.set(null) });
    this.load();
  }

  loadUsers(): void {
    this.usersError.set(false);
    allMembers(this.users).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: members => this.names.set(new Map(members.map(member => [member.usuarioId, member.usuario]))),
      error: () => this.usersError.set(true),
    });
  }

  loadStructure(): void {
    this.optionsError.set(false);
    this.service.list(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: branches => this.branches.set(branches),
      error: () => this.optionsError.set(true),
    });
  }

  load(): void {
    const { entidad, entidadId, usuarioId, desde, hasta } = this.filters.getRawValue();
    const fixed = this.fixed();
    this.loadError.set('');
    if (this.rangeInvalid()) {
      this.loading.set(false);
      this.requests.next(null);
      return;
    }
    this.loading.set(true);
    this.requests.next({
      entidad: fixed?.entidad ?? entidad ?? undefined,
      entidadId: fixed?.entidadId ?? entidadId ?? undefined,
      usuarioId: usuarioId ?? undefined,
      desde: desde ? dayKey(desde) : undefined,
      hasta: hasta ? dayKey(hasta) : undefined,
      pagina: this.first() / PAGE_SIZE,
      tamanio: PAGE_SIZE,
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
}
