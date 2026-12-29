import { DatePipe, NgTemplateOutlet } from '@angular/common';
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
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { EMPTY, Subject, catchError, switchMap, tap } from 'rxjs';
import { ADMINISTRACION_UI, ROLES_UI } from '@core/constants';
import type {
  AuditoriaAccesoResponse, AuditoriaFiltros, ResultadoAuditoria, TipoAuditoria,
} from '@core/models';
import { AuditoriaAccesoService, UsuarioService } from '@core/services';
import { adminErrorMessage } from '../admin-errors';
import { allMembers } from '../all-members';
import { browserSummary, dayKey } from './auditoria-utils';
import { CambiosTabComponent } from './cambios-tab.component';

const PAGE_SIZE = 20;
const UI = ADMINISTRACION_UI.AUDIT;

interface AuditRow {
  id: number;
  date: string;
  user: string;
  event: string;
  result: string;
  severity: 'success' | 'danger';
  reason: string;
  ip: string;
  browser: string;
  agent: string;
}

function toRow(item: AuditoriaAccesoResponse): AuditRow {
  const typed = item.usuarioEscrito ? UI.TYPED_USER(item.usuarioEscrito) : UI.UNKNOWN_USER;
  return {
    id: item.id,
    date: item.fecha,
    user: item.usuarioNombre ?? typed,
    event: UI.TYPES[item.tipo] ?? item.tipo,
    result: UI.RESULTS[item.resultado] ?? item.resultado,
    severity: item.resultado === 'EXITO' ? 'success' : 'danger',
    reason: item.motivo ?? UI.NO_REASON,
    ip: item.ip ?? ADMINISTRACION_UI.COMMON.NO_VALUE,
    browser: browserSummary(item.agente),
    agent: item.agente ?? '',
  };
}

function options<T extends string>(labels: Record<T, string>): { value: T; label: string }[] {
  return (Object.keys(labels) as T[]).map(value => ({ value, label: labels[value] }));
}

@Component({
  selector: 'app-auditoria-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, NgTemplateOutlet, ReactiveFormsModule, ButtonModule, DatePickerModule, MessageModule, PaginatorModule,
    ProgressSpinnerModule, SelectModule, TableModule, TabsModule, TagModule, CambiosTabComponent,
  ],
  templateUrl: './auditoria-page.component.html',
  styleUrl: './auditoria-page.component.scss',
})
export class AuditoriaPageComponent {
  private readonly service = inject(AuditoriaAccesoService);
  private readonly users = inject(UsuarioService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = UI;
  readonly tabs = ROLES_UI.AUDIT;
  readonly tab = signal(inject(ActivatedRoute).snapshot.queryParamMap.get('pestana') === 'cambios' ? 'cambios' : 'accesos');
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly typeOptions = options<TipoAuditoria>(UI.TYPES);
  readonly resultOptions = options<ResultadoAuditoria>(UI.RESULTS);

  readonly filters = new FormGroup({
    usuarioId: new FormControl<number | null>(this.initialUser()),
    tipo: new FormControl<TipoAuditoria | null>(null),
    resultado: new FormControl<ResultadoAuditoria | null>(null),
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
  readonly usersLoading = signal(false);
  readonly usersError = signal(false);
  readonly rows = signal<AuditRow[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal('');

  private readonly requests = new Subject<AuditoriaFiltros | null>();

  constructor() {
    this.requests.pipe(
      switchMap(query => !query ? EMPTY : this.service.list(query).pipe(
        tap(page => {
          this.rows.set(page.contenido.map(toRow));
          this.total.set(page.total);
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
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.reload());
    this.loadUsers();
    this.load();
  }

  loadUsers(): void {
    this.usersLoading.set(true);
    this.usersError.set(false);
    allMembers(this.users).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: all => {
        this.userOptions.set(all.map(u => ({ value: u.usuarioId, label: u.usuario }))
          .sort((a, b) => a.label.localeCompare(b.label, 'es')));
        this.usersLoading.set(false);
      },
      error: () => {
        this.usersError.set(true);
        this.usersLoading.set(false);
      },
    });
  }

  select(value: unknown): void {
    this.tab.set(value === 'cambios' ? 'cambios' : 'accesos');
  }

  load(): void {
    const { usuarioId, tipo, resultado, desde, hasta } = this.filters.getRawValue();
    this.loadError.set('');
    if (this.rangeInvalid()) {
      this.loading.set(false);
      this.requests.next(null);
      return;
    }
    this.loading.set(true);
    this.requests.next({
      usuarioId: usuarioId ?? undefined,
      tipo: tipo ?? undefined,
      resultado: resultado ?? undefined,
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

  private initialUser(): number | null {
    const id = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('usuarioId'));
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }
}
