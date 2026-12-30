import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { VENTAS_CORRECCION_UI, VENTAS_INVALIDACION_UI, VENTAS_UI } from '@core/constants';
import { PersonaAnulacion, Venta } from '@core/models';
import { VentaService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { UiError, serverDetail } from './venta-utils';

const persona = (): PersonaAnulacion => ({ nombre: '', tipoDocumento: '13', numDocumento: '' });

/** Deja sin efecto ante Hacienda el documento de una venta entregada. */
@Component({
  selector: 'app-venta-invalidacion-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, DialogModule, InputTextModule, MessageModule, SelectModule, TextareaModule, FormsModule],
  template: `
    <p-dialog [header]="ui.TITLE(sale().numero)" [(visible)]="visible" [modal]="true" styleClass="dialog-md">
      <div class="stack">
        <p-message severity="warn" [text]="ui.WARNING" />
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        <div class="field">
          <label for="in-motivo">{{ ui.REASON }}</label>
          <textarea pTextarea id="in-motivo" rows="2" maxlength="250" [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
        </div>
        @for (who of people; track who.id) {
          <fieldset class="person">
            <legend>{{ who.title }}</legend>
            <div class="field">
              <label [for]="who.id + '-nombre'">{{ fields.NAME }}</label>
              <input pInputText [id]="who.id + '-nombre'" maxlength="200" [ngModel]="who.value().nombre"
                (ngModelChange)="person(who.value, 'nombre', $event)" />
            </div>
            <div class="field">
              <label [for]="who.id + '-tipo'">{{ fields.ID_TYPE }}</label>
              <p-select [inputId]="who.id + '-tipo'" [options]="idTypes" optionLabel="label" optionValue="value"
                [ngModel]="who.value().tipoDocumento" (ngModelChange)="person(who.value, 'tipoDocumento', $event)" appendTo="body" />
            </div>
            <div class="field">
              <label [for]="who.id + '-numero'">{{ fields.ID_NUMBER }}</label>
              <input pInputText [id]="who.id + '-numero'" maxlength="25" [ngModel]="who.value().numDocumento"
                (ngModelChange)="person(who.value, 'numDocumento', $event)" />
            </div>
          </fieldset>
        }
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.SUBMIT" icon="pi pi-ban" severity="danger" [loading]="sending()" [disabled]="!ready()"
          (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
    .person { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; border: 1px solid var(--p-content-border-color); }
  `,
})
export class VentaInvalidacionDialogComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);

  readonly sale = input.required<Venta>();
  readonly visible = model(false);
  readonly done = output<Venta>();
  /** El servidor pudo cambiar aunque la invalidación fallara. */
  readonly stale = output<void>();

  readonly ui = VENTAS_INVALIDACION_UI;
  readonly fields = VENTAS_CORRECCION_UI;
  readonly common = VENTAS_UI.COMMON;
  readonly idTypes = [...VENTAS_CORRECCION_UI.ID_TYPES];
  readonly reason = signal('');
  readonly authorizer = signal(persona());
  readonly requester = signal(persona());
  readonly sending = signal(false);
  readonly error = signal<string | null>(null);
  readonly people = [
    { id: 'in-autoriza', title: VENTAS_INVALIDACION_UI.AUTHORIZER, value: this.authorizer },
    { id: 'in-solicita', title: VENTAS_INVALIDACION_UI.REQUESTER, value: this.requester },
  ];
  readonly ready = computed(() => {
    const complete = (p: PersonaAnulacion) => !!p.nombre.trim() && !!p.numDocumento.trim();
    return !this.sending() && !!this.reason().trim() && complete(this.authorizer()) && complete(this.requester());
  });

  constructor() {
    effect(() => {
      if (this.visible()) untracked(() => {
        this.reason.set('');
        this.authorizer.set(persona());
        this.requester.set(persona());
        this.error.set(null);
      });
    });
  }

  person(target: WritableSignal<PersonaAnulacion>, field: keyof PersonaAnulacion, value: string): void {
    target.update(current => ({ ...current, [field]: value }));
  }

  submit(): void {
    if (!this.ready()) return;
    this.sending.set(true);
    this.error.set(null);
    this.ventas.invalidarDocumento(this.sale().id, {
      version: this.sale().version, motivo: this.reason().trim(), responsable: this.authorizer(), solicitante: this.requester(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => {
        this.sending.set(false);
        this.visible.set(false);
        this.done.emit(sale);
      },
      error: (err: UiError) => {
        this.sending.set(false);
        const detail = serverDetail(err);
        this.error.set(err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT)
          : detail ? `${this.ui.FAILED} (${detail})` : this.ui.FAILED);
        this.stale.emit();
      },
    });
  }
}
