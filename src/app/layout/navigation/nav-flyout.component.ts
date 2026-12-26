import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { NavSectionView } from './navigation.models';

@Component({
  selector: 'app-nav-flyout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div class="flyout">
      @for (section of sections(); track section.id) {
        <section class="flyout-section" [attr.aria-label]="section.label">
          <h3 class="flyout-title"><i [class]="section.icon" aria-hidden="true"></i>{{ section.label }}</h3>
          @for (item of section.items; track item.path) {
            <a
              class="flyout-link"
              [class.active]="item.active"
              [routerLink]="item.path"
              [attr.aria-current]="item.active ? 'page' : null"
              (click)="navigated.emit()"
            >
              <i [class]="item.icon" aria-hidden="true"></i>
              <span>{{ item.label }}</span>
            </a>
          }
        </section>
      }
    </div>
  `,
  styles: `
    .flyout { display: flex; flex-direction: column; gap: 0.5rem; min-width: 13rem; }
    .flyout-title {
      display: flex; align-items: center; gap: 0.5rem; margin: 0.25rem 0.5rem;
      font-size: 0.72rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
      color: var(--p-text-muted-color);
    }
    .flyout-link {
      display: flex; align-items: center; gap: 0.6rem; padding: 0.5rem 0.65rem;
      border-radius: var(--p-border-radius-md); color: var(--p-text-color); text-decoration: none;
      font-size: 0.875rem;
    }
    .flyout-link:hover { background: var(--p-content-hover-background); }
    .flyout-link:focus-visible { outline: 2px solid var(--p-primary-400); outline-offset: -2px; }
    .flyout-link.active { background: var(--p-highlight-background); color: var(--p-highlight-color); font-weight: 600; }
  `,
})
export class NavFlyoutComponent {
  readonly sections = input.required<readonly NavSectionView[]>();
  readonly navigated = output<void>();
}
