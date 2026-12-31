import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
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

@Component({
  selector: 'app-perimetro-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule,
    TableModule, RequiereDeshabilitarDirective, RequiereDirective],
  template: `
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

    @if (companiesError()) { <p-message severity="warn" [text]="ui.COMPANIES_ERROR" /> }
    <p>{{ ui.HINT }}</p>
    <form class="form-grid" [formGroup]="form" (ngSubmit)="save()">
      <label class="form-field">{{ ui.COMPANY }}
        <p-select formControlName="empresaId" [options]="companies()" optionLabel="nombre" optionValue="id" [ariaLabel]="ui.COMPANY" />
      </label>
      <label class="form-field">{{ ui.SHARE }}
        <p-inputnumber formControlName="porcentaje" [min]="0.0001" [max]="100" [maxFractionDigits]="4" [ariaLabel]="ui.SHARE" />
      </label>
      <label class="form-field">{{ ui.METHOD }}
        <p-select formControlName="metodo" [options]="methods" optionLabel="label" optionValue="value" [ariaLabel]="ui.METHOD" />
      </label>
    </form>
    @if (error()) { <p-message severity="error" role="alert" [text]="error()!" /> }
    <div class="action-buttons">
      <p-button [label]="ui.ADD" icon="pi pi-save" [loading]="busy()" [disabled]="form.invalid"
        appRequiereDeshabilitar="consolidacion.grupo.administrar" (onClick)="save()" />
    </div>

    <p-dialog [header]="removing() ? ui.REMOVE(removing()!.nombre) : ''" [visible]="removing() !== null"
      (visibleChange)="removing.set(null)" [modal]="true" styleClass="dialog-sm">
      @if (removing(); as m) { <p>{{ ui.REMOVE_CONFIRM(m.nombre) }}</p> }
      <ng-template #footer>
        <p-button type="button" [label]="labels.CANCEL" severity="secondary" [text]="true" (onClick)="removing.set(null)" />
        <p-button type="button" [label]="labels.CONFIRM" severity="danger" [loading]="busy()" (onClick)="remove()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.num { text-align: right; white-space: nowrap; }`,
})
export class PerimetroSectionComponent {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly group = input.required<GrupoConsolidacion>();
  readonly changed = output<GrupoConsolidacion>();

  readonly labels = CONSOLIDACION_UI;
  readonly ui = CONSOLIDACION_UI.MEMBERS;
  readonly methods = (Object.keys(METODO_CONSOLIDACION) as MetodoConsolidacion[])
    .map(value => ({ value, label: METODO_CONSOLIDACION[value] }));
  readonly companies = signal<CompanyMembership[]>([]);
  readonly companiesError = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly removing = signal<MiembroGrupo | null>(null);
  readonly form = new FormGroup({
    empresaId: new FormControl<number | null>(null, Validators.required),
    porcentaje: new FormControl<number | null>(100, Validators.required),
    metodo: new FormControl<MetodoConsolidacion>('INTEGRAL', { nonNullable: true }),
  });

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
    if (empresaId === null || porcentaje === null || this.busy()) return;
    const nombre = this.companies().find(c => c.id === empresaId)?.nombre
      ?? this.group().miembros.find(m => m.empresaId === empresaId)?.nombre ?? '';
    this.start();
    this.api.guardarMiembro(this.group().id, { empresaId, nombre, porcentaje, metodo })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: group => { this.busy.set(false); this.form.reset({ porcentaje: 100 }); this.changed.emit(group); },
        error: (e: unknown) => this.fail(e),
      });
  }

  remove(): void {
    const member = this.removing();
    if (!member || this.busy()) return;
    this.start();
    this.api.quitarMiembro(this.group().id, member.empresaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.removing.set(null);
        this.changed.emit({ ...this.group(), miembros: this.group().miembros.filter(m => m.empresaId !== member.empresaId) });
      },
      error: (e: unknown) => { this.removing.set(null); this.fail(e); },
    });
  }

  private start(): void {
    this.busy.set(true);
    this.error.set(null);
  }

  private fail(e: unknown): void {
    this.busy.set(false);
    this.error.set(gestionError(e, this.labels.ACTION_ERROR));
  }
}
