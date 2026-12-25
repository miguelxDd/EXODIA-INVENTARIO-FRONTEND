import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { MessageModule } from 'primeng/message';
import { INVENTARIO_UI, UI_MESSAGES } from '@core/constants';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { AjusteService, WarehouseCacheService } from '@core/services';
import { AjusteResponse, PaginaResponse } from '@core/models';
import { AjusteFormDialogComponent } from './ajuste-form-dialog.component';

type AjusteRow = AjusteResponse & {
  lineCount: number;
  motivoLabel: string;
  bodegaLabel: string;
};

const PAGE_SIZE = 20;

@Component({
  selector: 'app-ajustes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, TableModule, ButtonModule, TagModule, MessageModule, AjusteFormDialogComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.NEW" icon="pi pi-plus" (onClick)="formVisible.set(true)" />
    </div>

    @if (error()) {
      <p-message severity="error" [text]="error()!" />
      <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="cargar(currentPage())" />
    }
    @if (warehouses.bodegasFailed()) {
      <p-message severity="warn" [text]="warehouseUi.BODEGAS_ERROR" />
    }
    @if (feedback()) {
      <p-message severity="success" [text]="feedback()!" />
    }

    <p-table
        [value]="rows()"
        [loading]="cargando()"
        [paginator]="true"
        [rows]="pageSize"
        [first]="currentPage() * pageSize"
        [totalRecords]="datos().totalElementos"
        [lazy]="true"
        (onLazyLoad)="onPageChange($event)"
        [showCurrentPageReport]="true"
        currentPageReportTemplate="{first} - {last} de {totalRecords}"
        [rowHover]="true"
        dataKey="id"
        styleClass="p-datatable-sm"
      >
        <ng-template pTemplate="header">
          <tr>
            <th style="width:3rem"></th>
            <th>{{ ui.COLUMNS.NUMBER }}</th>
            <th>{{ ui.COLUMNS.TYPE }}</th>
            <th>{{ ui.COLUMNS.BODEGA }}</th>
            <th>{{ ui.COLUMNS.REASON }}</th>
            <th>{{ ui.COLUMNS.STATE }}</th>
            <th>{{ ui.COLUMNS.LINES }}</th>
            <th>{{ ui.COLUMNS.DATE }}</th>
          </tr>
        </ng-template>
        <ng-template pTemplate="body" let-a let-expanded="expanded">
          <tr>
            <td>
              <p-button type="button" [pRowToggler]="a" [text]="true" [rounded]="true" size="small"
                [icon]="expanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" [ariaLabel]="ui.EXPAND_ROW" />
            </td>
            <td><code>{{ a.numeroAjuste }}</code></td>
            <td>{{ a.tipoAjusteNombre }}</td>
            <td>{{ a.bodegaLabel }}</td>
            <td>{{ a.motivoLabel }}</td>
            <td><p-tag [value]="a.estado" severity="info" /></td>
            <td>{{ a.lineCount }}</td>
            <td>{{ a.creadoEn | date:'short' }}</td>
          </tr>
        </ng-template>
        <ng-template pTemplate="expandedrow" let-a>
          <tr>
            <td></td>
            <td colspan="7">
              <table class="lines-table">
                <thead>
                  <tr>
                    <th>{{ ui.LINE_COLUMNS.BARCODE }}</th>
                    <th class="num">{{ ui.LINE_COLUMNS.BEFORE }}</th>
                    <th class="num">{{ ui.LINE_COLUMNS.AFTER }}</th>
                    <th class="num">{{ ui.LINE_COLUMNS.DIFF }}</th>
                    <th class="num">{{ ui.LINE_COLUMNS.PRICE }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of a.lineas; track l.id) {
                    <tr>
                      <td><code>{{ l.codigoBarras }}</code></td>
                      <td class="num">{{ l.cantidadAnterior ?? emptyValue }}</td>
                      <td class="num">{{ l.cantidadNueva ?? emptyValue }}</td>
                      <td class="num">{{ l.cantidadAjuste ?? emptyValue }}</td>
                      <td class="num">{{ l.precioNuevo ?? emptyValue }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </td>
          </tr>
        </ng-template>
        <ng-template pTemplate="emptymessage">
          <tr><td colspan="8" class="empty-msg">{{ ui.EMPTY }}</td></tr>
        </ng-template>
      </p-table>

      <app-ajuste-form-dialog [(visible)]="formVisible" (created)="onCreated()" />
  `,
  styles: [`
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .lines-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .lines-table th, .lines-table td { text-align: left; padding: 0.25rem 0.75rem; }
    .lines-table .num { text-align: right; }
  `]
})
export class AjustesPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ajusteService = inject(AjusteService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = INVENTARIO_UI.AJUSTES;
  readonly common = INVENTARIO_UI.COMMON;
  readonly warehouseUi = INVENTARIO_UI.WAREHOUSE;
  readonly pageSize = PAGE_SIZE;
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  private readonly requests = new Subject<number>();
  readonly formVisible = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly datos = signal<PaginaResponse<AjusteResponse>>({
    contenido: [], pagina: 0, tamanio: PAGE_SIZE, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly rows = computed<AjusteRow[]>(() =>
    this.datos().contenido.map(item => ({
      ...item,
      lineCount: item.lineas?.length ?? 0,
      motivoLabel: item.motivo || this.emptyValue,
      bodegaLabel: this.warehouses.bodegaLabel(item.bodegaId),
    }))
  );
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentPage = signal(0);

  constructor() {
    this.requests.pipe(
      tap(page => {
        this.cargando.set(true);
        this.error.set(null);
        this.currentPage.set(page);
      }),
      switchMap(pagina => this.ajusteService.listar(pagina, PAGE_SIZE).pipe(catchError(err => {
        this.error.set(inventarioErrorMessage(err, UI_MESSAGES.LOAD_AJUSTES));
        return of(null);
      }))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(data => {
      if (data) this.datos.set(data);
      this.cargando.set(false);
    });
  }

  ngOnInit(): void {
    this.warehouses.loadBodegas();
    this.cargar();
  }

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  onCreated(): void {
    this.feedback.set(this.ui.CREATED);
    this.cargar(0);
  }

  onPageChange(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? PAGE_SIZE));
    if (page !== this.currentPage()) this.cargar(page);
  }
}
