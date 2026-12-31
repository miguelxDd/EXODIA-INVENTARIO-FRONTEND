import { ChangeDetectionStrategy, Component, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { FORM_UI, VENTAS_INVALIDACION_UI, VENTAS_UI } from '@core/constants';
import { PersonaAnulacion, Venta } from '@core/models';
import { VentaService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { command } from '@shared/utils/resource';
import { PERSON_FIELDS, PersonaAnulacionFieldsComponent, completePerson, emptyPerson } from './persona-anulacion-fields.component';

/** Deja sin efecto ante Hacienda el documento de una venta entregada. */
@Component({
  selector: 'app-venta-invalidacion-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, DialogModule, MessageModule, TextareaModule, FormsModule, FormFieldComponent, PersonaAnulacionFieldsComponent],
  template: `
    <p-dialog [header]="ui.TITLE(sale().numero)" [(visible)]="visible" [modal]="true" styleClass="dialog-md">
      <div class="stack">
        <p-message severity="warn" [text]="ui.WARNING" />
        @if (saving.error()) { <p-message severity="error" [text]="saving.error()!" role="alert" /> }
        <app-form-field [label]="ui.REASON" for="in-motivo" [required]="true" [error]="reasonError()">
          <textarea pTextarea id="in-motivo" rows="2" maxlength="250" [ngModel]="reason()" (ngModelChange)="editReason($event)"></textarea>
        </app-form-field>
        <app-persona-anulacion-fields prefix="in-autoriza" path="responsable" [heading]="ui.AUTHORIZER" [person]="authorizer()"
          (personChange)="edit(authorizer, $event)" [tried]="tried()" [serverError]="saving.of" />
        <app-persona-anulacion-fields prefix="in-solicita" path="solicitante" [heading]="ui.REQUESTER" [person]="requester()"
          (personChange)="edit(requester, $event)" [tried]="tried()" [serverError]="saving.of" />
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.SUBMIT" icon="pi pi-ban" severity="danger" [loading]="saving.busy()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
  `,
})
export class VentaInvalidacionDialogComponent {
  private readonly injector = inject(Injector);
  private readonly ventas = inject(VentaService);

  readonly sale = input.required<Venta>();
  readonly visible = model(false);
  readonly done = output<Venta>();
  /** El servidor pudo cambiar aunque la invalidación fallara. */
  readonly stale = output<void>();

  readonly ui = VENTAS_INVALIDACION_UI;
  readonly common = VENTAS_UI.COMMON;
  readonly reason = signal('');
  readonly authorizer = signal(emptyPerson());
  readonly requester = signal(emptyPerson());
  readonly tried = signal(false);
  readonly saving = command(['motivo', ...PERSON_FIELDS]);
  readonly ready = computed(() =>
    !!this.reason().trim() && completePerson(this.authorizer()) && completePerson(this.requester()));

  constructor() {
    effect(() => {
      if (this.visible()) untracked(() => {
        this.reason.set('');
        this.authorizer.set(emptyPerson());
        this.requester.set(emptyPerson());
        this.tried.set(false);
        this.saving.reset();
      });
    });
  }

  reasonError(): string | null {
    return this.saving.of('motivo') ?? (this.tried() && !this.reason().trim() ? FORM_UI.ERRORS.REQUIRED : null);
  }

  editReason(value: string): void {
    this.reason.set(value);
    this.saving.reset();
  }

  edit(target: typeof this.authorizer, value: PersonaAnulacion): void {
    target.set(value);
    this.saving.reset();
  }

  submit(): void {
    if (!this.ready()) {
      this.tried.set(true);
      focusFirstError(this.injector);
      return;
    }
    this.saving.run(this.ventas.invalidarDocumento(this.sale().id, {
      version: this.sale().version, motivo: this.reason().trim(), responsable: this.authorizer(), solicitante: this.requester(),
    }), sale => {
      this.visible.set(false);
      this.done.emit(sale);
    }, () => this.stale.emit());
  }
}
