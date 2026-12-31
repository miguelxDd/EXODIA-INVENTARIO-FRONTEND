import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';
import { COMPRAS_UI, COTIZACION_UI } from '@core/constants';
import { CotizacionResumen, EstadoCotizacion } from '@core/models';
import { CotizacionService } from '@core/services';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-cotizaciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, SelectModule, TableModule, TagModule,
    RequiereDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'compras.cotizacion.gestionar'" [label]="ui.NEW" icon="pi pi-plus"
        routerLink="/compras/cotizaciones/nueva" />
    </div>
    <section class="surface-panel">
      <div class="page-toolbar">
        <p-select [options]="states" [formControl]="state" optionLabel="label" optionValue="value" [placeholder]="ui.ALL_STATES"
          [showClear]="true" [ariaLabel]="ui.FILTER_STATE" appendTo="body" />
      </div>
      @if (error()) {
        <div role="alert"><p-message severity="error" [text]="error()!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      } @else {
        <p-table [value]="quotes()" [loading]="loading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.FIELDS.NUMBER }}</th><th>{{ ui.FIELDS.BRANCH }}</th><th>{{ ui.FIELDS.REASON }}</th>
              <th>{{ ui.FIELDS.ANSWERS }}</th><th>{{ ui.FIELDS.DATE }}</th><th>{{ ui.FIELDS.STATE }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/compras/cotizaciones', row.id]">{{ row.numero }}</a></td>
              <td>{{ row.sucursalNombre ?? common.UNKNOWN_BRANCH }}</td>
              <td>{{ row.motivo }}</td>
              <td>{{ row.respuestas }} / {{ row.proveedores }}</td>
              <td>{{ row.creadoEn | date: 'dd/MM/yyyy' }}</td>
              <td><p-tag [value]="ui.STATES[asState(row.estado)]" [severity]="ui.SEVERITY[asState(row.estado)]" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `.empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }`,
})
export class CotizacionesPageComponent {
  private readonly api = inject(CotizacionService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly ui = COTIZACION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly size = 20;
  readonly states = Object.entries(COTIZACION_UI.STATES).map(([value, label]) => ({ value: value as EstadoCotizacion, label }));
  readonly state = new FormControl<EstadoCotizacion | null>(null);
  readonly quotes = signal<CotizacionResumen[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.state.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.first.set(0);
      this.load();
    });
    this.load();
  }

  asState(value: unknown): EstadoCotizacion { return value as EstadoCotizacion; }

  page(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    if (first === this.first()) return;
    this.first.set(first);
    this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.listar(this.state.value, this.first() / this.size, this.size)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          this.quotes.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
        },
        error: (err: UiError) => {
          this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
          this.loading.set(false);
        },
      });
  }
}
