import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MenuItem, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { catchError, of, switchMap } from 'rxjs';
import { SHELL_UI } from '@core/constants/navigation.constants';
import type { Sucursal } from '@core/models';
import { EstructuraEmpresaService } from '@core/services/estructura-empresa.service';
import { SessionService } from '@core/services/session.service';

const DENIED = 'ACC-041';

/** Branch the session works with; hidden while there is nothing to choose. */
@Component({
  selector: 'app-branch-selector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MenuModule],
  template: `
    @if (allowed().length > 1) {
      <p-button severity="secondary" [outlined]="true" size="small" [loading]="busy()"
        [ariaLabel]="ui.BRANCH_TRIGGER(label())" aria-haspopup="menu" (onClick)="menu.toggle($event)">
        <i class="pi pi-map-marker" aria-hidden="true"></i>
        <span class="name">{{ label() }}</span>
        <i class="pi pi-chevron-down chevron" aria-hidden="true"></i>
      </p-button>
      <p-menu #menu [model]="items()" [popup]="true" appendTo="body" />
    }
  `,
  styles: `
    :host { display: contents; }
    .name { max-width: 11rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
    .chevron { font-size: 0.65rem; }
    @media (max-width: 768px) { .name, .chevron { display: none; } }
  `,
})
export class BranchSelectorComponent {
  private readonly session = inject(SessionService);
  private readonly structure = inject(EstructuraEmpresaService);
  private readonly messages = inject(MessageService);
  protected readonly ui = SHELL_UI;

  readonly changed = output<void>();
  readonly busy = signal(false);
  private readonly branches = signal<readonly Sucursal[]>([]);

  readonly allowed = computed(() => {
    const scope = this.session.scope()?.sucursales;
    const active = this.branches().filter(branch => branch.activa);
    return scope?.modo === 'LISTA' ? active.filter(branch => scope.ids.includes(branch.id)) : active;
  });
  readonly label = computed(() =>
    this.allowed().find(branch => branch.id === this.session.branchId())?.nombre ?? this.ui.BRANCH_ALL);
  readonly items = computed<MenuItem[]>(() => {
    const selected = this.session.branchId();
    const option = (id: number | null, label: string): MenuItem => ({
      label,
      icon: id === selected ? 'pi pi-check' : 'pi pi-fw',
      command: () => void this.select(id),
    });
    return [{
      label: this.ui.BRANCH_MENU,
      items: [option(null, this.ui.BRANCH_ALL), ...this.allowed().map(branch => option(branch.id, branch.nombre))],
    }];
  });

  constructor() {
    const source = computed(() => `${this.session.companyId() ?? ''}:${this.structure.revision()}`);
    toObservable(source).pipe(
      switchMap(() => this.structure.list(false).pipe(catchError(() => of<Sucursal[]>([])))),
      takeUntilDestroyed(),
    ).subscribe(list => this.branches.set(list));
  }

  async select(branchId: number | null): Promise<void> {
    if (this.busy() || branchId === this.session.branchId()) return;
    this.busy.set(true);
    try {
      await this.session.selectBranch(branchId);
      this.changed.emit();
    } catch (error) {
      const denied = (error as { codigoError?: string }).codigoError === DENIED;
      if (denied) await this.session.refresh();
      this.messages.add({ key: 'scan', severity: 'error', summary: denied ? this.ui.BRANCH_DENIED : this.ui.BRANCH_ERROR, life: 6000 });
    } finally {
      this.busy.set(false);
    }
  }
}
