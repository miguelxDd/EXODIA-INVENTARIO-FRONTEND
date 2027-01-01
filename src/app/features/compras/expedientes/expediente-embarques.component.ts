import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { Observable } from 'rxjs';
import { COMPRAS_UI, EXPEDIENTE_UI } from '@core/constants';
import { Embarque, EmbarqueRequest, EstadoEmbarque, Expediente } from '@core/models';
import { ExpedienteImportacionService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, failureText, fromIsoDate, toIsoDate } from '../ordenes/orden-utils';

const STATES: EstadoEmbarque[] = ['PROGRAMADO', 'DESPACHADO', 'EN_TRANSITO', 'ARRIBADO', 'EN_ADUANA', 'LIBERADO', 'ENTREGADO'];

/** States only move forward and may be skipped; cancelling is only possible before dispatch. */
export const nextStates = (current: EstadoEmbarque): EstadoEmbarque[] => {
  const at = STATES.indexOf(current);
  if (at < 0) return [];
  return [...STATES.slice(at), ...(current === 'PROGRAMADO' ? ['CANCELADO' as const] : [])];
};

@Component({
  selector: 'app-expediente-embarques',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, IsoDatePipe, ReactiveFormsModule, ButtonModule, DatePickerModule, DialogModule, InputNumberModule,
    InputTextModule, MessageModule, SelectModule, TagModule, TextareaModule, FormFieldComponent, ProductoLabelComponent],
  template: `
    <header>
      <h2>{{ ui.SHIPMENTS }}</h2>
      @if (editable()) { <p-button [label]="s.NEW" icon="pi pi-plus" size="small" (onClick)="openEditor(null)" /> }
    </header>
    @for (shipment of file().embarques; track shipment.id) {
      <article [attr.aria-label]="s.TITLE(shipment.numero)">
        <header>
          <strong>{{ s.TITLE(shipment.numero) }}</strong>
          <p-tag [value]="s.STATES[shipment.estado]" severity="info" />
          <p-tag [value]="s.OWNER[shipment.propiedad]" severity="secondary" />
          @if (shipment.enTransitoBajoControl) { <p-tag [value]="s.UNDER_CONTROL" severity="warn" /> }
          @if (editable() && shipment.estado === 'PROGRAMADO') {
            <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" [ariaLabel]="s.EDIT_ARIA(shipment.numero)"
              (onClick)="openEditor(shipment)" />
          }
          @if (editable() && shipment.estado !== 'ENTREGADO' && shipment.estado !== 'CANCELADO') {
            <p-button [label]="s.ADVANCE" size="small" severity="secondary" [ariaLabel]="s.ADVANCE_ARIA(shipment.numero)"
              (onClick)="openAdvance(shipment)" />
          }
        </header>
        <p class="muted">
          @if (shipment.transportista) { {{ shipment.transportista }} · }
          @if (shipment.documentoTransporte) { {{ shipment.documentoTransporte }} · }
          @if (shipment.contenedor) { {{ shipment.contenedor }} · }
          {{ s.DEPARTURE }}: {{ shipment.salidaEstimada ? (shipment.salidaEstimada | isoDate) : '—' }} ·
          {{ s.ARRIVAL }}: {{ shipment.arriboEstimado ? (shipment.arriboEstimado | isoDate) : '—' }}
          @if (shipment.fechaControl) { · {{ s.CONTROL }} {{ shipment.fechaControl | isoDate }} }
        </p>
        <ul class="lines">
          @for (line of shipment.lineas; track line.lineaOrdenId) {
            <li><app-producto-label [id]="productOf(line.lineaOrdenId)" /> · {{ orderNumber(line.ordenId) }} ·
              {{ line.cantidadBase | number: '1.0-6' }}</li>
          }
        </ul>
        <ol class="timeline">
          @for (event of shipment.eventos; track $index) {
            <li><strong>{{ s.STATES[event.estado] }}</strong> {{ event.fecha | isoDate }}
              @if (event.nota) { <span class="muted">— {{ event.nota }}</span> }</li>
          }
        </ol>
      </article>
    } @empty {
      <p class="muted">{{ s.EMPTY }}</p>
    }

    <p-dialog [header]="edited() ? s.EDIT : s.NEW" [visible]="editing()" (visibleChange)="editing.set($event)" [modal]="true"
      [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (error()) { <p-message severity="error" role="alert" [text]="error()!" /> }
        <div class="form-grid form-grid--2">
          <app-form-field [label]="s.CARRIER" for="em-transportista" [error]="errors.of('transportista')">
            <input pInputText id="em-transportista" formControlName="transportista" maxlength="250" />
          </app-form-field>
          <app-form-field [label]="s.DOCUMENT" for="em-documento" [error]="errors.of('documentoTransporte')">
            <input pInputText id="em-documento" formControlName="documentoTransporte" maxlength="60" />
          </app-form-field>
          <app-form-field [label]="s.CONTAINER" for="em-contenedor" [error]="errors.of('contenedor')">
            <input pInputText id="em-contenedor" formControlName="contenedor" maxlength="120" />
          </app-form-field>
          <app-form-field [label]="s.DEPARTURE" for="em-salida" [error]="errors.of('salidaEstimada')">
            <p-datepicker inputId="em-salida" formControlName="salidaEstimada" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="s.ARRIVAL" for="em-arribo" [error]="errors.of('arriboEstimado')">
            <p-datepicker inputId="em-arribo" formControlName="arriboEstimado" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
          </app-form-field>
        </div>
        <h3>{{ s.QUANTITY }}</h3>
        @if (linesError(); as message) { <small class="field-error" role="alert">{{ message }}</small> }
        <div formArrayName="lineas">
          @for (line of lineRows(); track line.lineaOrdenId; let i = $index) {
            <div class="line">
              <label [for]="'em-cant-' + i"><app-producto-label [id]="line.productoId" /> · {{ line.orden }}
                <span class="muted">({{ line.pending | number: '1.0-6' }} / {{ line.ordered | number: '1.0-6' }})</span></label>
              <p-inputNumber [inputId]="'em-cant-' + i" [formControlName]="i" [min]="0" [maxFractionDigits]="6" />
            </div>
          }
        </div>
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="editing.set(false)" />
        <p-button [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>

    <p-dialog [header]="s.ADVANCE" [visible]="advancing() !== null" (visibleChange)="advancing.set(null)" [modal]="true"
      [draggable]="false" styleClass="dialog-sm">
      <form [formGroup]="advanceForm" (ngSubmit)="advance()" novalidate>
        @if (error()) { <p-message severity="error" role="alert" [text]="error()!" /> }
        <app-form-field [label]="s.NEW_STATE" for="av-estado" [error]="advanceErrors.of('estado')">
          <p-select inputId="av-estado" formControlName="estado" [options]="stateOptions()" optionLabel="label" optionValue="value"
            appendTo="body" />
        </app-form-field>
        <app-form-field [label]="s.DATE" for="av-fecha" [control]="advanceForm.controls.fecha" [error]="advanceErrors.of('fecha')"
          [messages]="{ required: ui.REQUIRED }">
          <p-datepicker inputId="av-fecha" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true" [maxDate]="today"
            appendTo="body" />
        </app-form-field>
        <app-form-field [label]="s.NOTE" for="av-nota" [hint]="s.NOTE_HINT" [error]="advanceErrors.of('nota')">
          <textarea pTextarea id="av-nota" rows="2" formControlName="nota" maxlength="500"></textarea>
        </app-form-field>
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="advancing.set(null)" />
        <p-button [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="advance()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    h2 { font-size: 1.15rem; margin: 0; flex: 1; }
    h3 { font-size: 1rem; }
    article { border-top: 1px solid var(--p-content-border-color); padding: 0.75rem 0; }
    .lines, .timeline { margin: 0.5rem 0; padding-left: 1.25rem; }
    .line { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class ExpedienteEmbarquesComponent {
  private readonly api = inject(ExpedienteImportacionService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submission = new IdempotentSubmission();

  readonly file = input.required<Expediente>();
  readonly editable = input(false);
  readonly changed = output<{ file: Expediente; notice: string }>();

  readonly ui = EXPEDIENTE_UI;
  readonly s = EXPEDIENTE_UI.SHIPMENT;
  readonly common = COMPRAS_UI.COMMON;
  readonly today = new Date();

  readonly form = new FormGroup({
    transportista: new FormControl('', { nonNullable: true }),
    documentoTransporte: new FormControl('', { nonNullable: true }),
    contenedor: new FormControl('', { nonNullable: true }),
    salidaEstimada: new FormControl<Date | null>(null),
    arriboEstimado: new FormControl<Date | null>(null),
    lineas: new FormArray<FormControl<number | null>>([]),
  });
  readonly errors = serverFieldErrors([this.form]);
  readonly advanceForm = new FormGroup({
    estado: new FormControl<EstadoEmbarque>('PROGRAMADO', { nonNullable: true }),
    fecha: new FormControl<Date | null>(null, Validators.required),
    nota: new FormControl('', { nonNullable: true }),
  });
  readonly advanceErrors = serverFieldErrors([this.advanceForm]);

  readonly editing = signal(false);
  readonly edited = signal<Embarque | null>(null);
  readonly advancing = signal<Embarque | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  private readonly noLines = signal(false);
  readonly lineRows = signal<{ ordenId: number; lineaOrdenId: number; productoId: number; orden: string;
    pending: number; ordered: number }[]>([]);
  readonly linesError = computed(() => this.noLines() ? this.s.LINES_REQUIRED : this.errors.of('lineas'));
  readonly stateOptions = computed(() => {
    const shipment = this.advancing();
    return shipment ? nextStates(shipment.estado)
      .map(value => ({ value, label: value === shipment.estado ? this.s.INCIDENT : this.s.STATES[value] })) : [];
  });

  productOf(lineId: number): number {
    return this.file().ordenes.flatMap(o => o.lineas).find(l => l.id === lineId)!.productoId;
  }

  orderNumber(orderId: number): string {
    return this.file().ordenes.find(o => o.id === orderId)?.numero ?? '';
  }

  openEditor(shipment: Embarque | null): void {
    this.error.set(null);
    this.errors.clear();
    this.noLines.set(false);
    this.edited.set(shipment);
    const mine = new Map((shipment?.lineas ?? []).map(l => [l.lineaOrdenId, l.cantidadBase]));
    const rows = this.file().ordenes.flatMap(o => o.lineas.map(l => ({
      ordenId: o.id, lineaOrdenId: l.id, productoId: l.productoId, orden: o.numero,
      pending: l.cantidadBase - l.embarcadaBase + (mine.get(l.id) ?? 0), ordered: l.cantidadBase,
    })));
    this.lineRows.set(rows);
    this.form.controls.lineas.clear();
    rows.forEach(r => this.form.controls.lineas.push(new FormControl<number | null>(mine.get(r.lineaOrdenId) ?? null)));
    this.form.patchValue({
      transportista: shipment?.transportista ?? '', documentoTransporte: shipment?.documentoTransporte ?? '',
      contenedor: shipment?.contenedor ?? '',
      salidaEstimada: shipment?.salidaEstimada ? fromIsoDate(shipment.salidaEstimada) : null,
      arriboEstimado: shipment?.arriboEstimado ? fromIsoDate(shipment.arriboEstimado) : null,
    });
    this.editing.set(true);
  }

  request(): EmbarqueRequest {
    const v = this.form.getRawValue();
    const request: EmbarqueRequest = {
      lineas: this.lineRows().map((row, i) => ({ ordenId: row.ordenId, lineaOrdenId: row.lineaOrdenId, cantidadBase: v.lineas[i]! }))
        .filter(l => l.cantidadBase > 0),
    };
    for (const name of ['transportista', 'documentoTransporte', 'contenedor'] as const) {
      if (v[name].trim()) request[name] = v[name].trim();
    }
    if (v.salidaEstimada) request.salidaEstimada = toIsoDate(v.salidaEstimada);
    if (v.arriboEstimado) request.arriboEstimado = toIsoDate(v.arriboEstimado);
    return request;
  }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.errors.clear();
    const request = this.request();
    this.noLines.set(!request.lineas.length);
    if (!request.lineas.length) return;
    const shipment = this.edited();
    const command = shipment
      ? this.api.actualizarEmbarque(this.file().id, shipment.id, { ...request, version: shipment.version })
      : this.api.crearEmbarque(this.file().id, request, this.submission.keyFor({ file: this.file().id, request }));
    this.run(command, this.errors, this.s.SAVED, () => this.editing.set(false));
  }

  openAdvance(shipment: Embarque): void {
    this.error.set(null);
    this.advanceErrors.clear();
    const options = nextStates(shipment.estado);
    this.advanceForm.reset({ estado: options[1] ?? shipment.estado, fecha: new Date(), nota: '' });
    this.advancing.set(shipment);
  }

  advance(): void {
    const shipment = this.advancing();
    if (!shipment || this.saving()) return;
    this.error.set(null);
    this.advanceErrors.clear();
    this.advanceForm.markAllAsTouched();
    if (this.advanceForm.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const v = this.advanceForm.getRawValue();
    this.run(this.api.avanzarEmbarque(this.file().id, shipment.id, {
      version: shipment.version, estado: v.estado, fecha: toIsoDate(v.fecha!), ...(v.nota.trim() ? { nota: v.nota.trim() } : {}),
    }), this.advanceErrors, this.s.ADVANCED, () => this.advancing.set(null));
  }

  private run(command: Observable<Expediente>, errors: ReturnType<typeof serverFieldErrors>, notice: string, close: () => void): void {
    this.saving.set(true);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: file => {
        this.saving.set(false);
        close();
        this.changed.emit({ file, notice });
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (errors.show(err)) focusFirstError(this.injector);
        else this.error.set(failureText(err, this.ui.SAVE_ERROR));
      },
    });
  }
}
