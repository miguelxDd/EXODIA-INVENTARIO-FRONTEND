import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { APP_NAVIGATION_ITEMS, SHELL_UI } from '@core/constants';

@Component({
  selector: 'app-feature-pending',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    <section class="feature-pending" aria-live="polite">
      <i [class]="icon" class="feature-pending-icon" aria-hidden="true"></i>
      <h1>{{ title }}</h1>
      <p>{{ description }}</p>
      <p class="feature-pending-note">{{ ui.PENDING_NOTE }}</p>
      <p-button [label]="ui.PENDING_BACK" icon="pi pi-home" severity="secondary" (onClick)="goHome()" />
    </section>
  `,
  styles: `
    .feature-pending {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 0.5rem;
      padding: 4rem 1rem;
    }
    .feature-pending-icon { font-size: 2.5rem; color: var(--p-primary-color); }
    .feature-pending h1 { margin: 0.5rem 0 0; font-size: 1.5rem; }
    .feature-pending p { margin: 0; max-width: 32rem; color: var(--p-text-muted-color); }
    .feature-pending-note { margin-bottom: 1rem !important; }
  `,
})
export class FeaturePendingComponent {
  private readonly item = APP_NAVIGATION_ITEMS.find(i => i.id === inject(ActivatedRoute).snapshot.data['navId']);
  private readonly router = inject(Router);
  readonly ui = SHELL_UI;
  readonly title = this.item?.label ?? SHELL_UI.PENDING_TITLE;
  readonly description = this.item?.description ?? '';
  readonly icon = this.item?.icon ?? 'pi pi-clock';

  goHome(): void {
    void this.router.navigateByUrl('/inicio');
  }
}
