import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CATALOGO_UI } from '@core/constants';
import { BloqueoCambio } from '@core/models';
import { ScanResolutionService } from '@core/services/scan-resolution.service';
import { BlockerTarget, blockerTarget } from './cambio-unidad.utils';

@Component({
  selector: 'app-cambio-bloqueos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule],
  template: `
    <ul class="blockers">
      @for (row of rows(); track row.key) {
        <li>
          <span class="service">{{ row.service }}</span>
          <span class="message">{{ row.message }}</span>
          @if (row.target; as target) {
            @if (target.lookup) {
              <p-button [label]="ui.OPEN_DOCUMENT + ' ' + target.lookup" icon="pi pi-external-link" [link]="true"
                [loading]="opening() === row.key" (onClick)="open(row.key, target)" />
            } @else {
              <a class="open" [routerLink]="target.commands" [queryParams]="target.queryParams"
                [attr.aria-label]="target.label ?? ui.OPEN_DOCUMENT_ARIA(row.reference)">{{ target.label ?? ui.OPEN_DOCUMENT + ' ' + row.reference }}</a>
            }
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .blockers { list-style: none; margin: 0; padding: 0; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem; padding: 0.6rem 0; border-top: 1px solid var(--p-content-border-color); }
    .service { font-weight: 600; flex: 0 0 6rem; }
    .message { flex: 1 1 14rem; min-width: 0; overflow-wrap: anywhere; }
    .open { color: var(--p-primary-color); }
  `,
})
export class CambioBloqueosComponent {
  private readonly router = inject(Router);
  private readonly resolution = inject(ScanResolutionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly bloqueos = input.required<readonly BloqueoCambio[]>();
  readonly ui = CATALOGO_UI.UNIT_CHANGE;
  readonly opening = signal<number | null>(null);

  readonly rows = computed(() => this.bloqueos().map((blocker, key) => ({
    key,
    service: this.ui.SERVICES[blocker.servicio] ?? blocker.servicio,
    message: blocker.codigo === 'EQUIVALENCIAS_SIN_MIGRAR' && blocker.referencia
      ? this.ui.UNMIGRATED(blocker.referencia) : blocker.mensaje,
    reference: blocker.referencia ?? this.ui.SERVICES[blocker.servicio] ?? '',
    target: blockerTarget(blocker),
  })));

  open(key: number, target: BlockerTarget): void {
    this.opening.set(key);
    this.resolution.resolve(target.lookup!).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(outcome => {
      this.opening.set(null);
      const destination = outcome.status === 'resolved' ? outcome.destination : target;
      void this.router.navigate([...destination.commands], { queryParams: destination.queryParams });
    });
  }
}
