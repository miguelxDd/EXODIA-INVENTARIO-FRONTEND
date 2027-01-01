import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';
import { COMPRAS_UI, EXPEDIENTE_UI } from '@core/constants';
import { EstadoExpediente, Expediente, ExpedienteResumen } from '@core/models';
import { ExpedienteImportacionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { UiError, failureText } from '../ordenes/orden-utils';
import { ExpedienteDialogComponent } from './expediente-dialog.component';

@Component({
  selector: 'app-expedientes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, SelectModule, TableModule,
    TagModule, FormFieldComponent, TerceroPickerComponent, RequiereDirective, ExpedienteDialogComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'compras.expediente.gestionar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="creating.set(true)" />
    </div>
    <form class="page-toolbar" [formGroup]="filters">
      <app-form-field [label]="ui.STATE" for="exf-estado">
        <p-select inputId="exf-estado" formControlName="estado" [options]="states" optionLabel="label" optionValue="value"
          [showClear]="true" [placeholder]="ui.ALL" />
      </app-form-field>
      <app-form-field [label]="ui.SUPPLIER" for="exf-proveedor">
        <app-tercero-picker inputId="exf-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
      </app-form-field>
    </form>
    <section class="surface-panel">
      @if (error()) {
        <p-message severity="error" [text]="error()!" role="alert" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load(0)" />
      }
      @if (rows().length) {
        <p-table [value]="rows()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.SUPPLIER }}</th><th>{{ ui.INCOTERM }}</th><th>{{ ui.ORDERS }}</th>
              <th class="num">{{ ui.SHIPMENTS }}</th><th class="num">{{ ui.IN_TRANSIT }}</th><th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/compras/expedientes', row.id]">{{ row.numero }}</a></td>
              <td>{{ row.proveedorNombre }}</td>
              <td>{{ row.incoterm }}</td>
              <td>{{ row.ordenes.join(', ') }}</td>
              <td class="num">{{ row.embarques }}</td>
              <td class="num">{{ row.embarquesEnTransito }}</td>
              <td><p-tag [value]="stateLabel(row.estado)" [severity]="severity(row.estado)" /></td>
            </tr>
          </ng-template>
        </p-table>
      } @else if (!loading() && !error()) {
        <p class="muted">{{ ui.EMPTY }}</p>
      }
      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (more()) {
        <p-button [label]="ui.MORE" severity="secondary" [text]="true" (onClick)="load(page + 1)" />
      }
    </section>
    @if (creating()) {
      <app-expediente-dialog (visibleChange)="creating.set(false)" (saved)="open($event)" />
    }
  `,
  styles: `.num { text-align: right; } .muted { color: var(--p-text-muted-color); }`,
})
export class ExpedientesPageComponent {
  private readonly api = inject(ExpedienteImportacionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = EXPEDIENTE_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly states = (Object.keys(EXPEDIENTE_UI.STATES) as EstadoExpediente[])
    .map(value => ({ value, label: EXPEDIENTE_UI.STATES[value] }));
  readonly filters = new FormGroup({
    estado: new FormControl<EstadoExpediente | null>(null),
    proveedorId: new FormControl<number | null>(null),
  });
  readonly rows = signal<ExpedienteResumen[]>([]);
  readonly loading = signal(false);
  readonly more = signal(false);
  readonly error = signal<string | null>(null);
  readonly creating = signal(false);
  page = 0;
  private reading?: Subscription;

  constructor() {
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load(0));
    this.load(0);
  }

  stateLabel(state: EstadoExpediente): string { return this.ui.STATES[state]; }
  severity(state: EstadoExpediente) { return this.ui.STATE_SEVERITY[state]; }

  load(page: number): void {
    this.reading?.unsubscribe();
    this.error.set(null);
    this.loading.set(true);
    if (page === 0) this.rows.set([]);
    this.reading = this.api.listar({ ...this.filters.getRawValue(), pagina: page }).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.page = page;
          this.rows.update(rows => page === 0 ? result.contenido : [...rows, ...result.contenido]);
          this.more.set(result.contenido.length === 20);
          this.loading.set(false);
        },
        error: (err: UiError) => {
          this.loading.set(false);
          this.error.set(failureText(err, this.ui.LOAD_ERROR));
        },
      });
  }

  open(file: Expediente): void {
    this.creating.set(false);
    void this.router.navigate(['/compras/expedientes', file.id]);
  }
}
