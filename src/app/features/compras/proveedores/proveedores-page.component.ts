import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';
import { COMPRAS_UI, PROVEEDOR_UI } from '@core/constants';
import { EstadoHomologacion, PerfilProveedor } from '@core/models';
import { ProveedorComercialService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

const PAGE = 20;

@Component({
  selector: 'app-proveedores-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, SelectModule,
    TableModule, TagModule, FormFieldComponent, TerceroLabelComponent, TerceroPickerComponent],
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    <div class="page-toolbar">
      <app-form-field [label]="ui.STATE" for="pv-estado">
        <p-select inputId="pv-estado" [formControl]="state" [options]="states" optionLabel="label" optionValue="value"
          [showClear]="true" [placeholder]="ui.ALL" />
      </app-form-field>
      <app-form-field [label]="ui.OPEN" for="pv-abrir">
        <app-tercero-picker inputId="pv-abrir" [formControl]="open" partyRole="PROVEEDOR" />
      </app-form-field>
    </div>
    <section class="surface-panel">
      @if (error()) {
        <p-message severity="error" [text]="error()!" role="alert" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load(true)" />
      }
      @if (rows().length) {
        <p-table [value]="rows()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.SUPPLIER }}</th><th>{{ ui.STATE }}</th><th>{{ ui.RISK }}</th><th>{{ ui.EXPIRES }}</th><th>{{ ui.CURRENCY }}</th><th class="num">{{ ui.CREDIT }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/compras/proveedores', row.proveedorId]"><app-tercero-label [id]="row.proveedorId" /></a></td>
              <td><p-tag [value]="ui.STATES[asState(row.estadoVigente)]" [severity]="ui.SEVERITY[asState(row.estadoVigente)]" />
                @if (row.estado !== row.estadoVigente) { <small class="muted">{{ ui.EXPIRED(ui.STATES[asState(row.estado)]) }}</small> }
              </td>
              <td>{{ row.riesgo ? ui.RISKS[asRisk(row.riesgo)] : common.NO_VALUE }}</td>
              <td>{{ row.vence | isoDate }}</td>
              <td>{{ row.moneda }}</td>
              <td class="num">{{ row.diasCredito ?? common.NO_VALUE }}</td>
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
    .num { text-align: right; }
    .muted { color: var(--p-text-muted-color); display: block; }
  `,
})
export class ProveedoresPageComponent {
  private readonly api = inject(ProveedorComercialService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = PROVEEDOR_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly states = (Object.keys(PROVEEDOR_UI.STATES) as EstadoHomologacion[])
    .map(value => ({ value, label: PROVEEDOR_UI.STATES[value] }));
  readonly state = new FormControl<EstadoHomologacion | null>(null);
  readonly open = new FormControl<number | null>(null);
  readonly rows = signal<PerfilProveedor[]>([]);
  readonly more = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private page = 0;
  private reading?: Subscription;

  constructor() {
    this.state.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load(true));
    this.open.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => {
      if (id !== null) void this.router.navigate(['/compras/proveedores', id]);
    });
    this.load(true);
  }

  asState(value: EstadoHomologacion): EstadoHomologacion { return value; }
  asRisk(value: 'BAJO' | 'MEDIO' | 'ALTO'): 'BAJO' | 'MEDIO' | 'ALTO' { return value; }

  load(restart: boolean): void {
    if (restart) {
      this.page = 0;
      this.rows.set([]);
    }
    this.loading.set(true);
    this.error.set(null);
    this.reading?.unsubscribe();
    this.reading = this.api.listar(this.state.value, this.page, PAGE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
