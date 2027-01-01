import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';
import { COMPRAS_UI, INSPECCION_UI } from '@core/constants';
import { EstadoInspeccion, InspeccionRecepcion } from '@core/models';
import { InspeccionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { OrdenNumeroComponent } from './orden-numero.component';

@Component({
  selector: 'app-inspecciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, SelectModule, TableModule,
    TagModule, FormFieldComponent, OrdenNumeroComponent],
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    <div class="page-toolbar">
      <app-form-field [label]="ui.STATE" for="in-estado">
        <p-select inputId="in-estado" [formControl]="state" [options]="states" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.ALL" />
      </app-form-field>
    </div>
    <section class="surface-panel">
      @if (error()) {
        <p-message severity="error" [text]="error()!" role="alert" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
      } @else if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (rows().length) {
        <p-table [value]="rows()" styleClass="p-datatable-sm" [scrollable]="true" [paginator]="rows().length > 20" [rows]="20">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.ORDER }}</th><th>{{ ui.DATE }}</th><th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/compras/inspecciones', row.id]">{{ row.numero }}</a></td>
              <td><app-orden-numero [id]="row.ordenId" /></td>
              <td>{{ row.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</td>
              <td><p-tag [value]="ui.STATES[asState(row.estado)]" [severity]="ui.SEVERITY[asState(row.estado)]" /></td>
            </tr>
          </ng-template>
        </p-table>
      } @else {
        <p class="muted">{{ ui.EMPTY }}</p>
      }
    </section>
  `,
  styles: `.muted { color: var(--p-text-muted-color); }`,
})
export class InspeccionesPageComponent {
  private readonly api = inject(InspeccionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = INSPECCION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly states = (Object.keys(INSPECCION_UI.STATES) as EstadoInspeccion[])
    .filter(s => s !== 'NO_REQUIERE')
    .map(value => ({ value, label: INSPECCION_UI.STATES[value] }));
  readonly state = new FormControl<EstadoInspeccion | null>(null);
  readonly rows = signal<InspeccionRecepcion[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  private reading?: Subscription;

  constructor() {
    this.state.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    this.load();
  }

  asState(value: EstadoInspeccion): EstadoInspeccion { return value; }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.reading?.unsubscribe();
    this.reading = this.api.listar(this.state.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }
}
