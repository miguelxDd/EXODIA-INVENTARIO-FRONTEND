import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MessageModule } from 'primeng/message';
import { APP_NAVIGATION_SECTIONS, SHELL_UI } from '@core/constants';
import { SessionService } from '@core/services';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { FirstStepsComponent } from './first-steps.component';
import { PendingAdjustmentsNoticeComponent } from '../operaciones/ajustes/pending-adjustments-notice.component';

@Component({
  selector: 'app-inicio-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MessageModule, RequiereDirective, PendingAdjustmentsNoticeComponent, FirstStepsComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ title() }}</h1>
        <p>{{ subtitle() }}</p>
      </div>
    </div>

    @if (session.deniedNotice()) {
      <div class="home-notice"><p-message severity="warn" [text]="session.deniedNotice()" /></div>
    }

    <app-pending-adjustments-notice *appRequiere="'inventario.ajuste.aprobar'" />
    <app-first-steps *appRequiere="'configuracion.empresa.editar'" />

    @if (sections().length === 0) {
      <p-message severity="warn" [text]="ui.HOME_EMPTY" />
    } @else {
      <section class="home-grid" [attr.aria-label]="ui.HOME_ARIA">
        @for (section of sections(); track section.id) {
          <article class="home-card">
            <header class="home-card-header">
              <span class="home-card-icon"><i [class]="section.icon" aria-hidden="true"></i></span>
              <div>
                <h2>{{ section.label }}</h2>
                <p>{{ section.description }}</p>
              </div>
            </header>
            <ul class="home-card-links">
              @for (item of section.items; track item.id) {
                <li>
                  <a [routerLink]="item.path">
                    <i [class]="item.icon" aria-hidden="true"></i>
                    <span>{{ item.label }}</span>
                  </a>
                </li>
              }
            </ul>
          </article>
        }
      </section>
    }
  `,
  styles: `
    .home-notice { margin-bottom: 1rem; }
    .home-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
      gap: 1rem;
    }
    .home-card {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.25rem;
      border: 1px solid var(--p-content-border-color);
      border-radius: 0.75rem;
      background: var(--p-content-background);
    }
    .home-card-header { display: flex; gap: 0.75rem; align-items: flex-start; }
    .home-card-header h2 { margin: 0; font-size: 1.1rem; }
    .home-card-header p { margin: 0.25rem 0 0; font-size: 0.875rem; color: var(--p-text-muted-color); }
    .home-card-icon {
      display: inline-flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 0.5rem;
      background: var(--brand-primary);
      color: var(--p-primary-contrast-color);
    }
    .home-card-links { display: flex; flex-direction: column; gap: 0.25rem; margin: 0; padding: 0; list-style: none; }
    .home-card-links a {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      padding: 0.5rem 0.625rem;
      border-radius: 0.5rem;
      color: var(--p-text-color);
      text-decoration: none;
    }
    .home-card-links a:hover,
    .home-card-links a:focus-visible { background: var(--p-content-hover-background); }
    .home-card-links a i { color: var(--p-primary-color); }
  `,
})
export class InicioPageComponent {
  readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = SHELL_UI;
  readonly title = computed(() => SHELL_UI.HOME_TITLE(this.session.username()));
  readonly subtitle = computed(() => SHELL_UI.HOME_SUBTITLE(this.session.companyName()));
  constructor() {
    this.destroyRef.onDestroy(() => this.session.deniedNotice.set(''));
  }

  readonly sections = computed(() =>
    APP_NAVIGATION_SECTIONS
      .map(section => ({ ...section, items: section.items.filter(item => this.session.canOpen(item)) }))
      .filter(section => section.items.length > 0),
  );
}
