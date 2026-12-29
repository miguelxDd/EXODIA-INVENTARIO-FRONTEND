import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { Subscription } from 'rxjs';
import { ALMACENES_UI } from '@core/constants';
import { BodegaPendiente, Sucursal } from '@core/models';
import { BodegaService } from '@core/services';
import { readApiError } from '@core/utils/api-error';

interface PendingRow extends BodegaPendiente {
  label: string;
}

/** Warning about warehouses without a branch and the dialog to assign it. */
@Component({
  selector: 'app-pending-branch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, DialogModule, MessageModule, SelectModule],
  template: `
    @if (rows().length) {
      <div class="pending-warning" role="status">
        <p-message severity="warn" [text]="ui.WARNING(rows().length)" />
        <p-button [label]="ui.OPEN" icon="pi pi-sitemap" severity="secondary" (onClick)="open()" />
      </div>
    }

    <p-dialog [header]="ui.TITLE" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [draggable]="false"
      styleClass="dialog-md">
      <p class="help">{{ ui.HELP }}</p>
      @if (done()) { <p-message severity="success" [text]="done()!" /> }
      @if (failure()) { <p-message severity="error" [text]="failure()!" /> }
      @if (branchesFailed()) {
        <div class="pending-warning">
          <p-message severity="warn" [text]="branch.LOAD_ERROR" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" [text]="true" (onClick)="retryBranches.emit()" />
        </div>
      }
      <ul class="pending-list">
        @for (row of rows(); track row.id) {
          <li>
            <span class="name">{{ row.label }}</span>
            <p-select [inputId]="'pendiente-' + row.id" [ariaLabel]="ui.BRANCH_FOR(row.label)" [options]="branchOptions()"
              optionLabel="label" optionValue="id" [placeholder]="branch.PLACEHOLDER" [filter]="true" filterBy="label"
              [loading]="branchesLoading()" appendTo="body" [ngModel]="chosen()[row.id] ?? null"
              (ngModelChange)="choose(row.id, $event)" />
            <p-button [label]="ui.ASSIGN" [ariaLabel]="ui.ASSIGN_FOR(row.label)" icon="pi pi-check"
              [disabled]="!chosen()[row.id] || saving() !== null" [loading]="saving() === row.id" (onClick)="assign(row)" />
          </li>
        }
      </ul>
      <ng-template pTemplate="footer">
        <p-button [label]="ui.CLOSE" [text]="true" severity="secondary" (onClick)="visible.set(false)" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .pending-warning { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-bottom: 1rem; }
    .help { margin-top: 0; color: var(--p-text-muted-color); }
    .pending-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.75rem; }
    .pending-list li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .name { flex: 1 1 14rem; overflow-wrap: anywhere; }
    p-select { flex: 1 1 12rem; }
  `],
})
export class PendingBranchComponent {
  readonly branches = input.required<readonly Sucursal[]>();
  readonly branchesLoading = input(false);
  readonly branchesFailed = input(false);
  /** A new value asks for the list again. */
  readonly revision = input(0);
  readonly retryBranches = output<void>();
  readonly assigned = output<void>();

  readonly ui = ALMACENES_UI.BODEGAS.PENDING;
  readonly branch = ALMACENES_UI.BODEGAS.BRANCH;
  readonly common = ALMACENES_UI.COMMON;

  private readonly service = inject(BodegaService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly rows = signal<PendingRow[]>([]);
  readonly visible = signal(false);
  readonly chosen = signal<Partial<Record<number, number>>>({});
  readonly saving = signal<number | null>(null);
  readonly done = signal<string | null>(null);
  readonly failure = signal<string | null>(null);
  readonly branchOptions = computed(() => this.branches()
    .filter(b => b.activa)
    .map(b => ({ id: b.id, label: `${b.codigo} · ${b.nombre}` })));

  constructor() {
    effect(() => {
      this.revision();
      untracked(() => this.load());
    });
  }

  open(): void {
    this.done.set(null);
    this.failure.set(null);
    this.chosen.set({});
    this.visible.set(true);
  }

  choose(bodegaId: number, branchId: number): void {
    this.chosen.update(current => ({ ...current, [bodegaId]: branchId }));
  }

  assign(row: PendingRow): void {
    const branchId = this.chosen()[row.id];
    if (!branchId || this.saving() !== null) return;
    const branchName = this.branchOptions().find(o => o.id === branchId)?.label ?? '';
    this.saving.set(row.id);
    this.done.set(null);
    this.failure.set(null);
    this.service.asignarSucursal(row.id, branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(null);
        this.done.set(this.ui.DONE(row.label, branchName));
        this.rows.update(rows => rows.filter(r => r.id !== row.id));
        this.assigned.emit();
      },
      error: (err: unknown) => {
        const { mensaje, mensajeServidor, codigo } = readApiError(err);
        this.saving.set(null);
        this.failure.set(mensajeServidor ? mensaje : this.ui.FAILED);
        // Somebody else assigned it meanwhile.
        if (codigo === 'INV-SUC-004') {
          this.load();
          this.assigned.emit();
        }
      },
    });
  }

  // The warning is secondary to the page: if it cannot be read, nothing is shown.
  private load(): void {
    this.request?.unsubscribe();
    this.request = this.service.sucursalPendiente().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.rows.set(list.map(b => ({
        ...b, label: `${b.codigo} · ${b.nombre}` + (b.activa ? '' : ` (${this.ui.INACTIVE})`),
      }))),
      error: () => this.rows.set([]),
    });
  }
}
