import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppearanceService } from '@core/services/appearance.service';
import { BrowserIdentityService } from '@core/services/browser-identity.service';
import { SupportNoticeComponent } from '@shared/components/support-notice/support-notice.component';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, SupportNoticeComponent],
  template: '<router-outlet /><app-support-notice />',
  styles: [':host { display: block; }']
})
export class AppComponent {
  // Instantiated here so the company appearance follows the session from the first render.
  private readonly appearance = inject(AppearanceService);
  private readonly identity = inject(BrowserIdentityService);
}
