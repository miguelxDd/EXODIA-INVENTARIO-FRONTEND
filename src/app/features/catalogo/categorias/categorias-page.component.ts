import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { CATEGORIAS_UI } from '@core/constants';
import { CategoriaRequest, CategoriaResponse } from '@core/models';
import { CategoriaService } from '@core/services';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { command, resource } from '@shared/utils/resource';

/** The category and everything under it, which cannot be its own parent. */
export function branchOf(categories: readonly CategoriaResponse[], id: number): Set<number> {
  const branch = new Set([id]);
  for (let added = true; added;) {
    added = false;
    for (const category of categories) {
      if (category.padreId !== null && branch.has(category.padreId) && !branch.has(category.id)) {
        branch.add(category.id);
        added = true;
      }
    }
  }
  return branch;
}

@Component({
  selector: 'app-categorias-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ButtonModule, MessageModule, TableModule, TagModule, ToastModule, DataDialogComponent, LoadErrorComponent, RequiereDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'catalogo.categoria.gestionar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open(null)" />
    </div>
    <section class="surface-panel">
      @if (toggling.error()) { <p-message class="page-alert" severity="error" role="alert" [text]="toggling.error()!" /> }
      @if (items.error()) {
        <app-load-error [message]="items.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="items.data() ?? []" [loading]="items.loading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NAME }}</th><th>{{ ui.CODE }}</th><th>{{ ui.STATE }}</th><th></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><span [style.padding-left.rem]="(row.nivel - 1) * 1.5" [attr.title]="row.ruta">{{ row.nombre }}</span></td>
              <td><code>{{ row.codigo }}</code></td>
              <td><p-tag [value]="row.activo ? ui.ACTIVE : ui.INACTIVE" [severity]="row.activo ? 'success' : 'secondary'" /></td>
              <td class="actions-col">
                <ng-container *appRequiere="'catalogo.categoria.gestionar'">
                  @if (row.activo && row.nivel < maxLevel) {
                    <p-button icon="pi pi-plus" [text]="true" [rounded]="true" [ariaLabel]="ui.NEW_CHILD(row.nombre)"
                      (onClick)="open(null, row.id)" />
                  }
                  <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" [ariaLabel]="ui.EDIT_LABEL(row.nombre)" (onClick)="open(row)" />
                  <p-button [icon]="row.activo ? 'pi pi-ban' : 'pi pi-replay'" severity="secondary" [text]="true" [rounded]="true"
                    [ariaLabel]="row.activo ? ui.DEACTIVATE(row.nombre) : ui.REACTIVATE(row.nombre)" [disabled]="toggling.busy()"
                    (onClick)="toggle(row)" />
                </ng-container>
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
    <app-data-dialog [(visible)]="editing" [heading]="current() ? ui.EDIT : ui.NEW" [confirmLabel]="ui.SAVE" [fields]="fields()"
      [busy]="saving.busy()" [failure]="saving.failure()" (confirmed)="save($event)" />
  `,
  styles: `
    .actions-col { text-align: right; white-space: nowrap; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
  `,
})
export class CategoriasPageComponent {
  private readonly api = inject(CategoriaService);
  private readonly toast = inject(MessageService);

  readonly ui = CATEGORIAS_UI;
  readonly maxLevel = 8;
  readonly items = resource<CategoriaResponse[]>();
  readonly saving = command();
  readonly toggling = command();
  readonly editing = signal(false);
  readonly current = signal<CategoriaResponse | null>(null);
  private readonly parent = signal<number | null>(null);
  private key = crypto.randomUUID();
  private lastSubmitted = '';

  readonly fields = computed<DataField[]>(() => {
    const row = this.current();
    const all = this.items.data() ?? [];
    const excluded = row ? branchOf(all, row.id) : new Set<number>();
    const parent = row ? row.padreId : this.parent();
    return [
      { key: 'codigo', label: CATEGORIAS_UI.CODE, type: 'text', required: true, maxLength: 20,
        pattern: /^[A-Za-z0-9][A-Za-z0-9._-]{0,19}$/, hint: CATEGORIAS_UI.CODE_HINT, value: row?.codigo },
      { key: 'nombre', label: CATEGORIAS_UI.NAME, type: 'text', required: true, maxLength: 100, value: row?.nombre },
      { key: 'padreId', label: CATEGORIAS_UI.PARENT, type: 'select', hint: CATEGORIAS_UI.PARENT_HINT, value: parent,
        options: all.filter(c => !excluded.has(c.id) && (c.activo || c.id === parent)).map(c => ({ value: c.id, label: c.ruta })) },
    ];
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.items.load(this.api.listar());
  }

  open(row: CategoriaResponse | null, parent: number | null = null): void {
    this.saving.reset();
    this.toggling.reset();
    this.current.set(row);
    this.parent.set(parent);
    this.key = crypto.randomUUID();
    this.lastSubmitted = '';
    this.editing.set(true);
  }

  save(values: DataValues): void {
    const row = this.current();
    const request = values as unknown as CategoriaRequest;
    const serialized = JSON.stringify(request);
    // Same key only while retrying the same payload; edited data is a different command.
    if (serialized !== this.lastSubmitted) {
      this.key = crypto.randomUUID();
      this.lastSubmitted = serialized;
    }
    const call = row ? this.api.actualizar(row.id, row.version, request) : this.api.crear(request, this.key);
    this.saving.run(call, () => {
      this.editing.set(false);
      this.toast.add({ severity: 'success', summary: row ? this.ui.UPDATED : this.ui.CREATED });
      this.load();
    });
  }

  toggle(row: CategoriaResponse): void {
    this.toggling.run(this.api.cambiarEstado(row.id, !row.activo, row.version), () => {
      this.toast.add({ severity: 'success', summary: row.activo ? this.ui.DEACTIVATED : this.ui.REACTIVATED });
      this.load();
    }, () => this.load());
  }
}
