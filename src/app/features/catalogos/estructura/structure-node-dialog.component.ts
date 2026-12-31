import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';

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
  imports: [FormFieldComponent, ReactiveFormsModule, DialogModule, ButtonModule, InputTextModule, InputNumberModule, SelectModule, MessageModule],
  template: `
    <p-dialog [header]="title()" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [draggable]="false"
      styleClass="dialog-md">
      <form class="form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }
        <div class="form-grid">
          @if (!node()) {
            <app-form-field [error]="fieldErrors.of('tipo')" [label]="ui.TYPE" for="node-type" [control]="form.controls.tipo">
              <p-select inputId="node-type" formControlName="tipo" [options]="typeOptions()" optionLabel="label" optionValue="value"
                appendTo="body" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('segmento')" [label]="ui.SEGMENT" for="node-segment" [control]="form.controls.segmento" [hint]="ui.SEGMENT_HELP"
              [messages]="segmentMessages">
              <input id="node-segment" pInputText formControlName="segmento" maxlength="20" [placeholder]="ui.SEGMENT_PLACEHOLDER" />
            </app-form-field>
          } @else {
            <p class="span-full field-hint">{{ ui.CODE_FIXED }}</p>
          }
          <app-form-field [error]="fieldErrors.of('nombre')" class="span-full" [label]="ui.NAME" for="node-name" [control]="form.controls.nombre"
            [hint]="node() ? null : ui.NAME_HELP">
            <input id="node-name" pInputText formControlName="nombre" maxlength="200" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('codigoBarras')" [label]="ui.BARCODE" for="node-barcode" [control]="form.controls.codigoBarras" [hint]="ui.BARCODE_HELP"
            [messages]="barcodeMessages">
            <input id="node-barcode" pInputText formControlName="codigoBarras" maxlength="100" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('orden')" [label]="ui.ORDER" for="node-order">
            <p-inputnumber inputId="node-order" formControlName="orden" [useGrouping]="false" [min]="0" />
          </app-form-field>
        </div>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="node() ? ui.SAVE : ui.CREATE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `p { margin: 0; }`,
})
export class StructureNodeDialogComponent {
  private readonly structure = inject(StructureService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly visible = model(false);
  readonly bodegaId = input.required<number>();
  readonly parent = input<NodoResponse | null>(null);
  readonly node = input<NodoResponse | null>(null);
  readonly saved = output<NodoResponse>();
  readonly stale = output<void>();

  readonly ui = UI;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly segmentMessages = { required: UI.REQUIRED, pattern: UI.SEGMENT_PATTERN };
  readonly barcodeMessages = { pattern: UI.ASCII };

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

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    effect(() => {
      if (this.visible()) untracked(() => this.reset());
    });
  }

  save(): void {
    this.error.set(null);
    this.form.markAllAsTouched();
    const node = this.node();
    const controls = this.form.controls;
    if (node ? controls.codigoBarras.invalid || controls.nombre.invalid : this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }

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
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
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
