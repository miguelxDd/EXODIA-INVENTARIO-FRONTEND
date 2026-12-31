import { ChangeDetectionStrategy, Injector, Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { CONSOLIDACION_UI } from '@core/constants/consolidacion.constants';
import { GrupoConsolidacion, MapeoCuenta } from '@core/models/consolidacion.model';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { SessionService } from '@core/services/session.service';
import { gestionError } from '@core/utils/gestion-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { ReferenciasStore } from '@shared/referencias/referencias.store';
import { command } from '@shared/utils/resource';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

function mapeoForm(m?: MapeoCuenta) {
  return new FormGroup({
    empresaId: new FormControl<number | null>(m?.empresaId ?? null, Validators.required),
    cuentaLocal: new FormControl(m?.cuentaLocal ?? '', { nonNullable: true, validators: Validators.required }),
    cuentaGrupo: new FormControl(m?.cuentaGrupo ?? '', { nonNullable: true, validators: Validators.required }),
    nombreGrupo: new FormControl(m?.nombreGrupo ?? '', { nonNullable: true, validators: Validators.required }),
    contraparteEmpresaId: new FormControl<number | null>(m?.contraparteEmpresaId ?? null),
  });
}

@Component({
  selector: 'app-mapeos-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ReferenciasStore],
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, SelectModule, LoadErrorComponent,
    RequiereDeshabilitarDirective, FormFieldComponent],
  template: `
    <div class="surface-panel">
    <p>{{ ui.LOCAL_HINT }}</p>
    @if (refs.failed().length) { <app-load-error [message]="labels.LOAD_ERROR" (retry)="refs.retry()" /> }
    @if (!count()) { <p class="empty-msg">{{ ui.EMPTY }}</p> }
    @for (row of rows.controls; track row; let i = $index) {
      <form class="mapping" [formGroup]="row" (ngSubmit)="save()">
        <app-form-field [label]="ui.COMPANY" [for]="'company-' + i" [control]="row.controls.empresaId" [error]="saving.of('mapeos.' + i + '.empresaId')">
          <p-select [inputId]="'company-' + i" formControlName="empresaId" [options]="group().miembros" optionLabel="nombre" optionValue="empresaId" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="ui.LOCAL" [for]="'local-' + i" [control]="row.controls.cuentaLocal" [error]="repeated() === i ? ui.REPEATED : saving.of('mapeos.' + i + '.cuentaLocal')">
          <p-select [inputId]="'local-' + i" formControlName="cuentaLocal" [options]="refs.cuentaOptions()" optionLabel="label" optionValue="value" [editable]="true" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="ui.GROUP" [for]="'group-' + i" [control]="row.controls.cuentaGrupo" [error]="saving.of('mapeos.' + i + '.cuentaGrupo')">
          <input pInputText [id]="'group-' + i" formControlName="cuentaGrupo" maxlength="30" />
        </app-form-field>
        <app-form-field [label]="ui.GROUP_NAME" [for]="'name-' + i" [control]="row.controls.nombreGrupo" [error]="saving.of('mapeos.' + i + '.nombreGrupo')">
          <input pInputText [id]="'name-' + i" formControlName="nombreGrupo" maxlength="150" />
        </app-form-field>
        <app-form-field [label]="ui.COUNTERPART" [for]="'other-' + i" [error]="saving.of('mapeos.' + i + '.contraparteEmpresaId')">
          <p-select [inputId]="'other-' + i" formControlName="contraparteEmpresaId" [options]="group().miembros" optionLabel="nombre" optionValue="empresaId" [placeholder]="ui.NONE" [showClear]="true" appendTo="body" fluid />
        </app-form-field>
        @if (editable) {
          <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true"
            [ariaLabel]="ui.REMOVE(row.controls.cuentaLocal.value)" (onClick)="remove(i)" />
        }
      </form>
    }
    @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
    @if (saved()) { <p-message severity="success" role="status" [text]="ui.SAVED" /> }
    <div class="action-buttons">
      @if (editable) { <p-button [label]="ui.ADD" icon="pi pi-plus" severity="secondary" (onClick)="add()" /> }
      <p-button [label]="ui.SAVE" icon="pi pi-save" [loading]="saving.busy()"
        appRequiereDeshabilitar="consolidacion.grupo.administrar" (onClick)="save()" />
    </div>
    </div>
  `,
  styles: `
    .mapping { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: var(--space-sm); align-items: start; margin-bottom: var(--space-sm); }
    .mapping > p-button { margin-top: 1.4rem; }
  `,
})
export class MapeosSectionComponent implements OnInit {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly group = input.required<GrupoConsolidacion>();
  readonly changed = output<GrupoConsolidacion>();

  readonly refs = inject(ReferenciasStore);
  readonly labels = CONSOLIDACION_UI;
  readonly ui = CONSOLIDACION_UI.MAPPINGS;
  readonly editable = inject(SessionService).can('consolidacion.grupo.administrar');
  readonly rows = new FormArray<ReturnType<typeof mapeoForm>>([]);
  readonly count = signal(0);
  readonly saving = command(['mapeos.*.empresaId', 'mapeos.*.cuentaLocal', 'mapeos.*.cuentaGrupo', 'mapeos.*.nombreGrupo', 'mapeos.*.contraparteEmpresaId']);
  readonly repeated = signal(-1);
  readonly saved = signal(false);

  ngOnInit(): void {
    this.refs.load('cuentas');
    this.group().mapeos.forEach(m => this.rows.push(mapeoForm(m)));
    this.count.set(this.rows.length);
    if (!this.editable) this.rows.disable();
  }

  add(): void {
    this.rows.push(mapeoForm());
    this.count.set(this.rows.length);
    this.saved.set(false);
  }

  remove(index: number): void {
    this.rows.removeAt(index);
    this.count.set(this.rows.length);
    this.saved.set(false);
  }

  save(): void {
    if (this.saving.busy() || !this.editable) return;
    const mappings = this.rows.getRawValue().map(r => ({
      ...r, empresaId: r.empresaId!, cuentaLocal: r.cuentaLocal.trim(), cuentaGrupo: r.cuentaGrupo.trim(), nombreGrupo: r.nombreGrupo.trim(),
    }));
    const keys = mappings.map(m => `${m.empresaId}:${m.cuentaLocal}`);
    this.repeated.set(keys.findIndex((key, i) => mappings[i].cuentaLocal !== '' && keys.indexOf(key) !== i));
    if (this.rows.invalid || this.repeated() >= 0) {
      this.rows.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.saved.set(false);
    this.saving.run(this.api.guardarMapeos(this.group().id, mappings), group => {
      this.saved.set(true);
      this.changed.emit(group);
    });
  }
}
