import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MessageModule } from 'primeng/message';
import { HallazgoPolitica } from '@core/models';

@Component({
  selector: 'app-orden-evaluacion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MessageModule],
  template: `
    @for (finding of findings(); track $index) {
      <p-message [severity]="finding.severidad === 'BLOQUEO' ? 'error' : 'warn'" [text]="finding.mensaje"
        [attr.role]="finding.severidad === 'BLOQUEO' ? 'alert' : 'status'" />
    }
  `,
  styles: `:host { display: flex; flex-direction: column; gap: 0.4rem; margin: 0.4rem 0; }`,
})
export class OrdenEvaluacionComponent {
  readonly findings = input.required<readonly HallazgoPolitica[]>();
}
