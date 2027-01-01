import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription, debounceTime } from 'rxjs';
import { COMPRAS_UI, CONTRATO_UI } from '@core/constants';
import { ContratoSuministro, EstadoContratoSuministro } from '@core/models';
import { ContratoSuministroService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

const PAGE = 20;

@Component({
  selector: 'app-contratos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, InputNumberModule, MessageModule,
    ProgressSpinnerModule, SelectModule, TableModule, TagModule, FormFieldComponent, TerceroLabelComponent, TerceroPickerComponent,
    RequiereDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'compras.contrato.gestionar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="create()" />
    </div>
    <form class="page-toolbar" [formGroup]="filters">
      <app-form-field [label]="ui.STATE" for="cts-estado">
        <p-select inputId="cts-estado" formControlName="estado" [options]="states" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.ALL" />
      </app-form-field>
      <app-form-field [label]="ui.SUPPLIER" for="cts-proveedor">
        <app-tercero-picker inputId="cts-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
      </app-form-field>
      <app-form-field [label]="ui.EXPIRING" for="cts-vence">
        <p-inputNumber inputId="cts-vence" formControlName="porVencerEnDias" [min]="0" [max]="3650" />
      </app-form-field>
    </form>
    <section class="surface-panel">
      @if (error()) {
        <p-message severity="error" [text]="error()!" role="alert" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load(true)" />
      }
      @if (rows().length) {
        <p-table [value]="rows()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.SUPPLIER }}</th><th>{{ ui.OBJECT }}</th><th>{{ ui.TERM }}</th><th class="num">{{ ui.CAP }}</th>
              <th class="num">{{ ui.AVAILABLE }}</th><th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/compras/contratos', row.id]">{{ row.numero }}</a></td>
              <td><app-tercero-label [id]="row.proveedorId" /></td>
              <td>{{ row.objeto }}</td>
              <td>{{ row.fechaInicio | isoDate }} – {{ row.fechaFin | isoDate }}</td>
              <td class="num">{{ (row.techoMonto | currency: 'USD' : 'symbol' : '1.2-2') ?? common.NO_VALUE }}</td>
              <td class="num">{{ (row.disponible | currency: 'USD' : 'symbol' : '1.2-2') ?? common.NO_VALUE }}</td>
              <td><p-tag [value]="ui.STATES[asState(row.estado)]" [severity]="ui.SEVERITY[asState(row.estado)]" />
                @if (row.vencido) { <p-tag severity="warn" [value]="ui.EXPIRED" /> }</td>
            </tr>
          </ng-template>
        </p-table>
        @if (more()) { <p-button [label]="ui.MORE" severity="secondary" [text]="true" [loading]="loading()" (onClick)="load(false)" /> }
      } @else if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (!error()) {
        <p class="muted">{{ ui.EMPTY }}</p>
      }
    </section>
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class ContratosPageComponent {
  private readonly api = inject(ContratoSuministroService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = CONTRATO_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly states = (Object.keys(CONTRATO_UI.STATES) as EstadoContratoSuministro[])
    .map(value => ({ value, label: CONTRATO_UI.STATES[value] }));
  readonly filters = new FormGroup({
    estado: new FormControl<EstadoContratoSuministro | null>(null),
    proveedorId: new FormControl<number | null>(null),
    porVencerEnDias: new FormControl<number | null>(null),
  });
  readonly rows = signal<ContratoSuministro[]>([]);
  readonly more = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private page = 0;
  private reading?: Subscription;

  constructor() {
    this.filters.valueChanges.pipe(debounceTime(250), takeUntilDestroyed()).subscribe(() => this.load(true));
    this.load(true);
  }

  asState(value: EstadoContratoSuministro): EstadoContratoSuministro { return value; }

  create(): void {
    void this.router.navigate(['/compras/contratos/nuevo']);
  }

  load(restart: boolean): void {
    if (restart) {
      this.page = 0;
      this.rows.set([]);
    }
    this.loading.set(true);
    this.error.set(null);
    this.reading?.unsubscribe();
    this.reading = this.api.listar(this.filters.getRawValue(), this.page, PAGE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        this.rows.update(list => [...list, ...rows]);
        this.more.set(rows.length === PAGE);
        this.page++;
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }
}
