import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { switchMap } from 'rxjs';
import { DISPUTA_UI, DOCUMENTO_FACTURA_UI, PAGO_ESTADO_UI } from '@core/constants';
import { AdjuntoDocumento, EstadoDePago } from '@core/models';
import { FacturaProveedorService } from '@core/services';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { downloadBlob } from '@shared/utils/download-blob';
import { readBase64 } from '../archivo-utils';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

const MAX_SIZE = 2 * 1024 * 1024;
const TYPES: Record<string, string> = {
  pdf: 'application/pdf', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
};
const typeOf = (file: File): string | undefined => TYPES[file.name.split('.').pop()!.toLowerCase()];

/** What Finance says about paying the invoice, and the files that back it. */
@Component({
  selector: 'app-factura-documentos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, DecimalPipe, IsoDatePipe, FormsModule, ButtonModule, CheckboxModule, MessageModule, TagModule,
    RequiereDirective],
  template: `
    <section aria-labelledby="fp-pago">
      <h2 id="fp-pago">{{ pay.TITLE }}</h2>
      @if (payError()) { <p-message severity="warn" [text]="payError()!" role="alert" /> }
      @if (payment(); as p) {
        @if (!p.registrado) {
          <p class="muted">{{ pay.NOT_REGISTERED }}</p>
        } @else {
          <dl class="facts">
            <div><dt>{{ pay.STATE }}</dt><dd>{{ p.estado }}
              @if (p.bloqueo) { <p-tag severity="warn" [value]="pay.BLOCKED" /> <small class="block">{{ p.bloqueo }}</small> }
            </dd></div>
            <div><dt>{{ pay.TOTAL }}</dt><dd>{{ p.total | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            <div><dt>{{ pay.APPLIED }}</dt><dd>{{ p.aplicado | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            <div><dt>{{ pay.BALANCE }}</dt><dd><strong>{{ p.saldo | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></dd></div>
            @if (p.retenido) {
              <div><dt>{{ disputeUi.HELD }}</dt><dd><strong>{{ p.retenido | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
                <small class="block muted">{{ disputeUi.HELD_HINT }}</small></dd></div>
            }
            <div><dt>{{ pay.DUE }}</dt><dd>{{ p.vencimiento | isoDate }}
              @if (p.diasVencido > 0) { <p-tag severity="danger" [value]="pay.OVERDUE(p.diasVencido)" /> }
            </dd></div>
          </dl>
          @if (p.pagos.length) {
            <h3>{{ pay.PAYMENTS }}</h3>
            <ul>
              @for (paid of p.pagos; track paid.numero) {
                <li>{{ paid.numero }} · {{ paid.fecha | isoDate }} · {{ paid.formaPago }} · {{ paid.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</li>
              }
            </ul>
          }
        }
      }
      <p-button [label]="pay.QUERY" icon="pi pi-refresh" severity="secondary" [text]="true" size="small" [loading]="querying()" (onClick)="queryPayment()" />
    </section>

    <section aria-labelledby="fp-adjuntos">
      <h2 id="fp-adjuntos">{{ ui.TITLE }}</h2>
      @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
      @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
      <ul>
        @for (a of files(); track a.id) {
          <li>
            <span class="name">{{ a.nombre }}</span>
            @if (a.original) { <p-tag severity="info" [value]="ui.ORIGINAL" /> }
            <small class="muted">{{ a.tamano / 1024 | number: '1.0-0' }} KB · {{ a.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</small>
            <p-button icon="pi pi-download" [text]="true" [rounded]="true" [ariaLabel]="ui.DOWNLOAD(a.nombre)" (onClick)="download(a)" />
          </li>
        } @empty {
          <li class="muted">{{ ui.EMPTY }}</li>
        }
      </ul>
      <div class="upload" *appRequiere="'compras.factura.registrar'">
        <label class="file">{{ ui.FILE }}
          <input #picker type="file" accept=".pdf,.json,.png,.jpg,.jpeg" (change)="choose($event)" />
        </label>
        <label class="check"><p-checkbox [binary]="true" [(ngModel)]="original" /> {{ ui.MARK_ORIGINAL }}</label>
        <p-button [label]="ui.ADD" icon="pi pi-upload" severity="secondary" [outlined]="true" [loading]="saving()" [disabled]="!file()" (onClick)="upload()" />
      </div>
    </section>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 1rem; }
    h2 { margin: 0 0 0.35rem; }
    h3 { font-size: 1rem; margin: 0.5rem 0 0.25rem; }
    .facts { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); margin: 0; }
    .facts dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .facts dd { margin: 0; }
    ul { list-style: none; margin: 0 0 0.5rem; padding: 0; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    .name { overflow-wrap: anywhere; }
    .muted { color: var(--p-text-muted-color); }
    .block { display: block; }
    .upload { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; }
    .file { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
    .check { display: inline-flex; align-items: center; gap: 0.5rem; }
  `,
})
export class FacturaDocumentosComponent {
  private readonly api = inject(FacturaProveedorService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly picker = viewChild<ElementRef<HTMLInputElement>>('picker');

  readonly ui = DOCUMENTO_FACTURA_UI;
  readonly pay = PAGO_ESTADO_UI;
  readonly disputeUi = DISPUTA_UI;
  readonly invoiceId = input.required<number>();
  /** A new value asks Finance again. */
  readonly paymentVersion = input(0);

  readonly payment = signal<EstadoDePago | null>(null);
  readonly payError = signal<string | null>(null);
  readonly querying = signal(false);
  readonly files = signal<AdjuntoDocumento[]>([]);
  readonly file = signal<File | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  original = false;

  constructor() {
    effect(() => {
      const id = this.invoiceId();
      untracked(() => {
        this.queryPayment();
        this.api.adjuntos(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: files => this.files.set(files),
          error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
        });
      });
    });
    effect(() => {
      if (this.paymentVersion()) untracked(() => this.queryPayment());
    });
  }

  queryPayment(): void {
    this.querying.set(true);
    this.payError.set(null);
    this.api.estadoPago(this.invoiceId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: payment => {
        this.payment.set(payment);
        this.querying.set(false);
      },
      error: (err: UiError) => {
        this.payment.set(null);
        this.payError.set(err.status === 503 ? this.pay.UNAVAILABLE : serverDetail(err) || this.pay.LOAD_ERROR);
        this.querying.set(false);
      },
    });
  }

  choose(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    const valid = !!file && !!typeOf(file) && file.size > 0 && file.size <= MAX_SIZE;
    this.error.set(file && !valid ? this.ui.INVALID : null);
    this.notice.set(null);
    this.file.set(valid ? file : null);
  }

  upload(): void {
    const file = this.file();
    if (!file || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    readBase64(file, this.ui.READ_ERROR).pipe(
      switchMap(contenido => this.api.adjuntar(this.invoiceId(), {
        nombre: file.name.slice(-160), tipo: typeOf(file)!, contenido, original: this.original,
      })),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: files => {
        this.files.set(files);
        this.saving.set(false);
        this.file.set(null);
        this.original = false;
        const picker = this.picker()?.nativeElement;
        if (picker) picker.value = '';
        this.notice.set(this.ui.ADDED);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        this.error.set(serverDetail(err) || (err as { message?: string }).message || this.ui.ACTION_ERROR);
      },
    });
  }

  download(attachment: AdjuntoDocumento): void {
    this.api.descargarAdjunto(this.invoiceId(), attachment.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => downloadBlob(blob, attachment.nombre),
      error: () => this.error.set(this.ui.ACTION_ERROR),
    });
  }
}
