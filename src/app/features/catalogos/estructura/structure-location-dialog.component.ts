import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { ESTRUCTURA_UI, LOCATION_TYPE_OPTIONS, ZONE_TYPE_OPTIONS } from '@core/constants';
import { NodoResponse, UbicacionResponse } from '@core/models';
import { StructureService } from '@core/services';
import { codedErrorMessage } from '@core/utils/inventario-errors';

const UI = ESTRUCTURA_UI.LOCATION_DIALOG;

@Component({
  selector: 'app-structure-location-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DialogModule, ButtonModule, InputTextModule, SelectModule, MessageModule],
  template: `
    <p-dialog [header]="title()" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [draggable]="false"
      [style]="{ width: 'min(36rem, 96vw)' }">
      <form class="form-grid" [formGroup]="form" (ngSubmit)="save()">
        @if (error()) { <p-message severity="error" [text]="error()!" styleClass="full-row" /> }
        <div class="form-field">
          <label for="loc-position">{{ ui.POSITION }}</label>
          <input id="loc-position" pInputText formControlName="posicion" maxlength="20" aria-describedby="loc-position-help" />
          <small id="loc-position-help" class="hint">{{ ui.POSITION_HELP }}</small>
        </div>
        <div class="form-field">
          <label for="loc-code">{{ ui.CODE }}</label>
          <input id="loc-code" pInputText formControlName="codigo" maxlength="50" aria-describedby="loc-code-help" />
          <small id="loc-code-help" class="hint">{{ ui.CODE_HELP }}</small>
        </div>
        <div class="form-field">
          <label for="loc-name">{{ ui.NAME }}</label>
          <input id="loc-name" pInputText formControlName="nombre" maxlength="200" />
        </div>
        <div class="form-field">
          <label for="loc-barcode">{{ ui.BARCODE }}</label>
          <input id="loc-barcode" pInputText formControlName="codigoBarras" maxlength="100" />
        </div>
        <div class="form-field">
          <label for="loc-type">{{ ui.TYPE }}</label>
          <p-select inputId="loc-type" formControlName="tipoUbicacion" [options]="locationTypes" optionLabel="label" optionValue="value"
            [showClear]="true" appendTo="body" [style]="{ width: '100%' }" />
        </div>
        <div class="form-field">
          <label for="loc-zone-type">{{ ui.ZONE_TYPE }}</label>
          <p-select inputId="loc-zone-type" formControlName="tipoZona" [options]="zoneTypes" optionLabel="label" optionValue="value"
            [showClear]="true" appendTo="body" [style]="{ width: '100%' }" />
        </div>
        <div class="form-field">
          <label for="loc-environment">{{ ui.ENVIRONMENT }}</label>
          <input id="loc-environment" pInputText formControlName="ambiente" maxlength="20" />
        </div>
        @if (needOne()) { <small class="field-error full-row" role="alert">{{ ui.NEED_ONE }}</small> }
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="cancelLabel" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.CREATE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .hint { color: var(--p-text-muted-color); }
    .full-row { grid-column: 1 / -1; margin: 0; }
  `,
})
export class StructureLocationDialogComponent {
  private readonly structure = inject(StructureService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model(false);
  readonly node = input.required<NodoResponse | null>();
  readonly saved = output<UbicacionResponse>();

  readonly ui = UI;
  readonly cancelLabel = ESTRUCTURA_UI.NODE_DIALOG.CANCEL;
  readonly locationTypes = LOCATION_TYPE_OPTIONS;
  readonly zoneTypes = ZONE_TYPE_OPTIONS;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly needOne = signal(false);

  readonly form = new FormGroup({
    posicion: new FormControl('', { nonNullable: true }),
    codigo: new FormControl('', { nonNullable: true }),
    nombre: new FormControl('', { nonNullable: true }),
    codigoBarras: new FormControl('', { nonNullable: true }),
    tipoUbicacion: new FormControl<string | null>(null),
    tipoZona: new FormControl<string | null>(null),
    ambiente: new FormControl('', { nonNullable: true }),
  });

  readonly title = computed(() => UI.TITLE(this.node()?.codigo ?? ''));

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.form.reset();
        this.error.set(null);
        this.needOne.set(false);
      });
    });
  }

  save(): void {
    const node = this.node();
    if (!node) return;
    const value = this.form.getRawValue();
    const text = (v: string) => v.trim() || undefined;
    this.needOne.set(!text(value.posicion) && !text(value.codigo));
    if (this.needOne()) return;

    this.saving.set(true);
    this.error.set(null);
    this.structure.createLocation(node.id, {
      posicion: text(value.posicion),
      codigo: text(value.codigo),
      nombre: text(value.nombre),
      codigoBarras: text(value.codigoBarras),
      tipoUbicacion: value.tipoUbicacion ?? undefined,
      tipoZona: value.tipoZona ?? undefined,
      ambiente: text(value.ambiente),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: created => { this.saving.set(false); this.visible.set(false); this.saved.emit(created); },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(codedErrorMessage(err, UI.ERROR, { 'INV-014': UI.CODE_CONFLICT }));
      },
    });
  }
}
