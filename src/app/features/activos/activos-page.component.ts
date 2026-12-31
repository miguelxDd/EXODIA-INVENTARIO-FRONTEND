import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ACTIVOS_UI } from '@core/constants';
import { Activo, CategoriaActivo, EstadoActivo, PaginaResponse, Sucursal } from '@core/models';
import { ActivosService, ScopeOptionsService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { command, resource } from '@shared/utils/resource';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-activos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, SelectModule, TableModule, TagModule,
    DataDialogComponent, LoadErrorComponent, RequiereDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'activos.activo.registrar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open()" />
    </div>
    <section class="surface-panel">
      <form class="page-toolbar" [formGroup]="filters" (ngSubmit)="load(0)">
        <input pInputText formControlName="buscar" [placeholder]="ui.SEARCH" [attr.aria-label]="ui.SEARCH" size="30" />
        <p-select formControlName="estado" [options]="states" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.STATE" [ariaLabel]="ui.STATE" />
        <p-select formControlName="categoriaId" [options]="categoryOptions()" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.CATEGORY" [ariaLabel]="ui.CATEGORY" />
        <p-select formControlName="sucursalId" [options]="branchOptions()" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.BRANCH" [ariaLabel]="ui.BRANCH" />
        <p-button type="submit" [label]="ui.QUERY" icon="pi pi-search" />
      </form>
      @if (items.error()) {
        <app-load-error [message]="items.error()!" (retry)="load(page())" />
      } @else {
        <p-table [value]="items.data()?.contenido ?? []" [lazy]="true" (onLazyLoad)="paginate($event)" [paginator]="true" [rows]="size"
          [first]="page() * size" [totalRecords]="items.data()?.totalElementos ?? 0" [loading]="items.loading()"
          styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.CODE }}</th><th>{{ ui.NAME }}</th><th>{{ ui.CATEGORY }}</th><th>{{ ui.BRANCH }}</th>
              <th class="num">{{ ui.COST }}</th><th class="num">{{ ui.NET }}</th><th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="[row.id]">{{ row.codigo }}</a></td>
              <td class="wrap">{{ row.nombre }}</td>
              <td>{{ row.categoriaNombre }}</td>
              <td>{{ branchName(row.sucursalId) }}</td>
              <td class="num">{{ row.costo | usd }}</td>
              <td class="num">{{ row.valorNeto | usd }}</td>
              <td><p-tag [value]="stateName(row)" [severity]="severity(row)" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="7" class="empty">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
    <app-data-dialog [(visible)]="creating" [heading]="ui.NEW" [confirmLabel]="ui.SAVE" [fields]="fields()" [busy]="saving.busy()"
      [failure]="saving.failure()" (confirmed)="save($event)" />
  `,
})
export class ActivosPageComponent {
  private readonly api = inject(ActivosService);
  private readonly router = inject(Router);
  private readonly submission = new IdempotentSubmission();

  readonly ui = ACTIVOS_UI;
  readonly size = PAGE_SIZE;
  readonly states = Object.entries(ACTIVOS_UI.STATES).map(([value, label]) => ({ value, label }));
  readonly items = resource<PaginaResponse<Activo>>();
  private readonly categories = resource<CategoriaActivo[]>();
  private readonly branches = resource<Sucursal[]>();
  readonly saving = command();
  readonly creating = signal(false);
  readonly page = signal(0);
  readonly filters = new FormGroup({
    buscar: new FormControl('', { nonNullable: true }),
    estado: new FormControl<EstadoActivo | null>(null),
    categoriaId: new FormControl<number | null>(null),
    sucursalId: new FormControl<number | null>(null),
  });

  readonly categoryOptions = computed(() => (this.categories.data() ?? []).map(c => ({ value: c.id, label: `${c.codigo} · ${c.nombre}` })));
  readonly branchOptions = computed(() => (this.branches.data() ?? []).map(b => ({ value: b.id, label: `${b.codigo} · ${b.nombre}` })));
  readonly fields = computed<DataField[]>(() => [
    { key: 'nombre', label: ACTIVOS_UI.NAME, type: 'text', required: true, maxLength: 200 },
    { key: 'categoriaId', label: ACTIVOS_UI.CATEGORY, type: 'select', required: true,
      options: this.categoryOptions().filter(o => this.categories.data()?.find(c => c.id === o.value)?.activa) },
    { key: 'sucursalId', label: ACTIVOS_UI.BRANCH, type: 'select', options: this.branchOptions() },
    { key: 'custodio', label: ACTIVOS_UI.CUSTODIAN, type: 'text', maxLength: 150 },
    { key: 'serie', label: ACTIVOS_UI.SERIAL, type: 'text', maxLength: 100 },
    { key: 'documento', label: ACTIVOS_UI.DOCUMENT, type: 'text', maxLength: 100 },
    { key: 'fechaAdquisicion', label: ACTIVOS_UI.ACQUIRED, type: 'date', required: true },
    { key: 'fechaServicio', label: ACTIVOS_UI.IN_SERVICE, type: 'date' },
    { key: 'costo', label: ACTIVOS_UI.COST, type: 'money', required: true, min: 0.01 },
    { key: 'valorResidual', label: ACTIVOS_UI.RESIDUAL, type: 'money', min: 0, hint: ACTIVOS_UI.FROM_CATEGORY },
    { key: 'vidaUtilMeses', label: ACTIVOS_UI.LIFE, type: 'integer', min: 1, max: 1200, hint: ACTIVOS_UI.FROM_CATEGORY },
  ]);

  constructor() {
    this.categories.load(this.api.categorias());
    this.branches.load(inject(ScopeOptionsService).branches());
    this.load(0);
  }

  stateName(row: Activo): string { return ACTIVOS_UI.STATES[row.estado]; }
  severity(row: Activo) { return ACTIVOS_UI.SEVERITY[row.estado]; }
  branchName(id: number | null): string {
    return id === null ? ACTIVOS_UI.NO_BRANCH : this.branchOptions().find(b => b.value === id)?.label ?? '—';
  }

  paginate(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / PAGE_SIZE);
    if (page !== this.page()) this.load(page);
  }

  load(page: number): void {
    this.page.set(page);
    const { buscar, estado, categoriaId, sucursalId } = this.filters.getRawValue();
    this.items.load(this.api.listar({
      buscar: buscar.trim() || undefined, estado: estado ?? undefined, categoriaId: categoriaId ?? undefined,
      sucursalId: sucursalId ?? undefined, page, size: PAGE_SIZE,
    }));
  }

  open(): void {
    this.saving.reset();
    this.submission.reset();
    this.creating.set(true);
  }

  save(values: DataValues): void {
    this.saving.run(this.api.registrar(values, this.submission.keyFor(values)), asset => {
      this.creating.set(false);
      void this.router.navigate(['/activos/registro', asset.id]);
    });
  }
}
