import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppearanceService } from '@core/services';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet],
  template: '<router-outlet />',
  styles: [':host { display: block; }']
})
export class AppComponent {
  // Instantiated here so the company appearance follows the session from the first render.
  private readonly appearance = inject(AppearanceService);
}
