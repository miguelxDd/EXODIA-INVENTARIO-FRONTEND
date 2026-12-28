import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { INVENTARIO_UI } from '@core/constants';
import { TransferenciaResponse } from '@core/models';
import { InventorySettingsService } from '@core/services/inventory-settings.service';

/** Without a choice (`reserve` undefined) the server applies the company setting. */
export interface TransferConfirmation {
  id: number;
  reserve?: boolean;
}

@Component({
  selector: 'app-transferencia-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule],
  template: `
    <p-dialog [header]="ui.CONFIRM_HEADER(transferencia()?.numeroTransferencia ?? '')" [(visible)]="visible" [modal]="true"
      [draggable]="false" styleClass="dialog-sm">
      <p>{{ ui.CONFIRM_HELP }}</p>
      <div class="form-check">
        <p-checkbox inputId="transfer-reserve" [binary]="true" [ngModel]="reserve()" (ngModelChange)="choose($event)" />
        <label for="transfer-reserve">{{ ui.RESERVE }}</label>
      </div>
      @if (companyDefault() !== null) { <small class="field-hint">{{ ui.RESERVE_DEFAULT(companyDefault()!) }}</small> }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.CONFIRM" icon="pi pi-check" (onClick)="accept()" />
      </ng-template>
    </p-dialog>
  `,
})
export class TransferenciaConfirmDialogComponent {
  private readonly settings = inject(InventorySettingsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model(false);
  readonly transferencia = input<TransferenciaResponse | null>(null);
  readonly confirmed = output<TransferConfirmation>();

  readonly ui = INVENTARIO_UI.TRANSFERENCIAS;
  readonly common = INVENTARIO_UI.COMMON;
  readonly companyDefault = signal<boolean | null>(null);
  readonly reserve = signal(false);
  private chosen = false;

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => this.open());
    });
  }

  choose(value: boolean): void {
    this.chosen = true;
    this.reserve.set(value);
  }

  accept(): void {
    const transfer = this.transferencia();
    if (!transfer) return;
    this.visible.set(false);
    this.confirmed.emit({ id: transfer.id, reserve: this.chosen ? this.reserve() : undefined });
  }

  private open(): void {
    this.chosen = false;
    this.reserve.set(false);
    this.companyDefault.set(null);
    this.settings.settings().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => {
        this.companyDefault.set(settings.reservarTraslados);
        if (!this.chosen) this.reserve.set(settings.reservarTraslados);
      },
      error: () => undefined,
    });
  }
}
