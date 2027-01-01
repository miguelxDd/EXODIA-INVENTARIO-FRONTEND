import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { Subscription } from 'rxjs';
import { VENTAS_MARGEN_UI } from '@core/constants';
import { MargenVenta, Venta } from '@core/models';
import { SessionService, VentaGestionService } from '@core/services';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';
import { UiError, errorText } from './venta-utils';

@Component({
  selector: 'app-venta-margen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ApprovalNoteComponent, CurrencyPipe, DecimalPipe, ButtonModule, MessageModule, TableModule, RequiereDeshabilitarDirective],
  template: `
    @if (visible()) {
      <section aria-labelledby="ve-det-margin" class="stack surface-panel">
        <h2 id="ve-det-margin">{{ ui.TITLE }}</h2>
        @if (loadError()) {
          <div class="row" role="alert">
            <p-message severity="warn" [text]="loadError()!" />
            <p-button type="button" label="Reintentar" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
          </div>
        }
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        @if (margin(); as m) {
          <p class="muted">{{ m.estimado ? ui.ESTIMATED : ui.REAL }}</p>
          <dl>
            <div><dt>{{ ui.NET }}</dt><dd>{{ m.neto | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            <div><dt>{{ ui.COST }}</dt><dd>{{ m.costo === null ? ui.NO_COST : (m.costo | currency: 'USD' : 'symbol' : '1.2-2') }}</dd></div>
            <div><dt>{{ ui.MARGIN }}</dt><dd>{{ m.margen === null ? ui.NO_COST : (m.margen | currency: 'USD' : 'symbol' : '1.2-2') }}</dd></div>
            <div><dt>{{ ui.PERCENT }}</dt><dd>{{ m.porcentaje === null ? ui.NO_COST : (m.porcentaje | number: '1.0-2') + ' %' }}</dd></div>
          </dl>
          @if (m.minimo !== null) { <p class="muted">{{ ui.MINIMUM((m.minimo | number: '1.0-2') ?? '') }}</p> }
          @if (missingCost()) { <p-message severity="info" [text]="ui.MISSING_COST" /> }
          @if (m.requiereAprobacion && m.aprobadoPor === null) {
            <p-message severity="warn" [text]="ui.REQUIRES" />
          } @else if (m.aprobadoPor !== null) { <p-message severity="success" [text]="ui.APPROVED" /> }
          <app-approval-note [note]="m.notaAprobacion" />
          @if (pending()) {
            <div>
              <p-button appRequiereDeshabilitar="ventas.margen.autorizar" [label]="ui.APPROVE" icon="pi pi-check" [loading]="approving()"
                (onClick)="approve()" />
            </div>
          }
          @if (m.lineas.length) {
            <details>
              <summary>{{ ui.LINES }}</summary>
              <p-table [value]="m.lineas" styleClass="p-datatable-sm" [scrollable]="true">
                <ng-template #header>
                  <tr><th>{{ ui.PRODUCT }}</th><th class="num">{{ ui.QUANTITY }}</th><th class="num">{{ ui.NET }}</th>
                    <th class="num">{{ ui.COST }}</th><th class="num">{{ ui.MARGIN }}</th><th class="num">{{ ui.PERCENT }}</th></tr>
                </ng-template>
                <ng-template #body let-line>
                  <tr>
                    <td>{{ line.descripcion }}</td>
                    <td class="num">{{ line.cantidad | number: '1.0-4' }}</td>
                    <td class="num">{{ line.neto | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                    <td class="num">{{ line.costo === null ? ui.NO_COST : (line.costo | currency: 'USD' : 'symbol' : '1.2-2') }}</td>
                    <td class="num">{{ line.margen === null ? ui.NO_COST : (line.margen | currency: 'USD' : 'symbol' : '1.2-2') }}</td>
                    <td class="num">{{ line.porcentaje === null ? '' : (line.porcentaje | number: '1.0-2') + ' %' }}</td>
                  </tr>
                </ng-template>
              </p-table>
            </details>
          }
        }
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    h2 { margin: 0; font-size: 1.15rem; }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    dl { display: flex; flex-wrap: wrap; gap: 1.5rem; margin: 0; }
    dt { font-size: 0.875rem; color: var(--p-text-muted-color); }
    dd { margin: 0; font-weight: 600; }
    .num { text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); margin: 0; }
  `,
})
export class VentaMargenComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaGestionService);
  private readonly session = inject(SessionService);

  readonly sale = input.required<Venta>();
  readonly approved = output<void>();
  readonly ui = VENTAS_MARGEN_UI;
  readonly margin = signal<MargenVenta | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly approving = signal(false);
  private request?: Subscription;

  readonly visible = computed(() => this.session.can('ventas.margen.consultar') && this.sale().estado !== 'ANULADA');
  readonly missingCost = computed(() => this.margin()?.lineas.some(line => line.costo === null) ?? false);
  readonly pending = computed(() => {
    const margin = this.margin();
    return !!margin && margin.requiereAprobacion && margin.aprobadoPor === null && this.sale().estado === 'BORRADOR';
  });

  constructor() {
    effect(() => {
      this.sale();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loadError.set(null);
    this.error.set(null);
    if (!this.visible()) return;
    this.request = this.ventas.margen(this.sale().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: margin => this.margin.set(margin),
      error: (err: UiError) => this.loadError.set(errorText(err, this.ui.LOAD_ERROR)),
    });
  }

  approve(): void {
    this.approving.set(true);
    this.error.set(null);
    this.ventas.aprobarMargen(this.sale().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: margin => {
        this.approving.set(false);
        this.margin.set(margin);
        this.approved.emit();
      },
      error: (err: UiError) => {
        this.approving.set(false);
        this.error.set(errorText(err, this.ui.ERROR));
      },
    });
  }
}
