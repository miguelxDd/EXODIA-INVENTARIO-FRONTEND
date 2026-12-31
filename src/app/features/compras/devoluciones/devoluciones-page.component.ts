import { CurrencyPipe, DatePipe } from '@angular/common';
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
import { COMPRAS_UI, DEVOLUCION_UI } from '@core/constants';
import { DevolucionResumen, EstadoDevolucion } from '@core/models';
import { DevolucionProveedorService } from '@core/services';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-devoluciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, SelectModule, TableModule,
    TagModule, TerceroLabelComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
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
        <p-table [value]="returns()" [loading]="loading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.FIELDS.NUMBER }}</th><th>{{ ui.FIELDS.SUPPLIER }}</th><th>{{ ui.FIELDS.ORDER }}</th>
              <th>{{ ui.FIELDS.DATE }}</th><th class="num">{{ ui.FIELDS.CREDIT }}</th><th>{{ ui.FIELDS.STATE }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/compras/devoluciones', row.id]">{{ row.numero }}</a></td>
              <td><app-tercero-label [id]="row.proveedorId" /></td>
              <td>{{ row.ordenNumero }}</td>
              <td>{{ row.creadoEn | date: 'dd/MM/yyyy' }}</td>
              <td class="num">{{ row.creditoEsperado ? (row.creditoEsperado | currency: 'USD' : 'symbol' : '1.2-2') : common.NO_VALUE }}</td>
              <td><p-tag [value]="ui.STATES[asState(row.estado)]" [severity]="ui.SEVERITY[asState(row.estado)]" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
  `,
})
export class DevolucionesPageComponent {
  private readonly api = inject(DevolucionProveedorService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly ui = DEVOLUCION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly size = 20;
  readonly states = Object.entries(DEVOLUCION_UI.STATES).map(([value, label]) => ({ value: value as EstadoDevolucion, label }));
  readonly state = new FormControl<EstadoDevolucion | null>(null);
  readonly returns = signal<DevolucionResumen[]>([]);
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

  asState(value: unknown): EstadoDevolucion { return value as EstadoDevolucion; }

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
          this.returns.set(page.contenido);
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
