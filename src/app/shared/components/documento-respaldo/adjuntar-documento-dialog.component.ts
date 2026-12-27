import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { RESPALDO_UI } from '@core/constants';
import { ReferenciaRespaldo } from '@core/models';
import { RespaldoService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { focusFirstError } from '../../forms/focus-first-error';
import { DocumentoRespaldoComponent } from './documento-respaldo.component';
import { respaldoForm, respaldoRequest } from './respaldo-form';

export interface MovimientoSinDocumento {
  readonly tipo: ReferenciaRespaldo;
  readonly id: number;
  readonly numero: string;
}

@Component({
  selector: 'app-adjuntar-documento-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, DialogModule, MessageModule, DocumentoRespaldoComponent],
  template: `
    <p-dialog [header]="title()" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false" styleClass="dialog-md">
      <div class="form">
        <p-message severity="info" [text]="ui.ATTACH_HELP" />
        @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
        <app-documento-respaldo [form]="form" idPrefix="adj" [withParty]="true" />
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.ATTACH" icon="pi pi-paperclip" [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class AdjuntarDocumentoDialogComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly respaldos = inject(RespaldoService);

  readonly visible = model(false);
  readonly movement = input<MovimientoSinDocumento | null>(null);
  readonly attached = output<MovimientoSinDocumento>();

  readonly ui = RESPALDO_UI;
  readonly form = respaldoForm(true);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly title = computed(() => RESPALDO_UI.ATTACH_TITLE(this.movement()?.numero ?? ''));

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.form.reset();
        this.submitError.set(null);
      });
    });
  }

  submit(): void {
    const movement = this.movement();
    if (!movement || this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const { documento, terceroId } = respaldoRequest(this.form);
    this.saving.set(true);
    this.submitError.set(null);
    this.respaldos.adjuntar({ tipoReferencia: movement.tipo, referenciaId: movement.id, documento: documento!, terceroId })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.saving.set(false);
          this.visible.set(false);
          this.attached.emit(movement);
        },
        error: err => {
          this.saving.set(false);
          this.submitError.set(inventarioErrorMessage(err, RESPALDO_UI.ATTACH_ERROR));
        },
      });
  }
}
