import { ChangeDetectionStrategy, Component, effect, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { DEVOLUCION_UI } from '@core/constants';
import { NotaCreditoRequest } from '@core/models';

@Component({
  selector: 'app-nota-credito-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule],
  template: `
    <p-dialog [header]="ui.REGISTER" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-sm">
      <form class="form" (ngSubmit)="submit()">
        @if (error()) { <p-message severity="error" role="alert" [text]="error()" /> }
        <label class="field" for="nc-archivo">{{ ui.FILE }}
          <input id="nc-archivo" type="file" accept=".json,application/json" (change)="read($event)" />
          <small>{{ ui.FILE_HINT }}</small>
        </label>
        @if (!dte()) {
          <label class="field" for="nc-numero">{{ ui.DOCUMENT }}
            <input pInputText id="nc-numero" name="numero" maxlength="60" [ngModel]="number()" (ngModelChange)="number.set($event)" />
          </label>
          <label class="field" for="nc-fecha">{{ ui.DATE }}
            <input pInputText id="nc-fecha" name="fecha" type="date" [ngModel]="date()" (ngModelChange)="date.set($event)" />
          </label>
          <label class="field" for="nc-total">{{ ui.TOTAL }}
            <p-inputNumber inputId="nc-total" name="total" mode="currency" currency="USD" [min]="0" [ngModel]="total()"
              (onInput)="total.set(asNumber($event.value))" />
          </label>
          <label class="field" for="nc-iva">{{ ui.VAT }}
            <p-inputNumber inputId="nc-iva" name="iva" mode="currency" currency="USD" [min]="0" [ngModel]="vat()"
              (onInput)="vat.set(asNumber($event.value))" />
          </label>
        }
        @if (missing()) { <p-message severity="error" role="alert" [text]="ui.REQUIRED" /> }
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.SAVE" [loading]="busy()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.field { display: flex; flex-direction: column; gap: 0.35rem; }`,
})
export class NotaCreditoDialogComponent {
  readonly visible = model(false);
  readonly busy = input(false);
  readonly error = input('');
  readonly save = output<NotaCreditoRequest>();

  readonly ui = DEVOLUCION_UI.NOTE;
  readonly dte = signal<string | null>(null);
  readonly number = signal('');
  readonly date = signal('');
  readonly total = signal<number | null>(null);
  readonly vat = signal<number | null>(null);
  readonly missing = signal(false);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      this.dte.set(null);
      this.number.set('');
      this.date.set('');
      this.total.set(null);
      this.vat.set(null);
      this.missing.set(false);
    });
  }

  asNumber(value: number | string | null | undefined): number | null {
    return value === null || value === undefined || value === '' ? null : Number(value);
  }

  read(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      this.dte.set(null);
      return;
    }
    void file.text().then(text => this.dte.set(text));
  }

  submit(): void {
    if (this.busy()) return;
    const dte = this.dte();
    if (dte) {
      this.save.emit({ dte });
      return;
    }
    const missing = !this.number().trim() || !this.date() || !this.total();
    this.missing.set(missing);
    if (missing) return;
    this.save.emit({
      numeroDocumento: this.number().trim(), fechaEmision: this.date(), total: this.total()!, iva: this.vat() ?? 0,
    });
  }
}
