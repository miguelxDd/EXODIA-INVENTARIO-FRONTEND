import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ESTRUCTURA_UI, SYMBOLOGY_OPTIONS } from '@core/constants';
import { LabelSymbology, NodoResponse } from '@core/models';
import { EtiquetaService } from '@core/services';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { downloadBlob } from '@shared/utils/download-blob';

const UI = ESTRUCTURA_UI.LABELS;

@Component({
  selector: 'app-structure-batch-labels-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormsModule, DialogModule, ButtonModule, CheckboxModule, MessageModule, SelectButtonModule],
  template: `
    <p-dialog [header]="ui.BATCH_TITLE" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [draggable]="false"
      [style]="{ width: 'min(32rem, 96vw)' }">
      <div class="body">
        <p class="hint">{{ intro() }}</p>
        <p-selectbutton [options]="symbologyOptions" optionLabel="label" optionValue="value" [ngModel]="symbology()"
          (ngModelChange)="symbology.set($event)" [allowEmpty]="false" [ariaLabel]="ui.SYMBOLOGY" />
        <form class="checks" [formGroup]="form">
          <div class="check"><p-checkbox inputId="batch-nodes" formControlName="nodes" [binary]="true" /><label for="batch-nodes">{{ ui.INCLUDE_NODES }}</label></div>
          <div class="check"><p-checkbox inputId="batch-locations" formControlName="locations" [binary]="true" /><label for="batch-locations">{{ ui.INCLUDE_LOCATIONS }}</label></div>
        </form>
        @if (nothingSelected()) { <small class="field-error" role="alert">{{ ui.NEED_ONE }}</small> }
        @if (error()) { <p-message severity="error" [text]="error()!" /> }
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="closeLabel" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.DOWNLOAD" icon="pi pi-download" [disabled]="nothingSelected()" [loading]="busy()" (onClick)="download()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .body { display: grid; gap: 1rem; }
    .hint { margin: 0; color: var(--p-text-muted-color); }
    .checks { display: grid; gap: 0.5rem; }
    .check { display: flex; align-items: center; gap: 0.5rem; }
  `,
})
export class StructureBatchLabelsDialogComponent {
  private readonly labels = inject(EtiquetaService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model(false);
  readonly root = input.required<NodoResponse | null>();

  readonly ui = UI;
  readonly closeLabel = ESTRUCTURA_UI.LABELS_BATCH_CLOSE;
  readonly symbologyOptions = SYMBOLOGY_OPTIONS;
  readonly symbology = signal<LabelSymbology>('CODE_128');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({
    nodes: new FormControl(true, { nonNullable: true }),
    locations: new FormControl(true, { nonNullable: true }),
  });
  private readonly selection = signal(this.form.getRawValue());
  readonly nothingSelected = computed(() => !this.selection().nodes && !this.selection().locations);
  readonly intro = computed(() => UI.BATCH_INTRO(this.root()?.codigo ?? ''));

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.selection.set(this.form.getRawValue()));
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.error.set(null);
        this.form.reset({ nodes: true, locations: true });
      });
    });
  }

  download(): void {
    const root = this.root();
    if (!root || this.nothingSelected()) return;
    this.busy.set(true);
    this.error.set(null);
    this.labels.batchZpl({
      raizNodoId: root.id,
      incluirNodos: this.selection().nodes,
      incluirUbicaciones: this.selection().locations,
      simbologia: this.symbology(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(false);
        downloadBlob(blob, `etiquetas-${root.codigo}.zpl`);
        this.messages.add({ severity: 'success', summary: UI.BATCH_TITLE, detail: UI.DONE });
        this.visible.set(false);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(codedErrorMessage(err, UI.ERROR));
      },
    });
  }
}
