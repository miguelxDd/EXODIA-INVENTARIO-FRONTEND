import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { FIRST_STEPS_UI } from '@core/constants/tenant.constants';
import type { EstadoComprobacion, PuestaEnMarcha } from '@core/models/tenant.model';
import { EmpresaService } from '@core/services/empresa.service';

const ICONS: Record<EstadoComprobacion, string> = {
  COMPLETO: 'pi pi-check-circle', PENDIENTE: 'pi pi-circle', DESCONOCIDO: 'pi pi-question-circle',
};

/** What the company still needs to operate; folded once everything is done. */
@Component({
  selector: 'app-first-steps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule, MessageModule, ProgressBarModule, SkeletonModule],
  template: `
    <section class="surface-panel box" aria-labelledby="first-steps-title">
      <header>
        <div>
          <h2 id="first-steps-title">{{ ui.TITLE }}</h2>
          <p>{{ complete() ? ui.DONE : ui.SUBTITLE }}</p>
        </div>
        @if (data()) {
          <p-button [autofocus]="false" [label]="open() ? ui.HIDE : ui.SHOW" severity="secondary" [text]="true" size="small"
            [pt]="{ root: { 'aria-expanded': open(), 'aria-controls': 'first-steps-list' } }" (onClick)="toggle()" />
        }
      </header>

      @if (data(); as steps) {
        <p class="count">{{ ui.PROGRESS(steps.completos, steps.total) }}</p>
        <p-progressbar [value]="percent()" [showValue]="false" [attr.aria-label]="ui.PROGRESS(steps.completos, steps.total)" />
        <ul id="first-steps-list" [hidden]="!open()">
          @for (item of items(); track item.codigo) {
            <li [class.done]="item.estado === 'COMPLETO'">
              <i [class]="item.icon" aria-hidden="true"></i>
              <span class="text">
                <strong>{{ item.titulo }}</strong>
                <small>{{ item.stateName }}@if (item.detalle) { · {{ item.detalle }} }</small>
              </span>
              @if (item.estado !== 'COMPLETO') {
                <a pButton severity="secondary" [outlined]="true" size="small" [routerLink]="item.ruta"
                  [attr.aria-label]="ui.OPEN_NAMED(item.titulo)">{{ ui.OPEN }}</a>
              }
            </li>
          }
        </ul>
      } @else if (failed()) {
        <div role="alert">
          <p-message severity="warn" [text]="ui.LOAD_ERROR" />
          <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      } @else {
        <div role="status" [attr.aria-label]="ui.LOADING"><p-skeleton height="6rem" /></div>
      }
    </section>
  `,
  styles: `
    .box { margin-bottom: 1rem; padding: 1rem 1.25rem; }
    header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: .5rem; }
    h2 { margin: 0; font-size: 1.1rem; }
    p { margin: .25rem 0 0; color: var(--p-text-muted-color); }
    .count { margin: .75rem 0 .35rem; font-size: .85rem; }
    ul { display: grid; gap: .35rem; margin: .75rem 0 0; padding: 0; list-style: none; }
    ul[hidden] { display: none; }
    li { display: flex; align-items: center; gap: .75rem; padding: .4rem 0; border-top: 1px solid var(--panel-border); }
    li > i { color: var(--p-text-muted-color); }
    li.done > i { color: var(--p-primary-color); }
    .text { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere; }
    small { color: var(--p-text-muted-color); }
  `,
})
export class FirstStepsComponent {
  private readonly service = inject(EmpresaService);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = FIRST_STEPS_UI;
  readonly data = signal<PuestaEnMarcha | null>(null);
  readonly failed = signal(false);
  private readonly choice = signal<boolean | null>(null);

  readonly complete = computed(() => {
    const data = this.data();
    return !!data && data.completos >= data.total;
  });
  readonly open = computed(() => this.choice() ?? !this.complete());
  readonly percent = computed(() => {
    const data = this.data();
    return data?.total ? Math.round(data.completos * 100 / data.total) : 0;
  });
  readonly items = computed(() => (this.data()?.comprobaciones ?? []).map(item => ({
    ...item, icon: ICONS[item.estado], stateName: FIRST_STEPS_UI.STATES[item.estado],
  })));

  constructor() {
    this.load();
  }

  load(): void {
    this.failed.set(false);
    this.service.setupChecklist().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => this.data.set(data),
      error: () => this.failed.set(true),
    });
  }

  toggle(): void {
    this.choice.set(!this.open());
  }
}
