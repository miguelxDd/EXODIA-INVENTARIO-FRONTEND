import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { ACTIVOS_UI, CATEGORIAS_ACTIVO_UI } from '@core/constants';
import { CategoriaActivo, PoliticaActivos } from '@core/models';
import { ActivosService, SessionService } from '@core/services';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { command, resource } from '@shared/utils/resource';

@Component({
  selector: 'app-categorias-activo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [FormsModule, ButtonModule, CheckboxModule, MessageModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, RequiereDirective],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'activos.categoria.gestionar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open(null)" />
    </div>
    <section class="surface-panel">
      @if (items.error()) {
        <app-load-error [message]="items.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="items.data() ?? []" [loading]="items.loading()" styleClass="p-datatable-sm">
          <ng-template #header>
            <tr><th>{{ assets.CODE }}</th><th>{{ assets.NAME }}</th><th class="num">{{ assets.LIFE }}</th><th class="num">{{ ui.RESIDUAL }}</th>
              <th>{{ assets.STATE }}</th><th></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr><td>{{ row.codigo }}</td><td class="wrap">{{ row.nombre }}</td><td class="num">{{ row.vidaUtilMeses }}</td>
              <td class="num">{{ row.residualPorcentaje }} %</td>
              <td><p-tag [value]="row.activa ? ui.ACTIVE : ui.INACTIVE" [severity]="row.activa ? 'success' : 'secondary'" /></td>
              <td><p-button *appRequiere="'activos.categoria.gestionar'" icon="pi pi-pencil" [text]="true" [rounded]="true"
                [ariaLabel]="ui.EDIT_LABEL(row.nombre)" (onClick)="open(row)" /></td></tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
    <section class="surface-panel" aria-labelledby="policy">
      <h2 id="policy">{{ ui.POLICY }}</h2>
      @if (policyError()) { <p-message severity="error" role="alert" [text]="policyError()!" /> }
      @if (policy.data(); as p) {
        <div class="actions">
          <p-checkbox inputId="revaluacion" [binary]="true" [ngModel]="p.permiteRevaluacion" [disabled]="!canPolicy"
            (onChange)="setPolicy({ permiteRevaluacion: $event.checked })" />
          <label for="revaluacion">{{ ui.ALLOW_REVALUATION }}</label>
          <p-checkbox inputId="deterioro" [binary]="true" [ngModel]="p.permiteDeterioro" [disabled]="!canPolicy"
            (onChange)="setPolicy({ permiteDeterioro: $event.checked })" />
          <label for="deterioro">{{ ui.ALLOW_IMPAIRMENT }}</label>
        </div>
      }
    </section>
    <app-data-dialog [(visible)]="editing" [heading]="current() ? ui.EDIT : ui.NEW" [confirmLabel]="assets.SAVE" [fields]="fields()"
      [busy]="saving.busy()" [failure]="saving.failure()" (confirmed)="save($event)" />
  `,
})
export class CategoriasPageComponent {
  private readonly api = inject(ActivosService);
  private readonly toast = inject(MessageService);

  readonly ui = CATEGORIAS_ACTIVO_UI;
  readonly assets = ACTIVOS_UI;
  readonly canPolicy = inject(SessionService).can('activos.politica.gestionar');
  readonly items = resource<CategoriaActivo[]>();
  readonly policy = resource<PoliticaActivos>();
  private readonly policyCommand = command();
  readonly policyError = computed(() => this.policy.error() ?? this.policyCommand.error());
  readonly saving = command();
  readonly editing = signal(false);
  readonly current = signal<CategoriaActivo | null>(null);

  readonly fields = computed<DataField[]>(() => {
    const row = this.current();
    const base: DataField[] = [
      { key: 'nombre', label: ACTIVOS_UI.NAME, type: 'text', required: true, maxLength: 120, value: row?.nombre },
      { key: 'vidaUtilMeses', label: ACTIVOS_UI.LIFE, type: 'integer', required: true, min: 1, max: 1200, value: row?.vidaUtilMeses },
      { key: 'residualPorcentaje', label: CATEGORIAS_ACTIVO_UI.RESIDUAL, type: 'integer', required: true, min: 0, max: 90,
        value: row?.residualPorcentaje ?? 0 },
    ];
    return row
      ? [...base, { key: 'activa', label: CATEGORIAS_ACTIVO_UI.ACTIVE, type: 'checkbox', value: row.activa }]
      : [{ key: 'codigo', label: ACTIVOS_UI.CODE, type: 'text', required: true, maxLength: 20, pattern: /^[A-Za-z0-9-]+$/ }, ...base];
  });

  constructor() {
    this.load();
    this.policy.load(this.api.politica());
  }

  load(): void {
    this.items.load(this.api.categorias());
  }

  open(row: CategoriaActivo | null): void {
    this.saving.reset();
    this.current.set(row);
    this.editing.set(true);
  }

  save(values: DataValues): void {
    const row = this.current();
    const request = row ? this.api.actualizarCategoria(row.id, { version: row.version, ...values }) : this.api.crearCategoria(values);
    this.saving.run(request, () => {
      this.editing.set(false);
      this.toast.add({ severity: 'success', summary: this.ui.SAVED });
      this.load();
    });
  }

  setPolicy(change: Partial<PoliticaActivos>): void {
    const next = { ...this.policy.data()!, ...change };
    this.policyCommand.run(this.api.guardarPolitica(next), saved => {
      this.policy.data.set(saved);
      this.toast.add({ severity: 'success', summary: this.ui.POLICY_SAVED });
    }, () => this.policy.load(this.api.politica()));
  }
}
