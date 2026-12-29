import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { CREDENTIALS_MISSING_CODE, FACTURACION_UI } from '@core/constants';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

export function isCredentialsMissing(err: { codigoError?: string | null } | null | undefined): boolean {
  return err?.codigoError === CREDENTIALS_MISSING_CODE;
}

@Component({
  selector: 'app-credentials-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule, MessageModule, RequiereDeshabilitarDirective],
  template: `
    <p-message severity="warn" role="alert">
      <div class="notice">
        <strong>{{ ui.TITLE }}</strong>
        <span>{{ ui.MESSAGE }}</span>
        @if (inPage()) {
          <p-button [label]="ui.ACTION" icon="pi pi-key" size="small" (onClick)="configure.emit()"
            appRequiereDeshabilitar="facturacion.emisor.credenciales" />
        } @else {
          <p-button [label]="ui.ACTION" icon="pi pi-key" size="small" routerLink="/facturacion/emisor" [queryParams]="{ credenciales: 1 }"
            appRequiereDeshabilitar="facturacion.emisor.credenciales" />
        }
      </div>
    </p-message>
  `,
  styles: `.notice { display: flex; flex-direction: column; align-items: flex-start; gap: 0.5rem; }`,
})
export class CredentialsNoticeComponent {
  readonly inPage = input(false);
  readonly configure = output<void>();
  protected readonly ui = FACTURACION_UI.CREDENTIALS_MISSING;
}
