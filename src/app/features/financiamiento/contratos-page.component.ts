import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PRESTAMOS_UI } from '@core/constants';
import { ContratoPrestamo, EstadoContrato, PaginaResponse, Sucursal } from '@core/models';
import { FinanciamientoService, ScopeOptionsService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { command, resource } from '@shared/utils/resource';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-contratos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, SelectModule, TableModule, TagModule, DataDialogComponent,
    LoadErrorComponent, RequiereDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'financiamiento.contrato.registrar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open()" />
    </div>
    <section class="surface-panel">
      <div class="page-toolbar">
        <p-select [formControl]="state" [options]="states" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.STATE" [ariaLabel]="ui.STATE" />
      </div>
      @if (items.error()) {
        <app-load-error [message]="items.error()!" (retry)="load(page())" />
      } @else {
        <p-table [value]="items.data()?.contenido ?? []" [lazy]="true" (onLazyLoad)="paginate($event)" [paginator]="true" [rows]="size"
          [first]="page() * size" [totalRecords]="items.data()?.totalElementos ?? 0" [loading]="items.loading()"
          styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.LENDER }}</th><th class="num">{{ ui.PRINCIPAL }}</th><th class="num">{{ ui.BALANCE }}</th>
              <th>{{ ui.FIRST_DUE }}</th><th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="[row.id]">{{ row.numero }}</a></td><td class="wrap">{{ row.prestamistaNombre }}</td>
              <td class="num">{{ row.capital | usd }}</td><td class="num">{{ row.saldoCapital | usd }}</td>
              <td>{{ row.fechaPrimeraCuota | isoDay }}</td>
              <td><p-tag [value]="stateName(row)" [severity]="severity(row)" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
    <app-data-dialog [(visible)]="creating" [heading]="ui.NEW" [confirmLabel]="ui.SAVE" [fields]="fields()" [busy]="saving.busy()"
      [failure]="saving.failure()" (confirmed)="save($event)" />
  `,
})
export class ContratosPageComponent {
  private readonly api = inject(FinanciamientoService);
  private readonly router = inject(Router);
  private readonly submission = new IdempotentSubmission();

  readonly ui = PRESTAMOS_UI;
  readonly size = PAGE_SIZE;
  readonly states = Object.entries(PRESTAMOS_UI.STATES).map(([value, label]) => ({ value, label }));
  readonly items = resource<PaginaResponse<ContratoPrestamo>>();
  private readonly branches = resource<Sucursal[]>();
  readonly saving = command();
  readonly creating = signal(false);
  readonly page = signal(0);
  readonly state = new FormControl<EstadoContrato | null>(null);

  readonly fields = computed<DataField[]>(() => [
    { key: 'prestamista', label: PRESTAMOS_UI.LENDER, type: 'text', required: true, maxLength: 150 },
    { key: 'referenciaContrato', label: PRESTAMOS_UI.CONTRACT_REF, type: 'text', maxLength: 100 },
    { key: 'sucursalId', label: PRESTAMOS_UI.BRANCH, type: 'select',
      options: (this.branches.data() ?? []).map(b => ({ value: b.id, label: `${b.codigo} · ${b.nombre}` })) },
    { key: 'capital', label: PRESTAMOS_UI.PRINCIPAL, type: 'money', required: true, min: 0.01 },
    { key: 'tasaAnual', label: PRESTAMOS_UI.RATE, type: 'text', required: true, pattern: /^\d{1,3}(\.\d{1,4})?$/ },
    { key: 'metodo', label: PRESTAMOS_UI.METHOD, type: 'select', required: true, value: 'FRANCES',
      options: Object.entries(PRESTAMOS_UI.METHODS).map(([value, label]) => ({ value, label })) },
    { key: 'plazoMeses', label: PRESTAMOS_UI.TERM, type: 'integer', required: true, min: 1, max: 600 },
    { key: 'fechaFirma', label: PRESTAMOS_UI.SIGNED, type: 'date', required: true },
    { key: 'fechaPrimeraCuota', label: PRESTAMOS_UI.FIRST_DUE, type: 'date', required: true },
  ]);

  constructor() {
    this.branches.load(inject(ScopeOptionsService).branches());
    this.state.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load(0));
    this.load(0);
  }

  stateName(row: ContratoPrestamo): string { return PRESTAMOS_UI.STATES[row.estado]; }
  severity(row: ContratoPrestamo) { return PRESTAMOS_UI.SEVERITY[row.estado]; }

  paginate(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / PAGE_SIZE);
    if (page !== this.page()) this.load(page);
  }

  load(page: number): void {
    this.page.set(page);
    this.items.load(this.api.listar(page, PAGE_SIZE, this.state.value ?? undefined));
  }

  open(): void {
    this.saving.reset();
    this.submission.reset();
    this.creating.set(true);
  }

  save(values: DataValues): void {
    const body = { ...values, tasaAnual: Number(values['tasaAnual']) };
    this.saving.run(this.api.registrar(body, this.submission.keyFor(body)), contract => {
      this.creating.set(false);
      void this.router.navigate(['/financiamiento/contratos', contract.id]);
    });
  }
}
