import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MFA_UI } from '@core/constants/cuentas.constants';
import { SessionService } from '@core/services/session.service';
import { downloadBlob } from '@shared/utils/download-blob';

/** Shows the codes once; they live only in the parent's memory until the person confirms. */
@Component({
  selector: 'app-recovery-codes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule],
  template: `
    <h3>{{ ui.CODES_TITLE }}</h3>
    <p class="field-hint">{{ ui.CODES_HELP }}</p>
    <ul class="codes" [attr.aria-label]="ui.CODES_LIST">
      @for (code of codes(); track code) { <li><code>{{ code }}</code></li> }
    </ul>
    <div class="account-actions">
      <p-button type="button" [label]="ui.COPY" icon="pi pi-copy" severity="secondary" [outlined]="true" (onClick)="copy()" />
      <p-button type="button" [label]="ui.DOWNLOAD" icon="pi pi-download" severity="secondary" [outlined]="true" (onClick)="download()" />
    </div>
    <p class="field-hint" role="status">{{ feedback() }}</p>
    <div class="form-check">
      <p-checkbox inputId="codes-saved" [formControl]="saved" [binary]="true" />
      <label for="codes-saved">{{ ui.SAVED }}</label>
    </div>
    <p-button type="button" [label]="ui.DONE" icon="pi pi-check" [disabled]="!confirmed()" (onClick)="done.emit()" />
  `,
  styles: [`
    h3 { margin: 0 0 .4rem; font-size: 1rem; }
    .codes { display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: .4rem; padding: 0; list-style: none; }
    .codes li { padding: .45rem .6rem; border: 1px dashed var(--panel-border); border-radius: var(--radius-sm); text-align: center; }
    .codes code { user-select: all; font-size: .95rem; }
    .form-check { margin: .5rem 0 1rem; }
  `],
})
export class RecoveryCodesComponent {
  private readonly session = inject(SessionService);
  readonly ui = MFA_UI;
  readonly codes = input.required<readonly string[]>();
  readonly done = output<void>();
  readonly feedback = signal('');
  readonly saved = new FormControl(false, { nonNullable: true });
  readonly confirmed = toSignal(this.saved.valueChanges, { initialValue: false });

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.codes().join('\n'));
      this.feedback.set(this.ui.COPIED);
    } catch {
      this.feedback.set(this.ui.COPY_FAILED);
    }
  }

  download(): void {
    const text = [this.ui.FILE_HEADER(this.session.username()), '', ...this.codes(), ''].join('\r\n');
    downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), this.ui.FILE_NAME);
  }
}
