import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { debounceTime } from 'rxjs';
import {
  PROMOCIONES_UI, PROMOCION_SITUACION_LABELS, PROMOCION_SITUACION_SEVERITY, PROMOCION_TIPO_LABELS, VENTAS_UI,
} from '@core/constants';
import { Promocion, TipoPromocion } from '@core/models';
import { PromocionService } from '@core/services';
import { UiError, serverDetail } from '../ventas/venta-utils';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-promociones-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, SelectModule, TableModule,
    TagModule, ToastModule, DatePipe, RequiereDeshabilitarDirective,
  ],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button appRequiereDeshabilitar="ventas.promocion.gestionar" [label]="ui.NEW" icon="pi pi-plus" (onClick)="create()" />
    </div>

    <div class="surface-panel">
      <div class="filters" role="search">
        <input pInputText type="search" [formControl]="search" [placeholder]="ui.SEARCH" [attr.aria-label]="ui.SEARCH" />
        <p-select [formControl]="type" [options]="types" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.ALL_TYPES" [ariaLabel]="ui.TYPE" />
      </div>

      @if (loadError()) {
        <div class="stack" role="alert">
          <p-message severity="error" [text]="loadError()!" />
          <div><p-button [label]="retry" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
        </div>
      }

      <p-table [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize"
        [first]="first()" [totalRecords]="total()" [loading]="loading()" [scrollable]="true" styleClass="p-datatable-sm">
        <ng-template #header>
          <tr>
            <th>{{ ui.NAME }}</th><th>{{ ui.TYPE }}</th><th>{{ ui.VALIDITY }}</th><th class="num">{{ ui.USES }}</th>
            <th>{{ ui.STATE }}</th><th><span class="sr-only">{{ ui.ACTIONS }}</span></th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>
              <strong>{{ row.nombre }}</strong>
              @if (row.codigoCupon) { <small class="muted block">{{ ui.COUPON(row.codigoCupon) }}</small> }
            </td>
            <td>{{ typeLabels[asType(row)] }}</td>
            <td>
              {{ row.vigenteDesde | date: 'dd/MM/yy HH:mm' }} –
              {{ row.vigenteHasta ? (row.vigenteHasta | date: 'dd/MM/yy HH:mm') : ui.OPEN_END }}
            </td>
            <td class="num">{{ row.usos }}{{ row.limiteUsos ? ' / ' + row.limiteUsos : '' }}</td>
            <td><p-tag [value]="stateLabel(row)" [severity]="stateSeverity(row)" /></td>
            <td class="actions">
              <p-button appRequiereDeshabilitar="ventas.promocion.gestionar" icon="pi pi-pencil" [text]="true" [rounded]="true"
                [requiereAyuda]="ui.EDIT" [ariaLabel]="ui.EDIT + ' ' + row.nombre" (onClick)="edit(row)" />
              <p-button appRequiereDeshabilitar="ventas.promocion.gestionar" [icon]="row.activa ? 'pi pi-pause' : 'pi pi-play'"
                [text]="true" [rounded]="true" severity="secondary" [requiereAyuda]="row.activa ? ui.DEACTIVATE : ui.ACTIVATE"
                [ariaLabel]="(row.activa ? ui.DEACTIVATE : ui.ACTIVATE) + ' ' + row.nombre" (onClick)="toggle(row)" />
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="6" class="empty-msg">{{ loadError() ? '' : ui.EMPTY }}</td></tr>
        </ng-template>
      </p-table>
    </div>

  `,
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1rem; }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1rem; }
    .muted { color: var(--p-text-muted-color); }
    .block { display: block; }
    .num { text-align: right; white-space: nowrap; }
    .actions { white-space: nowrap; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
  `,
})
export class PromocionesListPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly promociones = inject(PromocionService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  readonly ui = PROMOCIONES_UI.LIST;
  readonly retry = VENTAS_UI.COMMON.RETRY;
  readonly typeLabels = PROMOCION_TIPO_LABELS;
  readonly types = (Object.keys(PROMOCION_TIPO_LABELS) as TipoPromocion[])
    .map(value => ({ value, label: PROMOCION_TIPO_LABELS[value] }));
  readonly pageSize = PAGE_SIZE;

  readonly rows = signal<Promocion[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly search = new FormControl('', { nonNullable: true });
  readonly type = new FormControl<TipoPromocion | null>(null);

  constructor() {
    this.search.valueChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.restart());
    this.type.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.restart());
  }

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.promociones.listar({
      tipo: this.type.value, q: this.search.value, pagina: this.first() / PAGE_SIZE, tamano: PAGE_SIZE,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.rows.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  create(): void { void this.router.navigate(['/ventas/promociones/nueva']); }
  edit(row: Promocion): void { void this.router.navigate(['/ventas/promociones', row.id]); }
  asType(row: Promocion): TipoPromocion { return row.tipo; }
  stateLabel(row: Promocion): string { return PROMOCION_SITUACION_LABELS[row.situacion]; }
  stateSeverity(row: Promocion) { return PROMOCION_SITUACION_SEVERITY[row.situacion]; }

  toggle(row: Promocion): void {
    this.promociones.cambiarEstado(row.id, row.version, !row.activa).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.load(),
      error: (err: UiError) => {
        this.toast.add({ severity: 'error', summary: serverDetail(err) || this.ui.STATE_ERROR });
        this.load();
      },
    });
  }

  private restart(): void {
    this.first.set(0);
    this.load();
  }
}
