import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { PAGOS_UI } from '@core/constants';
import { EstadoPago, FormaPago, PagoResumen } from '@core/models';
import { CuentaPorPagarService, SessionService } from '@core/services';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';

@Component({
  selector: 'app-pagos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, MessageModule, TableModule,
    TagModule, ToastModule, RequiereDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'finanzas.pago.registrar'" [label]="ui.NEW" icon="pi pi-plus" routerLink="/finanzas/pagos/nuevo" />
    </div>
    <div class="form-check" *appRequiere="'finanzas.politica.gestionar'">
      <p-checkbox inputId="separacion" [formControl]="separation" [binary]="true" />
      <label for="separacion">{{ ui.SEPARATION }}</label>
    </div>

    @if (error()) {
      <div role="alert"><p-message severity="error" [text]="error()!" />
        <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    } @else {
      <p-table [value]="rows()" [loading]="loading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
        [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.NUMBER }}</th><th>{{ ui.DATE }}</th><th>{{ ui.SUPPLIER }}</th><th>{{ ui.METHOD }}</th>
            <th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.STATE }}</th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td><a [routerLink]="['/finanzas/pagos', row.id]">{{ row.numero }}</a></td>
            <td>{{ row.fecha | isoDate }}</td>
            <td>{{ row.proveedorCodigo }} · {{ row.proveedorNombre }}</td>
            <td>{{ ui.METHOD_LABELS[method(row.formaPago)] }}</td>
            <td class="num">{{ row.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
            <td><p-tag [value]="ui.STATES[state(row.estado)]" [severity]="ui.SEVERITY[state(row.estado)]" /></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
    }
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
    .form-check { margin-bottom: 1rem; }
  `,
})
export class PagosPageComponent {
  private readonly api = inject(CuentaPorPagarService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = PAGOS_UI;
  readonly size = 20;
  readonly separation = new FormControl(true, { nonNullable: true });
  readonly rows = signal<PagoResumen[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.load();
    if (inject(SessionService).can('finanzas.politica.gestionar')) {
      this.api.politica().pipe(takeUntilDestroyed()).subscribe({
        next: policy => this.separation.setValue(policy.separarRegistroYPago, { emitEvent: false }),
        error: () => this.separation.disable({ emitEvent: false }),
      });
    }
    this.separation.valueChanges.pipe(takeUntilDestroyed()).subscribe(value => this.savePolicy(value));
  }

  state(value: unknown): EstadoPago { return value as EstadoPago; }

  method(value: unknown): FormaPago { return value as FormaPago; }

  page(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    if (first === this.first()) return;
    this.first.set(first);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.pagos(this.first() / this.size, this.size).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.rows.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  private savePolicy(value: boolean): void {
    this.api.guardarPolitica(value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.toast.add({ severity: 'success', summary: this.ui.SEPARATION_SAVED }),
      error: () => {
        this.separation.setValue(!value, { emitEvent: false });
        this.toast.add({ severity: 'error', summary: this.ui.ACTION_ERROR });
      },
    });
  }
}
