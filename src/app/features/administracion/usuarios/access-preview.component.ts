import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { EMPTY, catchError, forkJoin, of, switchMap, tap } from 'rxjs';
import { ADMINISTRACION_UI } from '@core/constants';
import type { Rol, RolDetalle, ServicioAcciones } from '@core/models';
import { RolService, SessionService } from '@core/services';
import { listNames } from '../roles/role-errors';
import { accessGroups, effectiveRoleIds, modulesWithoutDetail } from './access-summary';

const UI = ADMINISTRACION_UI.USERS.ACCESS;
const SHORT_LIST = 6;

/** What a person will be able to do with the roles and modules being chosen, before the account exists. */
@Component({
  selector: 'app-access-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, ProgressSpinnerModule, TagModule],
  templateUrl: './access-preview.component.html',
  styleUrl: './access-preview.component.scss',
})
export class AccessPreviewComponent {
  private readonly service = inject(RolService);
  private readonly session = inject(SessionService);

  readonly headingId = input.required<string>();
  readonly roles = input.required<Rol[]>();
  readonly chosen = input.required<number[]>();
  readonly modules = input<string[]>([]);
  readonly admin = input(false);
  readonly scopeLines = input.required<string[]>();
  readonly restricted = input(false);

  readonly ui = UI;
  readonly retryLabel = ADMINISTRACION_UI.COMMON.RETRY;

  private readonly catalog = signal<ServicioAcciones[] | null>(null);
  private readonly details = signal<ReadonlyMap<number, RolDetalle>>(new Map());
  private readonly attempt = signal(0);
  readonly failed = signal(false);

  readonly ids = computed(
    () => effectiveRoleIds(this.roles(), this.chosen(), this.modules(), this.admin()),
    { equal: (a, b) => a.join() === b.join() },
  );
  readonly ready = computed(() => !!this.catalog() && this.ids().every(id => this.details().has(id)));
  readonly picked = computed(() => this.roles().filter(r => r.tipo !== 'HEREDADO' && this.chosen().includes(r.id)));
  readonly groups = computed(() => accessGroups(
    this.ids().flatMap(id => this.details().get(id) ?? []), this.catalog() ?? []));
  readonly total = computed(() => {
    const groups = this.groups();
    return UI.TOTAL(groups.reduce((sum, g) => sum + g.actions.length, 0), groups.length);
  });
  readonly risky = computed(() => this.groups().flatMap(g => g.actions.filter(a => a.high)
    .map(a => ({ code: a.code, label: `${g.service}: ${a.name}` }))));
  readonly riskyOpen = computed(() => this.risky().length <= SHORT_LIST);
  readonly limited = computed(() => this.restricted()
    ? this.groups().reduce((sum, g) => sum + g.actions.filter(a => a.scope !== 'NINGUNO').length, 0) : 0);
  // Accesos refuses to grant what the person creating the account does not hold.
  readonly notGrantable = computed(() => {
    const held = this.session.actions();
    if (!held.size) return '';
    const names = this.groups().flatMap(g => g.actions.filter(a => !held.has(a.code)).map(a => a.name));
    return names.length ? UI.NOT_GRANTABLE(listNames(names)) : '';
  });
  readonly withoutDetail = computed(() => {
    const missing = modulesWithoutDetail(this.roles(), this.modules());
    return missing.length ? UI.WITHOUT_DETAIL(missing.length) : '';
  });

  constructor() {
    const request = computed(() => ({ ids: this.ids(), attempt: this.attempt() }));
    toObservable(request).pipe(
      switchMap(({ ids }) => {
        this.failed.set(false);
        if (!ids.length) return EMPTY;
        const catalog = this.catalog();
        const missing = ids.filter(id => !this.details().has(id));
        return forkJoin({
          catalog: catalog ? of(catalog) : this.service.catalog(),
          details: missing.length ? forkJoin(missing.map(id => this.service.one(id))) : of<RolDetalle[]>([]),
        }).pipe(
          tap(result => {
            this.catalog.set(result.catalog);
            this.details.update(known => new Map([...known, ...result.details.map(d => [d.id, d] as const)]));
          }),
          catchError(() => {
            this.failed.set(true);
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe();
  }

  retry(): void {
    this.attempt.update(n => n + 1);
  }
}
