import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Injector, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { CONSOLIDACION_UI, METODO_CONSOLIDACION } from '@core/constants/consolidacion.constants';
import { GrupoConsolidacion, MetodoConsolidacion, MiembroGrupo } from '@core/models/consolidacion.model';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { CompanyMembership, SessionService } from '@core/services/session.service';
import { gestionError } from '@core/utils/gestion-error';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { command } from '@shared/utils/resource';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

@Component({
  selector: 'app-perimetro-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule,
    TableModule, RequiereDeshabilitarDirective, RequiereDirective, FormFieldComponent],
  template: `
    <div class="surface-panel">
    <p-table [value]="group().miembros" styleClass="p-datatable-sm" [scrollable]="true">
      <ng-template #header>
        <tr><th>{{ ui.COMPANY }}</th><th class="num">{{ ui.SHARE }}</th><th>{{ ui.METHOD }}</th><th></th></tr>
      </ng-template>
      <ng-template #body let-m>
        <tr><td>{{ m.nombre }}</td><td class="num">{{ m.porcentaje | number: '1.0-4' }} %</td><td>{{ methodLabel(m.metodo) }}</td>
          <td>
            <ng-container *appRequiere="'consolidacion.grupo.administrar'">
              <p-button icon="pi pi-pencil" [text]="true" [ariaLabel]="ui.EDIT(m.nombre)" (onClick)="edit(m)" />
              <p-button icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="ui.REMOVE(m.nombre)" (onClick)="removing.set(m)" />
            </ng-container>
          </td></tr>
      </ng-template>
      <ng-template #emptymessage><tr><td colspan="4" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
    </p-table>
    </div>
    <div class="surface-panel">

    @if (companiesError()) { <p-message severity="warn" [text]="ui.COMPANIES_ERROR" /> }
    <p>{{ ui.HINT }}</p>
    <form class="form-grid" [formGroup]="form" (ngSubmit)="save()">
      <app-form-field [label]="ui.COMPANY" for="member-company" [control]="form.controls.empresaId" [error]="acting.of('empresaId')">
        <p-select inputId="member-company" formControlName="empresaId" [options]="companies()" optionLabel="nombre" optionValue="id" fluid />
      </app-form-field>
      <app-form-field [label]="ui.SHARE" for="member-share" [control]="form.controls.porcentaje" [error]="acting.of('porcentaje')">
        <p-inputnumber inputId="member-share" formControlName="porcentaje" [min]="0.0001" [max]="100" [maxFractionDigits]="4" fluid />
      </app-form-field>
      <app-form-field [label]="ui.METHOD" for="member-method" [control]="form.controls.metodo" [error]="acting.of('metodo')">
        <p-select inputId="member-method" formControlName="metodo" [options]="methods" optionLabel="label" optionValue="value" fluid />
      </app-form-field>
    </form>
    @if (acting.error()) { <p-message severity="error" role="alert" [text]="acting.error()!" /> }
    <div class="action-buttons">
      <p-button [label]="ui.ADD" icon="pi pi-save" [loading]="acting.busy()"
        appRequiereDeshabilitar="consolidacion.grupo.administrar" (onClick)="save()" />
    </div>
    </div>

    <p-dialog [header]="removing() ? ui.REMOVE(removing()!.nombre) : ''" [visible]="removing() !== null"
      (visibleChange)="removing.set(null)" [modal]="true" styleClass="dialog-sm">
      @if (removing(); as m) { <p>{{ ui.REMOVE_CONFIRM(m.nombre) }}</p> }
      <ng-template #footer>
        <p-button type="button" [label]="labels.CANCEL" severity="secondary" [text]="true" (onClick)="removing.set(null)" />
        <p-button type="button" [label]="labels.CONFIRM" severity="danger" [loading]="acting.busy()" (onClick)="remove()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.surface-panel + .surface-panel { margin-top: var(--space-md); } .num { text-align: right; white-space: nowrap; }`,
})
export class PerimetroSectionComponent {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly group = input.required<GrupoConsolidacion>();
  readonly changed = output<GrupoConsolidacion>();

  readonly labels = CONSOLIDACION_UI;
  readonly ui = CONSOLIDACION_UI.MEMBERS;
  readonly methods = (Object.keys(METODO_CONSOLIDACION) as MetodoConsolidacion[])
    .map(value => ({ value, label: METODO_CONSOLIDACION[value] }));
  readonly companies = signal<CompanyMembership[]>([]);
  readonly companiesError = signal(false);
  readonly removing = signal<MiembroGrupo | null>(null);
  readonly form = new FormGroup({
    empresaId: new FormControl<number | null>(null, Validators.required),
    porcentaje: new FormControl<number | null>(100, Validators.required),
    metodo: new FormControl<MetodoConsolidacion>('INTEGRAL', { nonNullable: true }),
  });
  readonly acting = command(['empresaId', 'porcentaje', 'metodo'], this.form);

  constructor() {
    inject(SessionService).companies().then(
      list => this.companies.set(list.map(c => ({ ...c, nombre: c.nombre ?? c.codigo ?? this.ui.COMPANY }))),
      () => this.companiesError.set(true),
    );
  }

  methodLabel(method: MetodoConsolidacion): string {
    return METODO_CONSOLIDACION[method];
  }

  edit(member: MiembroGrupo): void {
    this.form.setValue({ empresaId: member.empresaId, porcentaje: member.porcentaje, metodo: member.metodo });
  }

  save(): void {
    const { empresaId, porcentaje, metodo } = this.form.getRawValue();
    if (empresaId === null || porcentaje === null) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const nombre = this.companies().find(c => c.id === empresaId)?.nombre
      ?? this.group().miembros.find(m => m.empresaId === empresaId)?.nombre ?? '';
    this.acting.run(this.api.guardarMiembro(this.group().id, { empresaId, nombre, porcentaje, metodo }), group => {
      this.form.reset({ porcentaje: 100 });
      this.changed.emit(group);
    });
  }

  remove(): void {
    const member = this.removing();
    if (!member) return;
    this.acting.run(this.api.quitarMiembro(this.group().id, member.empresaId), () => {
      this.removing.set(null);
      this.changed.emit({ ...this.group(), miembros: this.group().miembros.filter(m => m.empresaId !== member.empresaId) });
    }, () => this.removing.set(null));
  }
}
