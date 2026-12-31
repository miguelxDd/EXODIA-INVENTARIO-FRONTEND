import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, catchError, map, of, switchMap, tap } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AUTHOR_UI, RESERVATIONS_UI } from '@core/constants';
import { ReservaResponse } from '@core/models';
import { ReservaService, SessionService, WarehouseCacheService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { DocumentRefComponent } from '@shared/components/document-ref/document-ref.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { RequiereDirective } from '@shared/directives/requiere.directive';

const PAGE_SIZE = 20;
const OPEN_STATES = ['PENDIENTE', 'PARCIAL'];
const SEVERITIES: Record<string, 'success' | 'info' | 'warn' | 'secondary'> = {
  PENDIENTE: 'warn', PARCIAL: 'info', CUMPLIDA: 'success', CANCELADA: 'secondary', EXPIRADA: 'secondary',
};

interface ReservationPage {
  contenido: ReservaResponse[];
  totalElementos: number;
}

@Component({
  selector: 'app-reservations-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [RequiereDirective, DayTimePipe, LoadErrorComponent,
    UsuarioNombreComponent,
    ReactiveFormsModule, ButtonModule, ConfirmDialogModule, MessageModule, MultiSelectModule, SelectModule,
    TableModule, TagModule, BodegaLabelComponent, DocumentRefComponent, ProductoLabelComponent, ProductoPickerComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>
    <section class="surface-panel">

      <div aria-live="polite">
        @if (feedback(); as f) { <p-message [severity]="f.severity" [text]="f.text" /> }
      </div>

      @if (containerId() !== null) {
        <div class="page-toolbar">
          <span>{{ containerCode() ? ui.CONTAINER_SCOPE(containerCode()!) : ui.CONTAINER_SCOPE_UNKNOWN }}</span>
          <p-button type="button" [label]="ui.SHOW_ALL" icon="pi pi-list" severity="secondary" size="small" (onClick)="showAll()" />
        </div>
      } @else {
        <form class="page-toolbar" role="search" [formGroup]="filters" [attr.aria-label]="ui.FILTERS_ARIA">
          <p-multiselect formControlName="estado" [options]="stateOptions" optionLabel="label" optionValue="value"
            [placeholder]="ui.STATE_FILTER" [ariaLabel]="ui.STATE_FILTER" [showClear]="true" />
          <p-select formControlName="bodegaId" [options]="warehouses.bodegaOptions()" optionLabel="label" optionValue="id"
            [filter]="true" filterBy="label" [showClear]="true" [placeholder]="ui.WAREHOUSE_FILTER" [ariaLabel]="ui.WAREHOUSE_FILTER" />
          @if (canReadCatalog) {
            <app-producto-picker class="product" formControlName="productoId" [placeholder]="ui.PRODUCT_FILTER" />
          }
        </form>
      }

      @if (loadError()) {
        <app-load-error [message]="loadError()!" (retry)="reload()" />
      } @else {
      <p-table [value]="data().contenido" [lazy]="containerId() === null" [paginator]="containerId() === null" [rows]="pageSize"
        [first]="page() * pageSize" [totalRecords]="data().totalElementos" [loading]="loading()" (onLazyLoad)="onPageChange($event)"
        responsiveLayout="scroll" styleClass="p-datatable-sm">
        <ng-template pTemplate="header">
          <tr>
            <th>{{ ui.COLUMNS.PRODUCT }}</th>
            <th>{{ ui.COLUMNS.CONTAINER }}</th>
            <th>{{ ui.COLUMNS.WAREHOUSE }}</th>
            <th class="num">{{ ui.COLUMNS.RESERVED }}</th>
            <th class="num">{{ ui.COLUMNS.PENDING }}</th>
            <th>{{ ui.COLUMNS.STATE }}</th>
            <th>{{ ui.COLUMNS.REFERENCE }}</th>
            <th>{{ ui.COLUMNS.EXPIRES }}</th>
            <th>{{ authorUi.REGISTERED_BY }}</th>
            <th></th>
          </tr>
        </ng-template>
        <ng-template pTemplate="body" let-r>
          <tr>
            <td><app-producto-label [id]="r.productoId" /></td>
            <td><code>{{ r.codigoBarras }}</code></td>
            <td><app-bodega-label [id]="r.bodegaId" /></td>
            <td class="num">{{ r.cantidadReservada }}</td>
            <td class="num">{{ r.cantidadPendiente ?? r.cantidadReservada }}</td>
            <td><p-tag [value]="stateLabel(r.estado)" [severity]="severity(r.estado)" /></td>
            <td><app-document-ref [type]="r.tipoReferencia" [id]="r.referenciaId" /></td>
            <td>{{ r.fechaExpiracion ? (r.fechaExpiracion | appDayTime) : '—' }}</td>
            <td><app-usuario-nombre [id]="r.creadoPor" /></td>
            <td>
              @if (isOpen(r.estado)) {
                <p-button *appRequiere="'inventario.reserva.gestionar'" type="button" [label]="ui.RELEASE" icon="pi pi-lock-open" size="small" severity="secondary" [outlined]="true"
                  [ariaLabel]="ui.RELEASE_ARIA(r.codigoBarras)" [loading]="releasing() === r.id" [disabled]="releasing() !== null"
                  (onClick)="askRelease(r)" />
              }
            </td>
          </tr>
        </ng-template>
        <ng-template pTemplate="emptymessage">
          <tr><td colspan="9" class="empty-msg">{{ ui.EMPTY }}</td></tr>
        </ng-template>
      </p-table>
      }
    </section>

    <p-confirmdialog />
  `,
  styles: `
    .num { text-align: right; }
    .product { min-width: 16rem; }
  `,
})
export class ReservationsPageComponent {
  readonly authorUi = AUTHOR_UI;
  private readonly service = inject(ReservaService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = RESERVATIONS_UI;
  readonly pageSize = PAGE_SIZE;
  readonly canReadCatalog = inject(SessionService).can('catalogo.producto.consultar');
  readonly stateOptions = Object.entries(RESERVATIONS_UI.STATE_LABELS).map(([value, label]) => ({ value, label }));

  readonly data = signal<ReservationPage>({ contenido: [], totalElementos: 0 });
  readonly page = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly releasing = signal<number | null>(null);
  readonly feedback = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  readonly filters = new FormGroup({
    estado: new FormControl<string[]>(OPEN_STATES, { nonNullable: true }),
    bodegaId: new FormControl<number | null>(numberParam(this.route.snapshot.queryParamMap.get('bodegaId'))),
    productoId: new FormControl<number | null>(numberParam(this.route.snapshot.queryParamMap.get('productoId'))),
  });

  /** «Ver reservas» of a single container arrives in the address. */
  readonly containerId = toSignal(this.route.queryParamMap.pipe(map(params => numberParam(params.get('contenedorId')))),
    { initialValue: numberParam(this.route.snapshot.queryParamMap.get('contenedorId')) });
  readonly containerCode = computed(() => this.containerId() === null ? null : this.data().contenido[0]?.codigoBarras ?? null);

  private readonly requests = new Subject<void>();

  constructor() {
    this.warehouses.loadBodegas();
    this.requests.pipe(
      tap(() => {
        this.loading.set(true);
        this.loadError.set(null);
      }),
      switchMap(() => this.request().pipe(catchError(error => {
        this.loadError.set(inventarioErrorMessage(error, RESERVATIONS_UI.LOAD_ERROR));
        return of({ contenido: [], totalElementos: 0 });
      }))),
      takeUntilDestroyed(),
    ).subscribe(result => {
      this.data.set(result);
      this.loading.set(false);
    });
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.page.set(0);
      this.reload();
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => this.reload());
  }

  reload(): void {
    this.requests.next();
  }

  onPageChange(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? PAGE_SIZE));
    if (page === this.page()) return;
    this.page.set(page);
    this.reload();
  }

  showAll(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  isOpen(state: string): boolean {
    return OPEN_STATES.includes(state);
  }

  stateLabel(state: string): string {
    return RESERVATIONS_UI.STATE_LABELS[state] ?? state;
  }

  severity(state: string): 'success' | 'info' | 'warn' | 'secondary' {
    return SEVERITIES[state] ?? 'secondary';
  }

  askRelease(reservation: ReservaResponse): void {
    this.confirmation.confirm({
      header: RESERVATIONS_UI.RELEASE_HEADER,
      message: RESERVATIONS_UI.RELEASE_CONFIRM,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: RESERVATIONS_UI.YES,
      rejectLabel: RESERVATIONS_UI.NO,
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.release(reservation.id),
    });
  }

  private release(id: number): void {
    this.releasing.set(id);
    this.feedback.set(null);
    this.service.liberar(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.releasing.set(null);
        this.feedback.set({ severity: 'success', text: RESERVATIONS_UI.RELEASED });
        this.reload();
      },
      error: error => {
        this.releasing.set(null);
        this.feedback.set({ severity: 'error', text: inventarioErrorMessage(error, RESERVATIONS_UI.RELEASE_ERROR) });
        this.reload();
      },
    });
  }

  private request() {
    const containerId = this.containerId();
    if (containerId !== null) {
      return this.service.porContenedor(containerId).pipe(map(list => ({ contenido: list, totalElementos: list.length })));
    }
    const { estado, bodegaId, productoId } = this.filters.getRawValue();
    return this.service.buscar({
      estado: estado?.length ? estado : undefined, bodegaId: bodegaId ?? undefined, productoId: productoId ?? undefined,
      pagina: this.page(), tamanio: PAGE_SIZE,
    });
  }
}

function numberParam(value: string | null): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
