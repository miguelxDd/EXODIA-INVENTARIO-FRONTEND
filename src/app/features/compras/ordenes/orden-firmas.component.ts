import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { COMPRAS_UI } from '@core/constants';
import { AprobacionOrden } from '@core/models';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';

@Component({
  selector: 'app-orden-firmas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, TagModule, UsuarioNombreComponent],
  template: `
    <ol class="chain">
      @for (firma of current(); track $index) {
        <li>
          <p-tag [value]="ui.DECISIONS[firma.decision]" [severity]="severity[firma.decision]" />
          <strong>{{ firma.nombre }}</strong>
          @if (firma.montoDesde) { <span class="muted">{{ ui.FROM }} {{ firma.montoDesde | currency: 'USD' : 'symbol' : '1.2-2' }}</span> }
          @if (firma.usuarioId) {
            <span><app-usuario-nombre [id]="firma.usuarioId" /> · {{ firma.decididaEn | date: 'dd/MM/yyyy HH:mm' }}
              @if (firma.versionOrden != null) { · {{ ui.ON_VERSION(firma.versionOrden) }} }
            </span>
          } @else if (firma.responsables.length) {
            <span class="muted">{{ ui.CAN_SIGN }}
              @for (id of firma.responsables; track id) { <app-usuario-nombre [id]="id" /> }
            </span>
          }
        </li>
      }
    </ol>
    @if (history().length) {
      <details>
        <summary>{{ ui.HISTORY }}</summary>
        <ul>
          @for (firma of history(); track $index) {
            <li>{{ firma.nombre }} · {{ ui.DECISIONS[firma.decision] }} · <app-usuario-nombre [id]="firma.usuarioId" />
              · {{ firma.decididaEn | date: 'dd/MM/yyyy HH:mm' }}
              @if (firma.comentario) { <span>: {{ firma.comentario }}</span> }
            </li>
          }
        </ul>
      </details>
    }
  `,
  styles: `
    .chain { display: flex; flex-direction: column; gap: 0.5rem; margin: 0; padding-left: 1.25rem; }
    .chain li > * { margin-right: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
    details { margin-top: 0.75rem; }
  `,
})
export class OrdenFirmasComponent {
  readonly firmas = input.required<AprobacionOrden[]>();
  readonly ui = COMPRAS_UI.APPROVAL;
  readonly severity = { PENDIENTE: 'warn', APROBADA: 'success', RECHAZADA: 'danger' } as const;
  readonly current = computed(() => this.firmas().filter(f => f.vigente));
  // What was only asked and never decided is not history worth reading.
  readonly history = computed(() => this.firmas().filter(f => !f.vigente && f.usuarioId));
}
