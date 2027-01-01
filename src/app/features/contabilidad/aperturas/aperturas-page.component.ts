import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Injector, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { APERTURAS_UI, CONTA_UI, PARTIDAS_UI } from '@core/constants';
import { Apertura, AperturaRequest, Auxiliar, CuentaContable, Libro } from '@core/models';
import { ContabilidadService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { command, resource } from '@shared/utils/resource';
import { secondSignatureText } from '@core/utils/second-signature';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { accountLabel } from '../plan/plan-tree';
import { CONTA_STYLES } from '../conta-styles';

const split = () => new FormGroup({
  cuenta: new FormControl<string | null>(null, Validators.required),
  importe: new FormControl<number | null>(null, Validators.required),
  terceroNombre: new FormControl('', { nonNullable: true }),
});

@Component({
  selector: 'app-aperturas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, DialogModule, InputNumberModule, InputTextModule,
    MessageModule, SelectModule, TableModule, TagModule, ToastModule, FormFieldComponent, LoadErrorComponent, RequiereDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ subtitle() }}</p></div>
      <p-button *appRequiere="'contabilidad.partida.crear'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open()" />
    </div>
    <section class="surface-panel">
      @if (openings.error()) {
        <app-load-error [message]="openings.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="openings.data() ?? []" [loading]="openings.loading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.AUXILIARY }}</th><th>{{ ui.CUT }}</th><th class="num">{{ ui.AUX_BALANCE }}</th><th class="num">{{ ui.LEDGER_BALANCE }}</th>
              <th class="num">{{ ui.DIFFERENCE }}</th><th>{{ ui.ENTRY }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ auxiliaryName(row.auxiliar) }} <span class="muted block">{{ row.justificacion }}</span></td>
              <td>{{ row.fechaCorte | isoDate }}</td>
              <td class="num">{{ row.saldoAuxiliar | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num">{{ row.saldoMayor | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num">{{ row.diferencia | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td>
                @if (row.partidaId) { <a [routerLink]="['/contabilidad/partidas', row.partidaId]">{{ entryState(row) }}</a> }
                @if (!row.vigente) { <p-tag [value]="ui.SUPERSEDED" severity="secondary" /> }
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>

    <p-dialog [header]="ui.NEW" [(visible)]="visible" [modal]="true" styleClass="dialog-lg">
      <form [formGroup]="form" (ngSubmit)="save()" class="form">
        @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
        <div class="form-grid">
          <app-form-field [error]="saving.of('libroId')" [label]="common.BOOK" for="libro" [control]="form.controls.libroId">
            <p-select inputId="libro" formControlName="libroId" [options]="bookOptions()" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field [error]="saving.of('auxiliar')" [label]="ui.AUXILIARY" for="auxiliar" [control]="form.controls.auxiliar">
            <p-select inputId="auxiliar" [ariaLabel]="ui.AUXILIARY" formControlName="auxiliar" [options]="auxiliaries" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field [error]="saving.of('fechaCorte')" [label]="ui.CUT" for="corte" [control]="form.controls.fechaCorte">
            <input pInputText type="date" id="corte" formControlName="fechaCorte" />
          </app-form-field>
          <app-form-field [error]="saving.of('contrapartida')" [label]="ui.COUNTERPART" for="contra" [control]="form.controls.contrapartida">
            <p-select inputId="contra" formControlName="contrapartida" [options]="equityOptions()" optionLabel="label" optionValue="value"
              [filter]="true" appendTo="body" />
          </app-form-field>
          <app-form-field [error]="saving.of('saldoDeclarado')" [label]="ui.DECLARED" for="declarado" [hint]="ui.DECLARED_HELP">
            <p-inputNumber inputId="declarado" formControlName="saldoDeclarado" mode="currency" currency="USD" locale="en-US" />
          </app-form-field>
          <app-form-field [error]="saving.of('justificacion')" [label]="ui.JUSTIFICATION" for="justificacion" [control]="form.controls.justificacion">
            <input pInputText id="justificacion" formControlName="justificacion" maxlength="500" />
          </app-form-field>
        </div>
        <fieldset class="form-fieldset" formArrayName="cuentas">
          <legend>{{ ui.SPLIT }}</legend>
          <small class="field-hint">{{ ui.SPLIT_HELP }}</small>
          @for (row of form.controls.cuentas.controls; track row; let i = $index) {
            <div class="form-line" [formGroupName]="i">
              <div class="form-grid form-grid--3">
                <app-form-field [label]="ui.ACCOUNT" [for]="'cuenta' + i" [error]="saving.of('cuentas.' + i + '.cuenta')">
                  <p-select [inputId]="'cuenta' + i" formControlName="cuenta" [options]="controlOptions()" optionLabel="label"
                    optionValue="value" appendTo="body" />
                </app-form-field>
                <app-form-field [label]="ui.AMOUNT" [for]="'importe' + i" [error]="saving.of('cuentas.' + i + '.importe')">
                  <p-inputNumber [inputId]="'importe' + i" formControlName="importe" mode="currency" currency="USD" locale="en-US" />
                </app-form-field>
                <app-form-field [label]="ui.NAME" [for]="'nombre' + i" [error]="saving.of('cuentas.' + i + '.terceroNombre')">
                  <input pInputText [id]="'nombre' + i" formControlName="terceroNombre" />
                </app-form-field>
              </div>
              <div><p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="ui.REMOVE"
                (onClick)="form.controls.cuentas.removeAt(i)" /></div>
            </div>
          }
          <div><p-button type="button" [label]="ui.ADD_SPLIT" icon="pi pi-plus" severity="secondary" [text]="true" (onClick)="addSplit()" /></div>
        </fieldset>
        <button type="submit" class="sr-only">{{ ui.CREATE }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button [label]="ui.CREATE" [loading]="saving.busy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: CONTA_STYLES,
})
export class AperturasPageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly toast = inject(MessageService);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly ui = APERTURAS_UI;
  readonly subtitle = secondSignatureText(this.ui.SUBTITLE, this.ui.SUBTITLE_EXEMPT);
  readonly common = CONTA_UI;
  readonly auxiliaries = Object.entries(CONTA_UI.AUXILIARIES).map(([value, label]) => ({ value, label }));
  readonly openings = resource<Apertura[]>();
  private readonly books = resource<Libro[]>();
  private readonly accounts = resource<CuentaContable[]>();
  readonly visible = signal(false);
  readonly form = new FormGroup({
    libroId: new FormControl<number | null>(null, Validators.required),
    auxiliar: new FormControl<Auxiliar | null>(null, Validators.required),
    fechaCorte: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    contrapartida: new FormControl<string | null>(null, Validators.required),
    saldoDeclarado: new FormControl<number | null>(null),
    justificacion: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    cuentas: new FormArray<ReturnType<typeof split>>([]),
  });
  private readonly auxiliary = toSignal(this.form.controls.auxiliar.valueChanges);

  readonly bookOptions = computed(() => (this.books.data() ?? []).map(b => ({ value: b.id, label: `${b.codigo} · ${b.nombre}` })));
  private readonly postable = computed(() => (this.accounts.data() ?? []).filter(c => c.imputable && c.activa));
  readonly equityOptions = computed(() => this.postable().filter(c => c.clase === 'PATRIMONIO')
    .map(c => ({ value: c.codigo, label: accountLabel(c) })));
  readonly controlOptions = computed(() => this.postable().filter(c => c.cuentaControl === this.auxiliary())
    .map(c => ({ value: c.codigo, label: accountLabel(c) })));

  readonly saving = command([
    'libroId', 'auxiliar', 'fechaCorte', 'contrapartida', 'saldoDeclarado', 'justificacion', 'cuentas.*.cuenta', 'cuentas.*.importe', 'cuentas.*.terceroNombre',
  ], this.form);

  constructor() {
    this.books.load(this.api.libros(), books =>
      this.form.controls.libroId.setValue((books.find(b => b.principal) ?? books[0])?.id ?? null));
    this.accounts.load(this.api.cuentas());
    this.load();
  }

  auxiliaryName(aux: Auxiliar): string {
    return CONTA_UI.AUXILIARIES[aux];
  }

  entryState(row: Apertura): string {
    return row.estadoPartida ? PARTIDAS_UI.STATES[row.estadoPartida] : this.ui.SEE_ENTRY;
  }

  load(): void {
    this.openings.load(this.api.aperturas());
  }

  open(): void {
    const book = this.form.controls.libroId.value;
    this.form.controls.cuentas.clear();
    this.form.reset({ libroId: book });
    this.saving.reset();
    this.visible.set(true);
  }

  addSplit(): void {
    this.form.controls.cuentas.push(split());
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    const body: AperturaRequest = {
      libroId: value.libroId!,
      auxiliar: value.auxiliar!,
      fechaCorte: value.fechaCorte,
      contrapartida: value.contrapartida!,
      saldoDeclarado: value.saldoDeclarado,
      justificacion: value.justificacion.trim(),
      cuentas: value.cuentas.length
        ? value.cuentas.map(c => ({ cuenta: c.cuenta!, importe: c.importe!, terceroNombre: c.terceroNombre.trim() || null }))
        : null,
    };
    this.saving.run(this.api.crearApertura(body, this.submission.keyFor(body)), () => {
      this.visible.set(false);
      this.submission.reset();
      this.toast.add({ severity: 'success', summary: this.ui.CREATED, life: 6000 });
      this.load();
    });
  }
}
