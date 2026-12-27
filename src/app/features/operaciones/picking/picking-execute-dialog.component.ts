import { ChangeDetectionStrategy, Component, Injector, computed, effect, inject, input, model, output, untracked } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { INVENTARIO_UI, RESPALDO_UI } from '@core/constants';
import { OrdenPickingResponse, RespaldoRequest } from '@core/models';
import { DocumentoRespaldoComponent } from '@shared/components/documento-respaldo/documento-respaldo.component';
import { respaldoForm, respaldoRequest } from '@shared/components/documento-respaldo/respaldo-form';
import { focusFirstError } from '@shared/forms/focus-first-error';

const UI = INVENTARIO_UI.PICKING;

@Component({
  selector: 'app-picking-execute-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, DialogModule, MessageModule, DocumentoRespaldoComponent],
  template: `
    <p-dialog [header]="title()" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <div class="form">
        <p-message severity="warn" [text]="ui.EXECUTE_CONFIRM" />
        <h3 class="section-title">{{ respaldoUi.HEADING }}</h3>
        <app-documento-respaldo [form]="respaldo" idPrefix="pe" [withParty]="true" />
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.EXECUTE" icon="pi pi-play" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.section-title { margin: 0; font-size: 1rem; }`,
})
export class PickingExecuteDialogComponent {
  private readonly injector = inject(Injector);

  readonly visible = model(false);
  readonly orden = input<OrdenPickingResponse | null>(null);
  readonly confirmed = output<RespaldoRequest>();

  readonly ui = UI;
  readonly respaldoUi = RESPALDO_UI;
  readonly common = INVENTARIO_UI.COMMON;
  readonly respaldo = respaldoForm();
  readonly title = computed(() => `${UI.EXECUTE_CONFIRM_HEADER} ${this.orden()?.numeroOrden ?? ''}`.trim());

  constructor() {
    effect(() => {
      if (this.visible()) untracked(() => this.respaldo.reset());
    });
  }

  submit(): void {
    this.respaldo.markAllAsTouched();
    if (this.respaldo.invalid) {
      focusFirstError(this.injector);
      return;
    }
    this.visible.set(false);
    this.confirmed.emit(respaldoRequest(this.respaldo));
  }
}
