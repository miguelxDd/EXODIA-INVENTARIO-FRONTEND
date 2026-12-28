import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { INVENTARIO_UI, SALE_ISSUE_UI } from '@core/constants';
import { SalidaVenta } from '@core/models';
import { SalidaVentaService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';

/** Containers the dispatch took the sale from, with their lot and location. */
@Component({
  selector: 'app-venta-issue',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonModule, MessageModule, LocationLabelComponent, ProductoLabelComponent],
  template: `
    <h2 id="ve-det-issue">{{ ui.TITLE }}</h2>
    @if (error()) {
      <div role="alert">
        <p-message severity="error" [text]="error()!" />
        <p-button type="button" [label]="retry" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    } @else if (issue() === null) {
      <p role="status"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i> {{ ui.LOADING }}</p>
    } @else {
      <ul class="lines">
        @for (line of issue()!.lineas; track $index) {
          <li>
            <app-producto-label [id]="line.productoId" /> · {{ line.cantidad }}
            <ul>
              @for (c of line.contenedores; track c.contenedorId) {
                <li>
                  <code>{{ c.codigoBarras }}</code> · {{ c.cantidad }}
                  @if (c.numeroLote) { · {{ ui.LOT }} {{ c.numeroLote }} }
                  @if (c.fechaVencimiento) { · {{ ui.EXPIRES }} {{ c.fechaVencimiento | date: 'dd/MM/yyyy' }} }
                  @if (c.ubicacionId) { · <app-location-label [bodegaId]="warehouseId()" [ubicacionId]="c.ubicacionId" /> }
                </li>
              }
            </ul>
          </li>
        } @empty {
          <li>{{ ui.EMPTY }}</li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: block; }
    ul { margin: 0.25rem 0; padding-left: 1.2rem; }
    .lines > li { margin-bottom: 0.5rem; }
  `,
})
export class VentaIssueComponent implements OnInit {
  private readonly service = inject(SalidaVentaService);
  private readonly destroyRef = inject(DestroyRef);

  readonly saleId = input.required<number>();
  readonly warehouseId = input.required<number>();

  readonly ui = SALE_ISSUE_UI;
  readonly retry = INVENTARIO_UI.COMMON.RETRY;
  readonly issue = signal<SalidaVenta | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.error.set(null);
    this.issue.set(null);
    this.service.consultar(this.saleId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: issue => this.issue.set(issue),
      error: err => this.error.set(inventarioErrorMessage(err, SALE_ISSUE_UI.ERROR)),
    });
  }
}
