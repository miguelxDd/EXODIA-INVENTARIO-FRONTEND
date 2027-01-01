import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { VENTAS_DEVOLUCION_UI, VENTAS_UI } from '@core/constants';
import { DevolucionVenta, PersonaAnulacion, Venta } from '@core/models';
import { VentaService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { Observable, Subscription } from 'rxjs';
import { PERSON_FIELDS, PersonaAnulacionFieldsComponent, completePerson, emptyPerson } from './persona-anulacion-fields.component';
import { FORM_UI } from '@core/constants/form.constants';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { command } from '@shared/utils/resource';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { secondSignatureText } from '@core/utils/second-signature';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';
import { UiError, longDateTime, serverDetail } from './venta-utils';

/** Devolución de mercadería entregada sin documento válido, y cierre de la venta. */
@Component({
  selector: 'app-venta-devolucion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [ApprovalNoteComponent, ButtonModule, ConfirmDialogModule, DialogModule, InputNumberModule, MessageModule, TagModule, TextareaModule,
    FormsModule, RouterLink, DecimalPipe, ProductoLabelComponent, PersonaAnulacionFieldsComponent,
    RequiereDirective, RequiereDeshabilitarDirective, FormFieldComponent],
  template: `
    <p-confirmDialog />
    @if (loadError()) {
      <div class="row" role="alert">
        <p-message severity="warn" [text]="loadError()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    }
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }

    @if (rows().length || canRequest() || canClose()) {
      <section class="surface-panel" [attr.aria-label]="ui.TITLE">
      <h2>{{ ui.TITLE }}</h2>
      @if (canRequest()) {
        <p class="muted">{{ withoutDocument() ? intro() : ui.INTRO_ACCEPTED }}</p>
        <div><p-button *appRequiere="'ventas.devolucion.solicitar'" [label]="ui.REQUEST" icon="pi pi-replay" severity="secondary"
          [outlined]="true" (onClick)="openRequest()" /></div>
      }
      @for (row of rows(); track row.id) {
        <article class="card">
          <p class="row">
            <strong>{{ row.numero }}</strong>
            <p-tag [value]="row.label" [severity]="row.severity" />
            <span class="muted">{{ row.date }}</span>
          </p>
          <p class="flat">{{ row.motivo }}</p>
          <app-approval-note [note]="row.notaAprobacion" />
          <ul>
            @for (line of row.lineas; track line.lineaId) {
              <li>{{ line.cantidad | number:'1.0-4' }} × <app-producto-label [id]="line.productoId" /></li>
            }
          </ul>
          @if (row.estado === 'APROBADA') {
            <p-message severity="info" [text]="ui.RECEIVE_HINT(sale().numero)" />
            <a class="link" routerLink="/operaciones/recepciones">{{ ui.GO_RECEPTIONS }}</a>
          }
          @if (row.effect) { <small class="muted">{{ row.effect }}</small> }
          @if (row.adjust) { <p-message severity="warn" [text]="ui.EFFECT_PENDING" /> }
          @if (row.estado === 'RECIBIDA' && !row.recepcionConfirmada) { <small class="muted" role="status">{{ ui.CONFIRMING }}</small> }
          <div class="row">
            @if (row.estado === 'SOLICITADA') {
              <p-button appRequiereDeshabilitar="ventas.devolucion.aprobar" [label]="ui.APPROVE" icon="pi pi-check"
                [disabled]="sending()" (onClick)="ask(row, 'aprobar')" />
              <p-button *appRequiere="'ventas.devolucion.aprobar'" [label]="ui.REJECT" icon="pi pi-times" severity="secondary"
                [outlined]="true" [disabled]="sending()" (onClick)="ask(row, 'rechazar')" />
            }
            @if (row.adjust) {
              <p-button appRequiereDeshabilitar="ventas.fiscal.corregir" [label]="ui.RESOLVE" icon="pi pi-file-edit" [disabled]="sending()"
                (onClick)="resolve(row)" />
            }
            @if (row.estado === 'SOLICITADA' || row.estado === 'APROBADA') {
              <p-button *appRequiere="'ventas.devolucion.solicitar'" [label]="ui.VOID" severity="secondary" [text]="true"
                [disabled]="sending()" (onClick)="ask(row, 'anular')" />
            }
          </div>
        </article>
      }
      @if (partial()) { <p-message severity="info" [text]="ui.PARTIAL_NEXT" /> }
      @if (canClose()) {
        <p class="muted">{{ ui.CLOSE_HINT }}</p>
        <div><p-button appRequiereDeshabilitar="ventas.fiscal.cerrar_sin_dte" [label]="ui.CLOSE" icon="pi pi-lock"
          [disabled]="sending()" (onClick)="openClose()" /></div>
      }
      </section>
    }

    <p-dialog [header]="ui.DIALOG(sale().numero)" [(visible)]="requesting" [modal]="true" styleClass="dialog-md">
      <div class="stack">
        <p class="muted">{{ ui.DIALOG_HINT }}</p>
        @if (requestSave.error()) { <p-message severity="error" [text]="requestSave.error()!" role="alert" /> }
        @for (line of draft(); track line.lineaId; let i = $index) {
          <div class="field">
            <label [for]="'dv-cantidad-' + i"><app-producto-label [id]="line.productoId" /></label>
            <span class="muted">{{ ui.HELD }}: {{ line.max | number:'1.0-4' }}</span>
            <p-inputNumber [inputId]="'dv-cantidad-' + i" [min]="0" [max]="line.max" [maxFractionDigits]="4" locale="en-US"
              [ariaLabel]="ui.QUANTITY" [ngModel]="line.cantidad"
              (ngModelChange)="quantity(i, $event)" />
          </div>
        }
        <app-form-field [label]="ui.REASON" for="dv-motivo" [error]="reasonError(requestSave)">
          <textarea pTextarea id="dv-motivo" rows="2" maxlength="500" [ngModel]="reason()" (ngModelChange)="edit($event)"></textarea>
        </app-form-field>
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="requesting.set(false)" />
        <p-button type="button" [label]="ui.SEND" icon="pi pi-send" [loading]="requestSave.busy()" (onClick)="send()" />
      </ng-template>
    </p-dialog>

    @if (resolving(); as target) {
      <p-dialog [header]="ui.RESOLVE_TITLE(target.numero)" [visible]="true" (visibleChange)="resolving.set(null)" [modal]="true" styleClass="dialog-md">
        <div class="stack">
          <p class="muted">{{ ui.RESOLVE_HINT }}</p>
          @if (resolveSave.error()) { <p-message severity="error" [text]="resolveSave.error()!" role="alert" /> }
          <app-persona-anulacion-fields prefix="dv-responsable" path="responsable" [heading]="ui.RESPONSIBLE" [person]="responsible()"
            (personChange)="person(responsible, $event)" [tried]="tried()" [serverError]="resolveSave.of" />
          <app-persona-anulacion-fields prefix="dv-solicitante" path="solicitante" [heading]="ui.APPLICANT" [person]="applicant()"
            (personChange)="person(applicant, $event)" [tried]="tried()" [serverError]="resolveSave.of" />
        </div>
        <ng-template #footer>
          <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="resolving.set(null)" />
          <p-button type="button" [label]="ui.RESOLVE" [loading]="resolveSave.busy()" (onClick)="submitResolution()" />
        </ng-template>
      </p-dialog>
    }

    <p-dialog [header]="ui.CLOSE" [(visible)]="closing" [modal]="true" styleClass="dialog-sm">
      <div class="stack">
        <p class="muted">{{ ui.CLOSE_HINT }}</p>
        @if (closeSave.error()) { <p-message severity="error" [text]="closeSave.error()!" role="alert" /> }
        <app-form-field [label]="ui.CLOSE_REASON" for="dv-cierre" [error]="reasonError(closeSave)">
          <textarea pTextarea id="dv-cierre" rows="2" maxlength="500" [ngModel]="reason()" (ngModelChange)="edit($event)"></textarea>
        </app-form-field>
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="closing.set(false)" />
        <p-button type="button" [label]="ui.CLOSE" icon="pi pi-lock" [loading]="closeSave.busy()"
          (onClick)="close()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 0.75rem; }
    section { display: flex; flex-direction: column; gap: 0.75rem; }
    h2 { margin: 0; font-size: 1.15rem; }
    ul { margin: 0; padding-left: 1.25rem; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin: 0; }
    .card { display: flex; flex-direction: column; gap: 0.5rem; border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
    .muted { color: var(--p-text-muted-color); margin: 0; }
    .flat { margin: 0; }
    .link { color: var(--p-primary-color); }
  `,
})
export class VentaDevolucionComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);
  private readonly confirm = inject(ConfirmationService);
  private readonly injector = inject(Injector);

  readonly sale = input.required<Venta>();
  /** La venta cambió: hay que volver a leerla. */
  readonly stale = output<void>();
  readonly closed = output<Venta>();

  readonly ui = VENTAS_DEVOLUCION_UI;
  readonly intro = secondSignatureText(this.ui.INTRO, this.ui.INTRO_EXEMPT);
  readonly common = VENTAS_UI.COMMON;
  readonly returns = signal<readonly DevolucionVenta[]>([]);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly sending = signal(false);
  readonly requestSave = command(['motivo']);
  readonly closeSave = command(['motivo']);
  readonly resolveSave = command(PERSON_FIELDS);
  readonly tried = signal(false);
  readonly requesting = signal(false);
  readonly closing = signal(false);
  readonly reason = signal('');
  readonly resolving = signal<{ id: number; numero: string } | null>(null);
  readonly responsible = signal<PersonaAnulacion>(emptyPerson());
  readonly applicant = signal<PersonaAnulacion>(emptyPerson());
  readonly peopleReady = computed(() => completePerson(this.responsible()) && completePerson(this.applicant()));
  readonly draft = signal<readonly { lineaId: number; productoId: number; max: number; cantidad: number }[]>([]);
  private key = '';
  private request?: Subscription;

  readonly withoutDocument = computed(() => {
    const { estado, estadoDte } = this.sale();
    return estado === 'DESPACHADA' && (!estadoDte || estadoDte === 'RECHAZADO' || estadoDte === 'INVALIDADO')
      || estado === 'FACTURADA' && estadoDte === 'INVALIDADO';
  });
  private readonly held = computed(() => this.sale().lineas
    .map(line => ({ lineaId: line.id, productoId: line.productoId, max: round(line.cantidad - (line.cantidadDevuelta ?? 0)) }))
    .filter(line => line.max > 0));
  private readonly ongoing = computed(() => this.returns().some(r =>
    r.estado === 'SOLICITADA' || r.estado === 'APROBADA' || (r.estado === 'RECIBIDA' && !r.recepcionConfirmada)));
  private readonly accepted = computed(() => this.sale().estado === 'FACTURADA' && this.sale().estadoDte === 'TRANSMITIDO');
  readonly canRequest = computed(() => (this.withoutDocument() || this.accepted()) && this.held().length > 0 && !this.ongoing());
  readonly canClose = computed(() => this.withoutDocument() && this.held().length === 0 && !this.ongoing());
  readonly partial = computed(() => this.withoutDocument() && !this.ongoing() && this.held().length > 0
    && this.sale().lineas.some(line => (line.cantidadDevuelta ?? 0) > 0));
  readonly requestReady = computed(() => this.reason().trim().length > 0 && this.draft().some(l => l.cantidad > 0));
  readonly rows = computed(() => {
    const products = new Map(this.sale().lineas.map(line => [line.id, line.productoId]));
    return this.returns().map(r => ({
      ...r,
      label: VENTAS_DEVOLUCION_UI.STATES[r.estado],
      severity: VENTAS_DEVOLUCION_UI.SEVERITY[r.estado],
      date: longDateTime(r.creadoEn),
      effect: r.efectoFiscal ? VENTAS_DEVOLUCION_UI.EFFECTS[r.efectoFiscal] : '',
      adjust: !!r.efectoPendiente && r.estado === 'RECIBIDA' && r.recepcionConfirmada,
      lineas: r.lineas.map(l => ({ ...l, productoId: products.get(l.lineaId)! })),
    }));
  });

  constructor() {
    effect(() => {
      this.sale();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loadError.set(null);
    this.request = this.ventas.devoluciones(this.sale().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: returns => this.returns.set(returns),
      error: (err: UiError) => this.loadError.set(this.message(err, this.ui.LOAD_ERROR)),
    });
  }

  openRequest(): void {
    this.draft.set(this.held().map(line => ({ ...line, cantidad: 0 })));
    this.reason.set('');
    this.tried.set(false);
    this.requestSave.reset();
    this.key = crypto.randomUUID();
    this.requesting.set(true);
  }

  quantity(index: number, value: number | null): void {
    this.key = crypto.randomUUID();
    this.draft.update(lines => lines.map((line, i) => i === index ? { ...line, cantidad: value ?? 0 } : line));
  }

  edit(reason: string): void {
    this.reason.set(reason);
    this.requestSave.reset();
    this.closeSave.reset();
  }

  reasonError(action: ReturnType<typeof command>): string | null {
    return this.tried() && !this.reason().trim() ? FORM_UI.ERRORS.REQUIRED : action.of('motivo');
  }

  send(): void {
    if (this.requestSave.busy()) return;
    if (!this.requestReady()) {
      this.tried.set(true);
      if (!this.reason().trim()) focusFirstError(this.injector);
      else this.requestSave.error.set(this.ui.NO_QUANTITY);
      return;
    }
    const lines = this.draft().filter(l => l.cantidad > 0).map(({ lineaId, cantidad }) => ({ lineaId, cantidad }));
    this.requestSave.run(this.ventas.pedirDevolucion(this.sale().id, this.reason().trim(), lines, this.key), () => {
      this.requesting.set(false);
      this.load();
    });
  }

  ask(row: { id: number; numero: string }, action: 'aprobar' | 'rechazar' | 'anular'): void {
    const texts = {
      aprobar: { label: this.ui.APPROVE, message: this.ui.APPROVE_CONFIRM(row.numero) },
      rechazar: { label: this.ui.REJECT, message: this.ui.REJECT_CONFIRM(row.numero) },
      anular: { label: this.ui.VOID, message: this.ui.VOID_CONFIRM(row.numero) },
    }[action];
    this.confirm.confirm({
      header: this.sale().numero,
      message: texts.message,
      icon: 'pi pi-question-circle',
      acceptLabel: texts.label,
      rejectLabel: this.common.CANCEL,
      accept: () => this.run(this.ventas.resolverDevolucion(this.sale().id, row.id, action)),
    });
  }

  // A factura is invalidated or replaced, which Hacienda only accepts with both people.
  resolve(row: { id: number; numero: string }): void {
    if (this.sale().tipoDocumento === '01') {
      this.responsible.set(emptyPerson());
      this.applicant.set(emptyPerson());
      this.tried.set(false);
      this.resolveSave.reset();
      this.resolving.set(row);
      return;
    }
    this.confirm.confirm({
      header: this.sale().numero,
      message: this.ui.RESOLVE_CONFIRM(row.numero),
      icon: 'pi pi-question-circle',
      acceptLabel: this.ui.RESOLVE,
      rejectLabel: this.common.CANCEL,
      accept: () => this.adjust(row.id),
    });
  }

  person(target: typeof this.responsible, value: PersonaAnulacion): void {
    target.set(value);
    this.resolveSave.reset();
  }

  submitResolution(): void {
    const target = this.resolving();
    if (!target) return;
    if (!this.peopleReady()) {
      this.tried.set(true);
      focusFirstError(this.injector);
      return;
    }
    const people = { responsable: this.responsible(), solicitante: this.applicant() };
    this.resolveSave.run(this.ventas.ajustarDocumento(this.sale().id, target.id, people), () => {
      this.resolving.set(null);
      this.stale.emit();
      this.load();
    }, () => this.load());
  }

  private adjust(returnId: number): void {
    this.sending.set(true);
    this.error.set(null);
    this.ventas.ajustarDocumento(this.sale().id, returnId, undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.sending.set(false);
        this.stale.emit();
        this.load();
      },
      error: (err: UiError) => {
        this.sending.set(false);
        this.error.set(this.message(err, this.ui.ERROR));
        this.load();
      },
    });
  }

  openClose(): void {
    this.reason.set('');
    this.tried.set(false);
    this.closeSave.reset();
    this.closing.set(true);
  }

  close(): void {
    if (this.closeSave.busy()) return;
    if (!this.reason().trim()) {
      this.tried.set(true);
      focusFirstError(this.injector);
      return;
    }
    this.closeSave.run(this.ventas.cerrarSinDocumento(this.sale().id, this.reason().trim()), sale => {
      this.closing.set(false);
      this.closed.emit(sale);
    }, () => this.stale.emit());
  }

  private run(command: Observable<unknown>): void {
    this.sending.set(true);
    this.error.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.sending.set(false);
        this.load();
      },
      error: (err: UiError) => {
        this.sending.set(false);
        this.error.set(this.message(err, this.ui.ERROR));
        this.load();
      },
    });
  }

  private message(err: UiError, fallback: string): string {
    if (err.status === 403) return forbiddenText(err, this.common.FORBIDDEN_HINT);
    return serverDetail(err) || (err.userMessage ?? fallback);
  }
}

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}
