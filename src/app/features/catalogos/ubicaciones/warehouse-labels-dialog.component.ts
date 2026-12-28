import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { LOCATIONS_UI, SYMBOLOGY_OPTIONS } from '@core/constants';
import { BodegaResponse, EtiquetasBodega, LabelSymbology } from '@core/models';
import { EtiquetaService } from '@core/services';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { downloadBlob } from '@shared/utils/download-blob';

const UI = LOCATIONS_UI.ALL_LABELS;

/** Create it when needed and destroy it on `closed`. */
@Component({
  selector: 'app-warehouse-labels-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, MessageModule, ProgressSpinnerModule, SelectModule],
  template: `
    <p-dialog [header]="ui.TITLE" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <p>{{ ui.INTRO }} <strong>{{ warehouse().codigo }} · {{ warehouse().nombre }}</strong></p>
      @if (countError()) {
        <p-message severity="error" [text]="countError()!" />
        <p-button type="button" [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="count()" />
      } @else if (!totals()) {
        <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" [attr.aria-label]="ui.COUNTING" /></div>
      } @else {
        <form class="form" [formGroup]="form" (ngSubmit)="download()">
          <div class="form-check">
            <p-checkbox inputId="all-nodes" formControlName="nodes" [binary]="true" />
            <label for="all-nodes">{{ ui.NODES(totals()!.nodos) }}</label>
          </div>
          <div class="form-check">
            <p-checkbox inputId="all-locations" formControlName="locations" [binary]="true" />
            <label for="all-locations">{{ ui.LOCATIONS(totals()!.ubicaciones) }}</label>
          </div>
          <div class="field">
            <label for="all-symbology">{{ ui.SYMBOLOGY }}</label>
            <p-select inputId="all-symbology" formControlName="symbology" [options]="symbologies" optionLabel="label" optionValue="value" appendTo="body" />
          </div>
          <p class="summary" role="status">{{ summary() }}</p>
        </form>
        @if (error()) { <p-message severity="error" [text]="error()!" /> }
        @if (done()) { <p-message severity="success" [text]="ui.DONE" /> }
      }
      <ng-template #footer>
        <p-button type="button" [label]="ui.CLOSE" severity="secondary" [text]="true" (onClick)="closed.emit()" />
        <p-button type="button" [label]="ui.DOWNLOAD" icon="pi pi-download" [loading]="downloading()" [disabled]="!selected()" (onClick)="download()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    p { margin: 0 0 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; max-width: 16rem; }
    .summary { margin: 0; font-weight: 600; }
  `,
})
export class WarehouseLabelsDialogComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly labels = inject(EtiquetaService);

  readonly warehouse = input.required<BodegaResponse>();
  readonly closed = output<void>();

  readonly ui = UI;
  readonly symbologies = SYMBOLOGY_OPTIONS;
  readonly form = new FormGroup({
    nodes: new FormControl(true, { nonNullable: true }),
    locations: new FormControl(true, { nonNullable: true }),
    symbology: new FormControl<LabelSymbology>('CODE_128', { nonNullable: true }),
  });
  readonly totals = signal<EtiquetasBodega | null>(null);
  readonly countError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly downloading = signal(false);
  readonly done = signal(false);

  private readonly value = toSignal(this.form.valueChanges);
  private readonly picked = computed(() => {
    this.value();
    const totals = this.totals();
    const { nodes, locations } = this.form.getRawValue();
    return { nodes: nodes ? totals?.nodos ?? 0 : 0, locations: locations ? totals?.ubicaciones ?? 0 : 0 };
  });
  readonly selected = computed(() => this.picked().nodes + this.picked().locations);
  readonly summary = computed(() =>
    this.selected() ? UI.COUNT(this.selected(), this.picked().nodes, this.picked().locations) : UI.NONE);

  ngOnInit(): void {
    this.count();
  }

  count(): void {
    this.countError.set(null);
    this.totals.set(null);
    this.labels.warehouseCount(this.warehouse().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: totals => this.totals.set(totals),
      error: (err: unknown) => this.countError.set(codedErrorMessage(err, UI.COUNT_ERROR)),
    });
  }

  download(): void {
    if (this.downloading() || !this.selected()) return;
    const { nodes, locations, symbology } = this.form.getRawValue();
    this.downloading.set(true);
    this.error.set(null);
    this.done.set(false);
    this.labels.warehouseZpl(this.warehouse().id, symbology, nodes, locations).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.downloading.set(false);
        this.done.set(true);
        downloadBlob(blob, UI.FILE(this.warehouse().codigo));
      },
      error: (err: unknown) => {
        this.downloading.set(false);
        this.error.set(codedErrorMessage(err, UI.ERROR));
      },
    });
  }
}
