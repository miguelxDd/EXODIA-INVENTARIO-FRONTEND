import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { CREDITO_UI } from '@core/constants';
import { PoliticaCredito } from '@core/models';
import { CuentaPorCobrarService } from '@core/services';
import { injectCommand } from '@core/utils/command';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

@Component({
  selector: 'app-credito-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ReactiveFormsModule, ButtonModule, ToastModule, DataDialogComponent, LoadErrorComponent, TerceroPickerComponent,
    RequiereDeshabilitarDirective],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button appRequiereDeshabilitar="finanzas.credito.gestionar" [label]="ui.POLICY" icon="pi pi-sliders-h" severity="secondary"
        [outlined]="true" [disabled]="!policy()" (onClick)="open()" />
    </div>
    @if (error()) { <app-load-error [message]="error()" (retry)="resource.reload()" /> }
    <div class="surface-panel">
      <p>{{ ui.PICK_HELP }}</p>
      <app-tercero-picker [formControl]="client" partyRole="CLIENTE" [placeholder]="ui.PICK" />

    </div>
    <app-data-dialog [(visible)]="visible" [heading]="ui.POLICY_TITLE" [confirmLabel]="ui.SAVE" [fields]="fields()"
      [busy]="command.busy()" [error]="command.error()" [fieldErrors]="command.fieldErrors()" (confirmed)="save($event)" />
  `,
})
export class CreditoPageComponent {
  private readonly api = inject(CuentaPorCobrarService);
  private readonly router = inject(Router);

  readonly ui = CREDITO_UI;
  readonly command = injectCommand();
  readonly client = new FormControl<number | null>(null);
  readonly visible = signal(false);
  readonly resource = rxResource({ stream: () => this.api.politica() });
  readonly policy = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  readonly error = computed(() => resourceError(this.resource, this.ui.POLICY));
  readonly fields = computed<DataField[]>(() => {
    const p = this.policy();
    return [
      { key: 'diasGraciaMora', label: this.ui.GRACE, type: 'integer', required: true, min: 0, max: 90, value: p?.diasGraciaMora },
      { key: 'bloquearPorMora', label: this.ui.BLOCK_LATE, type: 'checkbox', value: p?.bloquearPorMora },
      { key: 'permitirAutorizar', label: this.ui.ALLOW_AUTH, type: 'checkbox', value: p?.permitirAutorizar },
      { key: 'separarFacturaYCobro', label: this.ui.SEPARATE, type: 'checkbox', value: p?.separarFacturaYCobro },
    ];
  });

  constructor() {
    this.client.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => {
      if (id) void this.router.navigate(['/finanzas/clientes', id]);
    });
  }

  open(): void {
    this.command.clear();
    this.visible.set(true);
  }

  save(values: DataValues): void {
    this.command.run(this.api.guardarPolitica(values as unknown as PoliticaCredito), this.ui.SAVED, () => {
      this.visible.set(false);
      this.resource.reload();
    });
  }
}
