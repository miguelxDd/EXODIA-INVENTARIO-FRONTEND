import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ACCOUNT_UI } from '@core/constants/cuentas.constants';

@Component({
  selector: 'app-account-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="account-nav" [attr.aria-label]="ui.NAV_ARIA">
      <a routerLink="/cuenta" routerLinkActive="active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: true }">{{ ui.TAB_PROFILE }}</a>
      <a routerLink="/cuenta/seguridad" routerLinkActive="active" ariaCurrentWhenActive="page">{{ ui.TAB_SECURITY }}</a>
      <a routerLink="/cuenta/sesiones" routerLinkActive="active" ariaCurrentWhenActive="page">{{ ui.TAB_SESSIONS }}</a>
    </nav>
  `,
})
export class AccountNavComponent {
  readonly ui = ACCOUNT_UI;
}
