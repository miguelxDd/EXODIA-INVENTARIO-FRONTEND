import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { DISPUTA_UI } from '@core/constants';
import { Disputa, SujetoDisputa } from '@core/models';
import { DisputaService, SessionService } from '@core/services';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { DisputaAbrirDialogComponent } from './disputa-abrir-dialog.component';

/** The disputes that touch one invoice or inspection, and the way to open another. */
@Component({
  selector: 'app-disputas-documento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, RouterLink, ButtonModule, MessageModule, TagModule, DisputaAbrirDialogComponent],
  template: `
    @if (canRead) {
      <section aria-labelledby="dd-title">
        <h2 id="dd-title">{{ ui.SECTION }}</h2>
        @if (error()) { <p-message severity="warn" [text]="error()!" role="alert" /> }
        <ul>
          @for (d of mine(); track d.id) {
            <li>
              <a [routerLink]="['/compras/disputas', d.id]">{{ d.numero }}</a>
              <p-tag [value]="ui.STATES[d.estado]" [severity]="ui.SEVERITY[d.estado]" />
              <span>{{ ui.CATEGORIES[d.categoria] }} · {{ d.monto | currency: 'USD' : 'symbol' : '1.2-2' }}</span>
              <small class="muted">{{ d.retienePago ? ui.HOLDS : ui.NO_HOLD }}</small>
            </li>
          } @empty {
            @if (!error()) { <li class="muted">{{ ui.EMPTY }}</li> }
          }
        </ul>
        @if (canOpen() && mayOpen) {
          <p-button [label]="ui.NEW" icon="pi pi-comments" severity="secondary" [outlined]="true" (onClick)="opening.set(true)" />
        }
      </section>
      @if (opening()) {
        <app-disputa-abrir-dialog [visible]="true" (visibleChange)="opening.set($event)" [subject]="subject()" [subjectId]="subjectId()"
          [subjectName]="subjectName()" [orderId]="orderId()" (opened)="onOpened($event)" />
      }
    }
  `,
  styles: `
    h2 { margin: 0 0 0.35rem; font-size: 1.15rem; }
    ul { list-style: none; margin: 0 0 0.5rem; padding: 0; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class DisputasDocumentoComponent {
  private readonly api = inject(DisputaService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);

  readonly ui = DISPUTA_UI;
  readonly subject = input.required<SujetoDisputa>();
  readonly subjectId = input.required<number>();
  readonly subjectName = input.required<string>();
  readonly orderId = input.required<number>();
  readonly canOpen = input(true);
  readonly changed = output<void>();

  readonly canRead = this.session.can('compras.disputa.consultar');
  readonly mayOpen = this.session.can('compras.disputa.gestionar');
  private readonly all = signal<Disputa[]>([]);
  readonly mine = computed(() => this.all().filter(d => this.subject() === 'FACTURA'
    ? d.facturaId === this.subjectId()
    : d.sujeto === this.subject() && d.sujetoId === this.subjectId()));
  readonly error = signal<string | null>(null);
  readonly opening = signal(false);

  constructor() {
    effect(() => {
      const order = this.orderId();
      if (this.canRead) untracked(() => this.load(order));
    });
  }

  onOpened(dispute: Disputa): void {
    this.changed.emit();
    void this.router.navigate(['/compras/disputas', dispute.id]);
  }

  private load(order: number): void {
    this.api.listar({ ordenId: order }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.all.set(list),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
  }
}
