import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { CATALOGO_UI } from '@core/constants';
import {
  CambioUnidadResponse, EstadoPasoCambio, LabelSource, PasoCambio, ResumenCambioCompras, ResumenCambioInventario,
  ResumenCambioVentas,
} from '@core/models';
import { EtiquetaService } from '@core/services/etiqueta.service';
import { formatQuantity } from '@core/utils/format-quantity';
import { LabelPreviewDialogComponent } from '@shared/components/label-preview-dialog/label-preview-dialog.component';
import { CambioBloqueosComponent } from './cambio-bloqueos.component';
import { summaryOf } from './cambio-unidad.utils';

type Severity = 'success' | 'info' | 'warn' | 'danger' | 'secondary';

const STEP_SEVERITY: Readonly<Record<EstadoPasoCambio, Severity>> = {
  PENDIENTE: 'secondary', ENVIADO: 'info', BLOQUEADO: 'info', RECHAZADO: 'danger', APLICADO: 'success',
  FINALIZADO: 'success', LIBERADO: 'secondary',
};

@Component({
  selector: 'app-cambio-progreso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, TagModule, LabelPreviewDialogComponent, CambioBloqueosComponent],
  template: `
    <app-label-preview-dialog [(visible)]="labelVisible" [title]="labelTitle()" [source]="labelSource()" />
    <section class="surface-panel">
      <div class="heading">
        <h2>{{ ui.PROGRESS_TITLE(from(), to()) }}</h2>
        <p-tag [value]="ui.STATES[change().estado]" [severity]="severity()" />
      </div>
      <p class="muted">{{ factorText() }}</p>
      <p class="live muted" role="status">{{ liveText() }}</p>
      <p-message [severity]="status().severity" [text]="status().text" />
      @if (change().error) { <p-message severity="error" [text]="change().error!" /> }
      @if (number()) {
        <p><strong>{{ ui.DOCUMENT(number()!) }}</strong></p>
        <p class="muted">{{ ui.BACKED(number()!) }}</p>
      }

      <ol class="steps">
        @for (step of steps(); track step.participant) {
          <li>
            <span class="service">{{ step.service }}</span>
            <p-tag [value]="step.label" [severity]="step.severity" />
            @if (step.summary) { <span class="muted">{{ step.summary }}</span> }
          </li>
        }
      </ol>

      @if (change().bloqueos.length) {
        <h3>{{ ui.BLOCKERS_TITLE }}</h3>
        <app-cambio-bloqueos [bloqueos]="change().bloqueos" />
      }

      <div class="actions">
        <p-button [label]="ui.REFRESH" icon="pi pi-refresh" severity="secondary" [text]="true" [disabled]="busy()"
          (onClick)="refresh.emit()" />
        @if (canAct() && change().cancelable) {
          <p-button [label]="ui.CANCEL_CHANGE" severity="danger" [outlined]="true" [disabled]="busy()" (onClick)="cancel.emit()" />
        }
        @if (canAct() && change().reanudable) {
          <p-button [label]="ui.RESUME" icon="pi pi-play" [loading]="busy()" (onClick)="resume.emit()" />
        }
        @if (canAct() && cancelledClean()) {
          <p-button [label]="ui.NEW_CHANGE" icon="pi pi-replay" (onClick)="restart.emit()" />
        }
      </div>
    </section>

    @if (labels().length) {
      <section class="surface-panel">
        <h3>{{ ui.LABELS_TITLE }}</h3>
        <p class="muted">{{ ui.LABELS_HINT }}</p>
        <ul class="labels">
          @for (label of labels(); track label.code) {
            <li>
              <code>{{ label.code }}</code>
              @if (label.id !== null) {
                <p-button [label]="ui.LABEL" icon="pi pi-tag" [text]="true" severity="secondary"
                  [ariaLabel]="ui.LABEL_ARIA(label.code)" (onClick)="openLabel(label.id, label.code)" />
              }
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
    .heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; }
    h2 { font-size: 1.05rem; margin: 0; }
    h3 { font-size: 1rem; margin: 1rem 0 0.5rem; }
    p { margin: 0.25rem 0; }
    .steps { list-style: none; margin: 0.75rem 0 0; padding: 0; }
    .steps li, .labels li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem; padding: 0.5rem 0; border-top: 1px solid var(--p-content-border-color); }
    .service { font-weight: 600; flex: 0 0 6rem; }
    .labels { list-style: none; margin: 0; padding: 0; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; margin-top: 1rem; }
    .live { font-size: 0.85rem; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class CambioProgresoComponent {
  private readonly etiquetas = inject(EtiquetaService);

  readonly change = input.required<CambioUnidadResponse>();
  readonly from = input.required<string>();
  readonly to = input.required<string>();
  readonly number = input<string | null>(null);
  readonly busy = input(false);
  readonly resuming = input(false);
  readonly canAct = input(false);
  readonly resume = output<void>();
  readonly cancel = output<void>();
  readonly refresh = output<void>();
  readonly restart = output<void>();

  readonly ui = CATALOGO_UI.UNIT_CHANGE;
  readonly labelVisible = signal(false);
  readonly labelSource = signal<LabelSource | null>(null);
  readonly labelTitle = signal('');

  readonly factorText = computed(() => this.ui.PHRASE(this.from(), formatQuantity(this.change().factor), this.to()));
  readonly cancelledClean = computed(() => this.change().estado === 'CANCELADO' && !this.change().pendienteLiberar);
  readonly severity = computed<Severity>(() => {
    const state = this.change().estado;
    return state === 'COMPLETADO' ? 'success' : state === 'CANCELADO' ? 'danger' : 'warn';
  });
  readonly liveText = computed(() =>
    this.resuming() ? this.ui.RESUMING : this.ui.LIVE_STATE(this.ui.STATES[this.change().estado]));
  readonly status = computed(() => {
    const change = this.change();
    if (change.estado === 'COMPLETADO') return { severity: 'success' as const, text: this.ui.COMPLETED };
    if (change.pendienteLiberar) return { severity: 'warn' as const, text: this.ui.PENDING_RELEASE };
    if (change.estado === 'CANCELADO') return { severity: 'info' as const, text: this.ui.CANCELLED };
    return { severity: 'warn' as const, text: this.ui.INTERRUPTED };
  });
  readonly steps = computed(() => [...this.change().pasos].sort((a, b) => a.orden - b.orden).map(step => ({
    participant: step.participante,
    service: this.ui.SERVICES[step.participante] ?? step.participante,
    label: this.ui.STEP_STATES[step.estado],
    severity: STEP_SEVERITY[step.estado],
    summary: this.describe(step),
  })));
  readonly labels = computed(() => {
    if (this.change().estado !== 'COMPLETADO') return [];
    const summary = summaryOf<ResumenCambioInventario>(this.change().pasos, 'inventario');
    const ids = new Map(summary?.contenedores?.map(c => [c.codigoBarras, c.contenedorId]));
    return (summary?.etiquetas ?? []).map(code => ({ code, id: ids.get(code) ?? null }));
  });

  openLabel(containerId: number, code: string): void {
    this.labelTitle.set(this.ui.LABEL_TITLE(code));
    this.labelSource.set(this.etiquetas.contenedor(containerId, `etiqueta-${code}`));
    this.labelVisible.set(true);
  }

  private describe(step: PasoCambio): string | null {
    if (!step.resumen) return null;
    switch (step.participante) {
      case 'inventario':
        return this.ui.STEP_INVENTORY((step.resumen as ResumenCambioInventario).contenedores?.length ?? 0);
      case 'ventas': {
        const summary = step.resumen as ResumenCambioVentas;
        return this.ui.STEP_SALES(summary.borradores, summary.promocionesConvertidas);
      }
      case 'compras': {
        const summary = step.resumen as ResumenCambioCompras;
        return this.ui.STEP_PURCHASES(summary.ordenesAfectadas, summary.lineasAfectadas);
      }
      default:
        return null;
    }
  }
}
