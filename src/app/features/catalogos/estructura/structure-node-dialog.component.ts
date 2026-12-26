import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { ESTRUCTURA_UI, STRUCTURE_TYPE_LABELS } from '@core/constants';
import { NodeType, NodoResponse } from '@core/models';
import { StructureService } from '@core/services';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { allowedChildTypes } from '@core/utils/structure-hierarchy';

const UI = ESTRUCTURA_UI.NODE_DIALOG;

type NodeForm = FormGroup<{
  tipo: FormControl<NodeType | null>;
  segmento: FormControl<string>;
  nombre: FormControl<string>;
  codigoBarras: FormControl<string>;
  orden: FormControl<number | null>;
}>;

// Creates a child of `parent` (or a root node) when `node` is null, and edits `node` otherwise.
@Component({
  selector: 'app-structure-node-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DialogModule, ButtonModule, InputTextModule, InputNumberModule, SelectModule, MessageModule],
  template: `
    <p-dialog [header]="title()" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [draggable]="false"
      [style]="{ width: 'min(34rem, 96vw)' }">
      <form class="form-grid" [formGroup]="form" (ngSubmit)="save()">
        @if (error()) { <p-message severity="error" [text]="error()!" styleClass="full-row" /> }

        @if (!node()) {
          <div class="form-field">
            <label for="node-type">{{ ui.TYPE }}</label>
            <p-select inputId="node-type" formControlName="tipo" [options]="typeOptions()" optionLabel="label" optionValue="value"
              appendTo="body" [style]="{ width: '100%' }" />
          </div>
          <div class="form-field">
            <label for="node-segment">{{ ui.SEGMENT }} <span class="required">*</span></label>
            <input id="node-segment" pInputText formControlName="segmento" maxlength="20" [placeholder]="ui.SEGMENT_PLACEHOLDER"
              aria-describedby="node-segment-help node-segment-error" />
            <small id="node-segment-help" class="hint">{{ ui.SEGMENT_HELP }}</small>
            @if (segmentError()) { <small id="node-segment-error" class="field-error" role="alert">{{ segmentError() }}</small> }
          </div>
        } @else {
          <p class="full-row hint">{{ ui.CODE_FIXED }}</p>
        }

        <div class="form-field">
          <label for="node-name">{{ ui.NAME }}</label>
          <input id="node-name" pInputText formControlName="nombre" maxlength="200" aria-describedby="node-name-help" />
          @if (!node()) { <small id="node-name-help" class="hint">{{ ui.NAME_HELP }}</small> }
        </div>
        <div class="form-field">
          <label for="node-barcode">{{ ui.BARCODE }}</label>
          <input id="node-barcode" pInputText formControlName="codigoBarras" maxlength="100" aria-describedby="node-barcode-help node-barcode-error" />
          <small id="node-barcode-help" class="hint">{{ ui.BARCODE_HELP }}</small>
          @if (form.controls.codigoBarras.invalid) { <small id="node-barcode-error" class="field-error" role="alert">{{ ui.ASCII }}</small> }
        </div>
        <div class="form-field">
          <label for="node-order">{{ ui.ORDER }}</label>
          <p-inputnumber inputId="node-order" formControlName="orden" [useGrouping]="false" [min]="0" />
        </div>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="node() ? ui.SAVE : ui.CREATE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .hint { color: var(--p-text-muted-color); }
    .required { color: var(--p-red-500); }
    .full-row { grid-column: 1 / -1; margin: 0; }
  `,
})
export class StructureNodeDialogComponent {
  private readonly structure = inject(StructureService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model(false);
  readonly bodegaId = input.required<number>();
  readonly parent = input<NodoResponse | null>(null);
  readonly node = input<NodoResponse | null>(null);
  readonly saved = output<NodoResponse>();
  readonly stale = output<void>();

  readonly ui = UI;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly submitted = signal(false);

  readonly form: NodeForm = new FormGroup({
    tipo: new FormControl<NodeType | null>(null, { validators: [Validators.required] }),
    segmento: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(20), Validators.pattern(/^[A-Za-z0-9 .-]+$/)] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    codigoBarras: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100), Validators.pattern(/^[\x20-\x7E]*$/)] }),
    orden: new FormControl<number | null>(null),
  });

  readonly typeOptions = computed(() => allowedChildTypes(this.parent()?.tipo ?? null)
    .map(value => ({ value, label: STRUCTURE_TYPE_LABELS[value] })));

  readonly title = computed(() => {
    const node = this.node();
    if (node) return UI.EDIT_TITLE(node.codigo);
    return UI.CREATE_TITLE(this.parent()?.codigo ?? null);
  });

  private readonly formEvents = toSignal(this.form.events, { initialValue: null });

  readonly segmentError = computed(() => {
    this.formEvents();
    const control = this.form.controls.segmento;
    if (!control.errors || !(control.touched || this.submitted())) return null;
    return control.errors['required'] ? UI.REQUIRED : UI.SEGMENT_PATTERN;
  });

  constructor() {
    effect(() => {
      if (this.visible()) untracked(() => this.reset());
    });
  }

  save(): void {
    this.submitted.set(true);
    this.error.set(null);
    this.form.markAllAsTouched();
    const node = this.node();
    const controls = this.form.controls;
    if (node ? controls.codigoBarras.invalid || controls.nombre.invalid : this.form.invalid) return;

    this.saving.set(true);
    const value = this.form.getRawValue();
    const request$ = node
      ? this.structure.updateNode(node.id, {
        version: node.version,
        nombre: value.nombre.trim() || undefined,
        codigoBarras: value.codigoBarras.trim() || undefined,
        orden: value.orden ?? undefined,
      })
      : this.structure.createNode({
        bodegaId: this.bodegaId(),
        padreId: this.parent()?.id,
        tipo: value.tipo!,
        segmento: value.segmento.trim(),
        nombre: value.nombre.trim() || undefined,
        codigoBarras: value.codigoBarras.trim() || undefined,
        orden: value.orden ?? undefined,
      });

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit(result);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const failure = err as { codigoError?: string | null };
        if (node && failure.codigoError === 'INV-008') this.stale.emit();
        this.error.set(codedErrorMessage(err, node ? UI.UPDATE_ERROR : UI.CREATE_ERROR, {
          'INV-008': UI.VERSION_CONFLICT,
          'INV-014': UI.CODE_CONFLICT,
        }));
      },
    });
  }

  private reset(): void {
    const node = this.node();
    this.submitted.set(false);
    this.error.set(null);
    this.form.reset({
      tipo: node?.tipo ?? this.typeOptions()[0]?.value ?? null,
      segmento: node?.segmento ?? '',
      nombre: node?.nombre ?? '',
      codigoBarras: node?.codigoBarras ?? '',
      orden: node?.orden ?? null,
    });
  }
}
