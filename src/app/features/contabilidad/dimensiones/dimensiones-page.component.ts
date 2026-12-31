import { ChangeDetectionStrategy, Component, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { CONTA_UI, DIMENSIONES_UI } from '@core/constants';
import { Dimension, TipoDimension } from '@core/models';
import { ContabilidadService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { command, resource } from '@shared/utils/resource';

@Component({
  selector: 'app-dimensiones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule, SelectButtonModule,
    TableModule, TagModule, FormFieldComponent, LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'contabilidad.libro.gestionar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open(null)" />
    </div>
    <section class="surface-panel">
      <div class="page-toolbar">
        <p-selectbutton [options]="ui.TYPES" [formControl]="type" optionLabel="label" optionValue="value" [allowEmpty]="false"
          [attr.aria-label]="ui.TITLE" />
      </div>
      @if (items.error()) {
        <app-load-error [message]="items.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="items.data() ?? []" [loading]="items.loading()" styleClass="p-datatable-sm">
          <ng-template #header>
            <tr><th>{{ common.CODE }}</th><th>{{ common.NAME }}</th><th>{{ common.STATE }}</th><th><span class="sr-only">{{ common.ACTIONS }}</span></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.codigo }}</td>
              <td>{{ row.nombre }}</td>
              <td><p-tag [value]="row.activo ? common.ACTIVE : common.INACTIVE" [severity]="row.activo ? 'success' : 'secondary'" /></td>
              <td style="text-align: right">
                <p-button *appRequiere="'contabilidad.libro.gestionar'" icon="pi pi-pencil" severity="secondary" [text]="true"
                  [ariaLabel]="ui.EDIT_TITLE(row.nombre)" (onClick)="open(row)" />
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
    <p-dialog [header]="editing() ? ui.EDIT_TITLE(editing()!.nombre) : ui.NEW_TITLE[type.value]" [(visible)]="visible" [modal]="true" styleClass="dialog-sm">
      <form [formGroup]="form" (ngSubmit)="save()" class="form">
        @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
        @if (!editing()) {
          <app-form-field [error]="saving.of('codigo')" [label]="common.CODE" for="codigo" [control]="form.controls.codigo">
            <input pInputText id="codigo" formControlName="codigo" maxlength="30" />
          </app-form-field>
        }
        <app-form-field [error]="saving.of('nombre')" [label]="common.NAME" for="nombre" [control]="form.controls.nombre">
          <input pInputText id="nombre" formControlName="nombre" maxlength="120" />
        </app-form-field>
        @if (editing()) {
          <div class="form-check"><p-checkbox inputId="activo" formControlName="activo" [binary]="true" /><label for="activo">{{ common.ACTIVE }}</label></div>
        }
        <button type="submit" class="sr-only">{{ common.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button [label]="common.SAVE" [loading]="saving.busy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
})
export class DimensionesPageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly injector = inject(Injector);

  readonly ui = DIMENSIONES_UI;
  readonly common = CONTA_UI;
  readonly type = new FormControl<TipoDimension>('CENTRO_COSTO', { nonNullable: true });
  readonly items = resource<Dimension[]>();
  readonly visible = signal(false);
  readonly editing = signal<Dimension | null>(null);
  readonly form = new FormGroup({
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[A-Za-z0-9._-]{1,30}$/)] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    activo: new FormControl(true, { nonNullable: true }),
  });

  readonly saving = command(['codigo', 'nombre'], this.form);

  constructor() {
    this.type.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    this.load();
  }

  load(): void {
    this.items.load(this.api.dimensiones(this.type.value));
  }

  open(item: Dimension | null): void {
    this.editing.set(item);
    this.saving.reset();
    this.form.reset();
    if (item) {
      this.form.patchValue(item);
      this.form.controls.codigo.disable();
    } else this.form.controls.codigo.enable();
    this.visible.set(true);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const { codigo, nombre, activo } = this.form.getRawValue();
    const item = this.editing();
    this.saving.run(item
      ? this.api.actualizarDimension(item.id, { version: item.version, nombre: nombre.trim(), activo })
      : this.api.crearDimension(this.type.value, codigo, nombre.trim()), () => {
      this.visible.set(false);
      this.load();
    });
  }
}
