import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Subscription } from 'rxjs';
import { COMPRAS_UI, EXPEDIENTE_UI } from '@core/constants';
import { Expediente, ExpedienteRequest, Incoterm, ModalidadTransporte } from '@core/models';
import { ExpedienteImportacionService, OrdenCompraService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UiError, failureText } from '../ordenes/orden-utils';

const INCOTERMS: Incoterm[] = ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];
const ELIGIBLE = ['APROBADA', 'PARCIAL', 'RECIBIDA', 'CERRADA'];
const money = new CurrencyPipe('en-US');

@Component({
  selector: 'app-expediente-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, MultiSelectModule, SelectModule,
    TextareaModule, FormFieldComponent, TerceroPickerComponent],
  template: `
    <p-dialog [header]="file() ? ui.EDIT : ui.NEW" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (error()) { <p-message severity="error" role="alert" [text]="error()!" /> }
        <div class="form-grid form-grid--2">
          <app-form-field [label]="ui.SUPPLIER" for="ex-proveedor" [control]="form.controls.proveedorId"
            [error]="errors.of('proveedorId')" [messages]="{ required: ui.REQUIRED }">
            <app-tercero-picker inputId="ex-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
          </app-form-field>
          <app-form-field [label]="ui.INCOTERM" for="ex-incoterm" [control]="form.controls.incoterm"
            [error]="errors.of('incoterm')" [messages]="{ required: ui.REQUIRED }">
            <p-select inputId="ex-incoterm" formControlName="incoterm" [options]="incoterms" appendTo="body" />
          </app-form-field>
          <app-form-field class="wide" [label]="ui.ORDERS" for="ex-ordenes" [control]="form.controls.ordenIds"
            [hint]="form.controls.proveedorId.value === null ? ui.NO_ORDERS : ui.ORDERS_HINT" [error]="errors.of('ordenIds')"
            [messages]="{ required: ui.REQUIRED }">
            <p-multiSelect inputId="ex-ordenes" formControlName="ordenIds" [options]="orders()" optionLabel="label" optionValue="id"
              [filter]="true" filterBy="label" display="chip" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.PLACE" for="ex-lugar" [error]="errors.of('incotermLugar')">
            <input pInputText id="ex-lugar" formControlName="incotermLugar" maxlength="120" />
          </app-form-field>
          <app-form-field [label]="ui.COUNTRY" for="ex-pais" [error]="errors.of('paisOrigen')">
            <input pInputText id="ex-pais" formControlName="paisOrigen" maxlength="60" />
          </app-form-field>
          <app-form-field [label]="ui.MODE" for="ex-modalidad" [error]="errors.of('modalidad')">
            <p-select inputId="ex-modalidad" formControlName="modalidad" [options]="modes" optionLabel="label" optionValue="value"
              [showClear]="true" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.AGENT" for="ex-agente" [error]="errors.of('agenteAduanal')">
            <input pInputText id="ex-agente" formControlName="agenteAduanal" maxlength="250" />
          </app-form-field>
          <app-form-field class="wide" [label]="ui.NOTES" for="ex-notas" [error]="errors.of('observaciones')">
            <textarea pTextarea id="ex-notas" rows="2" formControlName="observaciones" maxlength="500"></textarea>
          </app-form-field>
        </div>
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.wide { grid-column: 1 / -1; }`,
})
export class ExpedienteDialogComponent implements OnInit {
  private readonly api = inject(ExpedienteImportacionService);
  private readonly orderApi = inject(OrdenCompraService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submission = new IdempotentSubmission();

  readonly visible = model(true);
  readonly file = input<Expediente | null>(null);
  readonly saved = output<Expediente>();

  readonly ui = EXPEDIENTE_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly incoterms = INCOTERMS;
  readonly modes = (Object.keys(EXPEDIENTE_UI.MODES) as ModalidadTransporte[])
    .map(value => ({ value, label: EXPEDIENTE_UI.MODES[value] }));

  readonly form = new FormGroup({
    proveedorId: new FormControl<number | null>(null, Validators.required),
    incoterm: new FormControl<Incoterm | null>(null, Validators.required),
    ordenIds: new FormControl<number[]>([], { nonNullable: true, validators: Validators.required }),
    incotermLugar: new FormControl('', { nonNullable: true }),
    paisOrigen: new FormControl('', { nonNullable: true }),
    modalidad: new FormControl<ModalidadTransporte | null>(null),
    agenteAduanal: new FormControl('', { nonNullable: true }),
    observaciones: new FormControl('', { nonNullable: true }),
  });
  readonly errors = serverFieldErrors([this.form]);
  readonly orders = signal<{ id: number; label: string }[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  private reading?: Subscription;

  ngOnInit(): void {
    this.form.controls.proveedorId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.form.controls.ordenIds.setValue([]);
      this.loadOrders(id);
    });
    const file = this.file();
    if (!file) return;
    this.form.patchValue({
      proveedorId: file.proveedorId, incoterm: file.incoterm, incotermLugar: file.incotermLugar ?? '',
      paisOrigen: file.paisOrigen ?? '', modalidad: file.modalidad, agenteAduanal: file.agenteAduanal ?? '',
      observaciones: file.observaciones ?? '',
    }, { emitEvent: false });
    this.form.controls.ordenIds.setValue(file.ordenes.map(o => o.id));
    this.loadOrders(file.proveedorId);
  }

  private loadOrders(supplierId: number | null): void {
    this.reading?.unsubscribe();
    const own = (this.file()?.proveedorId === supplierId ? this.file()!.ordenes : [])
      .map(o => ({ id: o.id, label: this.label(o.numero, o.total) }));
    this.orders.set(own);
    if (supplierId === null) return;
    this.reading = this.orderApi.listar({ proveedorId: supplierId, tamano: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => this.orders.set([...own, ...page.contenido
        .filter(o => ELIGIBLE.includes(o.estado) && !own.some(x => x.id === o.id))
        .map(o => ({ id: o.id, label: this.label(o.numero, o.total) }))]),
      error: (err: UiError) => this.error.set(failureText(err, this.ui.LOAD_ERROR)),
    });
  }

  private label(number: string, total: number): string {
    return `${number} · ${money.transform(total, 'USD')}`;
  }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    const request: ExpedienteRequest = { proveedorId: v.proveedorId!, incoterm: v.incoterm!, ordenIds: v.ordenIds };
    for (const name of ['incotermLugar', 'paisOrigen', 'agenteAduanal', 'observaciones'] as const) {
      if (v[name].trim()) request[name] = v[name].trim();
    }
    if (v.modalidad) request.modalidad = v.modalidad;
    const file = this.file();
    this.saving.set(true);
    const command = file ? this.api.actualizar(file.id, { ...request, version: file.version })
      : this.api.crear(request, this.submission.keyFor(request));
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.saving.set(false);
        this.saved.emit(saved);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (this.errors.show(err)) focusFirstError(this.injector);
        else this.error.set(failureText(err, this.ui.SAVE_ERROR));
      },
    });
  }
}
