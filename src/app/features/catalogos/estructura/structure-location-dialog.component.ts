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
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';

const UI = ESTRUCTURA_UI.LOCATION_DIALOG;

@Component({
  selector: 'app-structure-location-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, ReactiveFormsModule, DialogModule, ButtonModule, InputTextModule, SelectModule, MessageModule],
  template: `
    <p-dialog [header]="title()" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [draggable]="false"
      styleClass="dialog-md">
      <form class="form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }
        <div class="form-grid">
          <app-form-field [label]="ui.POSITION" for="loc-position" [hint]="ui.POSITION_HELP">
            <input id="loc-position" pInputText formControlName="posicion" maxlength="20" />
          </app-form-field>
          <app-form-field [label]="ui.CODE" for="loc-code" [hint]="ui.CODE_HELP">
            <input id="loc-code" pInputText formControlName="codigo" maxlength="50" />
          </app-form-field>
          @if (needOne()) { <small class="field-error span-full" role="alert">{{ ui.NEED_ONE }}</small> }
          <app-form-field class="span-full" [label]="ui.NAME" for="loc-name">
            <input id="loc-name" pInputText formControlName="nombre" maxlength="200" />
          </app-form-field>
          <app-form-field [label]="ui.BARCODE" for="loc-barcode">
            <input id="loc-barcode" pInputText formControlName="codigoBarras" maxlength="100" />
          </app-form-field>
          <app-form-field [label]="ui.TYPE" for="loc-type">
            <p-select inputId="loc-type" formControlName="tipoUbicacion" [options]="locationTypes" optionLabel="label" optionValue="value"
              [showClear]="true" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.ZONE_TYPE" for="loc-zone-type">
            <p-select inputId="loc-zone-type" formControlName="tipoZona" [options]="zoneTypes" optionLabel="label" optionValue="value"
              [showClear]="true" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.ENVIRONMENT" for="loc-environment">
            <input id="loc-environment" pInputText formControlName="ambiente" maxlength="20" />
          </app-form-field>
        </div>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{{ ui.CREATE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="cancelLabel" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.CREATE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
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
