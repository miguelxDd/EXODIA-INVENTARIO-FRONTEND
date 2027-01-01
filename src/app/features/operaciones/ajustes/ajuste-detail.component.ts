import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { INVENTARIO_UI, UI_MESSAGES } from '@core/constants';
import { AjusteResponse } from '@core/models';
import { ContenedorCacheService, ProductoCacheService, SessionService } from '@core/services';
import { formatAmount } from '@core/utils/format-money';
import { injectSeesCosts } from '@core/utils/inject-sees-costs';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';
import type { AjusteResolution } from './ajuste-resolution-dialog.component';

const UI = INVENTARIO_UI.AJUSTES;

@Component({
  selector: 'app-ajuste-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ApprovalNoteComponent, ButtonModule, DatePipe, DayTimePipe, SkeletonModule, UsuarioNombreComponent, RequiereDeshabilitarDirective, RequiereDirective],
  template: `
    <dl class="people">
      <div>
        <dt>{{ approval.REQUESTED_BY }}</dt>
        <dd><app-usuario-nombre [id]="requester()" [detail]="true" /></dd>
      </div>
      @if (ajuste().resueltoEn; as date) {
        <div>
          <dt>{{ rejected() ? approval.REJECTED_BY : approval.APPROVED_BY }}</dt>
          <dd><app-usuario-nombre [id]="ajuste().resueltoPor" [detail]="true" /> · {{ date | appDayTime }}<app-approval-note [note]="ajuste().notaAprobacion" /></dd>
        </div>
      }
      @if (ajuste().motivoRechazo; as reason) {
        <div>
          <dt>{{ approval.REJECT_REASON }}</dt>
          <dd>{{ reason }}</dd>
        </div>
      }
    </dl>

    <div class="scroll">
      <table class="lines-table">
        <thead>
          <tr>
            <th scope="col">{{ approval.PRODUCT }}</th>
            <th scope="col" class="num">{{ pending() ? approval.BEFORE_REQUEST : ui.LINE_COLUMNS.BEFORE }}</th>
            <th scope="col" class="num">{{ pending() ? approval.AFTER_REQUEST : ui.LINE_COLUMNS.AFTER }}</th>
            <th scope="col" class="num">{{ ui.LINE_COLUMNS.DIFF }}</th>
            @if (seesCosts()) {
              <th scope="col" class="num">{{ ui.PREVIOUS_PRICE }}</th>
              <th scope="col" class="num">{{ ui.LINE_COLUMNS.PRICE }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (line of rows(); track line.id) {
            <tr>
              <td>
                @if (line.product === null) {
                  <p-skeleton width="10rem" height="1rem" />
                } @else {
                  <span>{{ line.product }}</span>
                }
                <small><code>{{ line.codigoBarras }}</code></small>
              </td>
              <td class="num">{{ line.before }}</td>
              <td class="num">{{ line.after }}</td>
              <td class="num">{{ line.difference }}</td>
              @if (seesCosts()) {
                <td class="num">{{ line.previousPrice }}</td>
                <td class="num">{{ line.newPrice }}</td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>

    @if (ajuste().asignaciones?.length) {
      <h4>{{ ui.TAKEN_TITLE }}</h4>
      <ul>
        @for (x of ajuste().asignaciones; track $index) {
          <li><code>{{ x.codigoContenedor }}</code> · {{ x.cantidad }} {{ unitName(x.unidadId) }}
            @if (x.numeroLote) { · {{ containerUi.LOT }} {{ x.numeroLote }} }
            @if (x.fechaVencimiento) { · {{ x.fechaVencimiento | date: 'dd/MM/yyyy' }} }
          </li>
        }
      </ul>
    }

    @if (pending()) {
      <p class="note">{{ approval.PENDING_NOTE }}</p>
      <div class="action-buttons" *appRequiere="'inventario.ajuste.aprobar'; else waiting">
        <p-button type="button" [label]="approval.APPROVE" icon="pi pi-check" size="small"
          appRequiereDeshabilitar="inventario.ajuste.aprobar" [requiereBloqueo]="ownReason()" (onClick)="resolve.emit({ ajuste: ajuste(), action: 'approve' })" />
        <p-button type="button" [label]="approval.REJECT" icon="pi pi-times" size="small" severity="danger" [outlined]="true"
          appRequiereDeshabilitar="inventario.ajuste.aprobar" [requiereBloqueo]="ownReason()" (onClick)="resolve.emit({ ajuste: ajuste(), action: 'reject' })" />
        @if (ownReason(); as reason) { <span class="field-hint">{{ reason }}</span> }
      </div>
      <ng-template #waiting><p class="field-hint">{{ approval.WAITING }}</p></ng-template>
    }
  `,
  styles: `
    :host { display: block; padding: 0.25rem 0.75rem; }
    .people { display: flex; flex-wrap: wrap; gap: 0.5rem 2rem; margin: 0 0 0.75rem; }
    .people dt { font-size: 0.8rem; color: var(--p-text-muted-color); }
    .people dd { margin: 0; overflow-wrap: anywhere; }
    .scroll { overflow-x: auto; }
    .lines-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .lines-table th, .lines-table td { text-align: left; padding: 0.25rem 0.75rem 0.25rem 0; }
    .lines-table .num { text-align: right; }
    td small { display: block; color: var(--p-text-muted-color); }
    .note { overflow-wrap: anywhere; }
    /* The list scrolls sideways on phones; the detail stays within the screen. */
    @media (max-width: 640px) {
      :host { position: sticky; left: 0; box-sizing: border-box; width: calc(100vw - 2rem); }
    }
  `,
})
export class AjusteDetailComponent {
  private readonly session = inject(SessionService);
  private readonly containers = inject(ContenedorCacheService);
  private readonly products = inject(ProductoCacheService);
  readonly seesCosts = injectSeesCosts();

  readonly ajuste = input.required<AjusteResponse>();
  readonly units = input.required<ReadonlyMap<number, string>>();
  readonly resolve = output<AjusteResolution>();

  readonly ui = UI;
  readonly approval = UI.APPROVAL;
  readonly containerUi = INVENTARIO_UI.CONTENEDOR_PICKER;

  readonly pending = computed(() => this.ajuste().estado === 'PENDIENTE');
  readonly rejected = computed(() => this.ajuste().estado === 'RECHAZADO');
  readonly requester = computed(() => this.ajuste().solicitadoPor ?? this.ajuste().creadoPor);
  readonly ownReason = computed(() =>
    !this.session.sinSegundaFirma() && this.requester() === this.session.userId() ? UI.APPROVAL.OWN : null);
  private readonly containerIds = computed(() => this.ajuste().lineas.map(l => l.contenedorId));
  private readonly productIds = computed(() => this.containerIds().flatMap(id => {
    const state = this.containers.state(id);
    return state.status === 'ready' && state.value.productoId !== null ? [state.value.productoId] : [];
  }));

  readonly rows = computed(() => this.ajuste().lineas.map(line => ({
    id: line.id,
    codigoBarras: line.codigoBarras,
    product: this.productLabel(line.contenedorId),
    before: this.quantity(line.cantidadAnterior, line.unidadId),
    after: this.quantity(line.cantidadNueva, line.unidadId),
    difference: this.quantity(line.cantidadAjuste, line.unidadId),
    previousPrice: this.price(line.precioAnterior),
    newPrice: this.price(line.precioNuevo),
  })));

  constructor() {
    effect(() => {
      const ids = this.containerIds();
      untracked(() => this.containers.ensure(ids));
    });
    effect(() => {
      const ids = this.productIds();
      untracked(() => this.products.ensure(ids));
    });
  }

  unitName(id: number | null | undefined): string {
    return id == null ? '' : this.units().get(id) ?? '';
  }

  private quantity(value: number | null | undefined, unit: number | null | undefined): string {
    return value == null ? UI_MESSAGES.EMPTY_VALUE : `${value} ${this.unitName(unit)}`.trim();
  }

  private price(value: number | null | undefined): string {
    return value == null ? UI_MESSAGES.EMPTY_VALUE : formatAmount(value);
  }

  /** null while loading. */
  private productLabel(containerId: number): string | null {
    const container = this.containers.state(containerId);
    if (container.status === 'loading') return null;
    if (container.status !== 'ready' || container.value.productoId === null) return UI.APPROVAL.PRODUCT_UNAVAILABLE;
    const product = this.products.state(container.value.productoId);
    if (product.status === 'loading') return null;
    return product.status === 'ready' ? `${product.value.sku} · ${product.value.nombre}` : UI.APPROVAL.PRODUCT_UNAVAILABLE;
  }
}
