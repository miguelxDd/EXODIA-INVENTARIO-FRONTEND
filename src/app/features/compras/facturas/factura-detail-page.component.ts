import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { Observable } from 'rxjs';
import { ACEPTAR_UI, COMPRAS_UI, FACTURA_SEVERITY, FACTURA_UI, FISCAL_SEVERITY, FISCAL_UI, LINEA_UI, EMISION_DTE_UI, NOTA_UI, PAGO_ESTADO_UI } from '@core/constants';
import { Factura } from '@core/models';
import { FacturaProveedorService, OrdenCompraService, ProductoService, SessionService } from '@core/services';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { readApiError } from '@core/utils/api-error';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { Acceptance, FacturaAceptarDialogComponent } from './factura-aceptar-dialog.component';
import { FacturaFiscalComponent } from './factura-fiscal.component';
import { FacturaDocumentosComponent } from './factura-documentos.component';
import { DisputasDocumentoComponent } from '../disputas/disputas-documento.component';
import { NotasListaComponent } from './notas-lista.component';
import { NotaRegistrarDialogComponent } from './nota-registrar-dialog.component';

// A wrong issuer, receiver or environment is never accepted; only rejected or voided.
const NOT_ACCEPTABLE = ['PROVEEDOR', 'RECEPTOR', 'AMBIENTE'];
const QUANTITY_RULES = ['RECIBIDO', 'CANTIDAD_ORDEN'];

@Component({
  selector: 'app-factura-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, DecimalPipe, IsoDatePipe, RouterLink, DisputasDocumentoComponent, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule,
    TagModule, ToastModule, MotivoDialogComponent, ProductoLabelComponent, TerceroLabelComponent, UsuarioNombreComponent,
    RequiereDirective, FacturaAceptarDialogComponent, FacturaFiscalComponent, FacturaDocumentosComponent, NotasListaComponent,
    NotaRegistrarDialogComponent],
  templateUrl: './factura-detail-page.component.html',
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .facts { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); margin: 0; }
    .facts dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .facts dd { margin: 0; overflow-wrap: anywhere; }
    .num { text-align: right; white-space: nowrap; }
    .buttons { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .rules { display: flex; flex-direction: column; gap: 0.5rem; list-style: none; margin: 0; padding: 0; }
    .rules li { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .emission { display: flex; flex-direction: column; gap: 0.35rem; margin-bottom: 0.75rem; }
    .emission p { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0; }
  `,
})
export class FacturaDetailPageComponent {
  private readonly invoices = inject(FacturaProveedorService);
  private readonly toast = inject(MessageService);
  private readonly session = inject(SessionService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = FACTURA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly severity = FACTURA_SEVERITY;
  readonly resultSeverity = { CUMPLE: 'success', ESPERA: 'warn', DIFERENCIA: 'danger' } as const;
  readonly invoice = signal<Factura | null>(null);
  readonly pay = PAGO_ESTADO_UI;
  readonly noteUi = NOTA_UI;
  readonly noteVisible = signal(false);
  readonly notesVersion = signal(0);
  // The invoice does not repeat the description of the order lines without product.
  private readonly orderDescriptions = signal<ReadonlyMap<number, string>>(new Map());
  readonly takesNotes = computed(() => !this.expense() && ['CONCILIADA', 'ACEPTADA'].includes(this.invoice()?.estado ?? ''));
  readonly noteLines = computed(() => (this.invoice()?.comparacion ?? [])
    .filter(c => c.productoId !== null && c.facturado > 0)
    .map(c => ({ lineaOrdenId: c.lineaOrdenId, label: this.productNames().get(c.productoId!) ?? this.noteUi.LINES })));
  private readonly productNames = signal<ReadonlyMap<number, string>>(new Map());
  readonly loading = signal(true);
  readonly acting = signal(false);
  readonly voidVisible = signal(false);
  readonly acceptVisible = signal(false);
  readonly rejectVisible = signal(false);
  readonly own = computed(() => !this.session.sinSegundaFirma() && this.invoice()?.creadoPor === this.session.userId());
  readonly error = signal<string | null>(null);
  readonly expense = computed(() => this.invoice()?.clase === 'GASTO');
  readonly charges = computed(() => this.invoice()?.lineas.filter(l => l.tipo === 'CARGO') ?? []);
  readonly voidHelp = computed(() => this.expense() ? this.ui.EXPENSE.VOID_MESSAGE : this.ui.DETAIL.VOID_MESSAGE);
  readonly acceptHelp = computed(() => this.expense() ? this.ui.EXPENSE.ACCEPT_MESSAGE : this.ui.DETAIL.ACCEPT_MESSAGE);
  readonly voided = computed(() => this.invoice()?.estado === 'ANULADA');
  readonly fiscal = FISCAL_UI;
  readonly dteUi = EMISION_DTE_UI;
  readonly fiscalSeverity = FISCAL_SEVERITY;
  readonly acceptUi = ACEPTAR_UI;
  private readonly differences = computed(() =>
    this.invoice()?.reglas.filter(r => r.resultado === 'DIFERENCIA').map(r => r.regla) ?? []);
  readonly acceptable = computed(() => !this.differences().some(r => NOT_ACCEPTABLE.includes(r)));
  readonly overQuantity = computed(() => this.differences().some(r => QUANTITY_RULES.includes(r)));
  readonly settlementState = computed(() => {
    const state = this.invoice()?.liquidacion?.estado;
    if (this.voided()) return state ? this.ui.SETTLEMENT.VOIDED_STATES[state] : this.ui.SETTLEMENT.STATES.CANCELADA;
    return state ? this.ui.SETTLEMENT.STATES[state] : this.ui.SETTLEMENT.NOT_YET;
  });

  constructor() { this.load(); }

  total(field: 'facturado' | 'esperado' | 'capitalizado' | 'variacion' | 'pendiente'): number {
    const cents = this.invoice()?.ajusteCosto?.lineas.reduce((sum, line) => sum + Math.round(line[field] * 100), 0) ?? 0;
    return cents / 100;
  }

  accept({ comentario, autorizaCantidad }: Acceptance): void {
    this.run(this.invoices.aceptar(this.id, this.invoice()!.version, comentario, autorizaCantidad), this.ui.DETAIL.ACCEPTED);
  }

  onVerified(invoice: Factura): void {
    this.invoice.set(invoice);
    this.error.set(null);
    this.toast.add({ severity: 'success', summary: this.fiscal.SAVED });
  }

  onStale(): void {
    this.error.set(this.ui.DETAIL.CONFLICT);
    this.load();
  }

  reject(motivo: string): void {
    this.run(this.invoices.rechazar(this.id, this.invoice()!.version, motivo), this.ui.DETAIL.REJECTED);
  }

  retrySync(): void {
    this.run(this.invoices.reintentarAjuste(this.id), this.ui.COST.RETRIED);
  }

  resendPayable(): void {
    this.run(this.invoices.reenviarCuentaPorPagar(this.id), this.ui.PAYABLE.RETRIED);
  }

  load(): void {
    this.loading.set(true);
    this.invoices.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: invoice => {
        this.invoice.set(invoice);
        this.loading.set(false);
        this.loadNames(invoice);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  openNote(): void {
    this.noteVisible.set(true);
  }

  onNotesChanged(): void {
    this.notesVersion.update(v => v + 1);
  }

  onNoteRegistered(): void {
    this.toast.add({ severity: 'success', summary: this.noteUi.SAVED });
    this.notesVersion.update(v => v + 1);
  }

  private loadNames(invoice: Factura): void {
    const products = invoice.comparacion.flatMap(c => c.productoId === null ? [] : [c.productoId]);
    for (const id of products) {
      this.injector.get(ProductoService).obtenerPorId(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: p => this.productNames.update(map => new Map(map).set(id, `${p.sku} · ${p.nombre}`)),
        error: () => undefined,
      });
    }
    if (invoice.comparacion.some(c => c.productoId === null) && this.session.can('compras.orden.consultar')) {
      this.injector.get(OrdenCompraService).obtener(invoice.ordenId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: order => this.orderDescriptions.set(new Map(order.lineas.map(l => [l.id, l.descripcion ?? '']))),
        error: () => undefined,
      });
    }
  }

  ruleName(rule: string): string {
    return this.expense() && rule === 'PROVEEDOR' ? this.ui.EXPENSE.WRONG_ISSUER : this.ui.RULE_NAMES[rule];
  }

  productOf(lineaOrdenId: number | null): number | null {
    return this.invoice()?.comparacion.find(c => c.lineaOrdenId === lineaOrdenId)?.productoId ?? null;
  }

  // Lines without product are named by what the supplier's document says.
  descriptionOf(lineaOrdenId: number | null): string {
    return this.invoice()?.lineas.find(l => l.lineaOrdenId === lineaOrdenId)?.descripcion || this.orderDescriptions().get(lineaOrdenId!) || LINEA_UI.NO_DESCRIPTION;
  }

  readonly canRetryDte = computed(() => (this.invoice()?.emisionesDte ?? []).some(e => e.estado !== 'CANCELADA'));

  retryDte(): void {
    this.run(this.invoices.reintentarEmision(this.id), EMISION_DTE_UI.RETRIED);
  }

  recheck(): void {
    this.run(this.invoices.conciliar(this.id), this.ui.DETAIL.CHECKED);
  }

  voidInvoice(motivo: string): void {
    this.run(this.invoices.anular(this.id, this.invoice()!.version, motivo), this.ui.DETAIL.VOIDED);
  }

  private closeDialogs(): void {
    this.voidVisible.set(false);
    this.acceptVisible.set(false);
    this.rejectVisible.set(false);
  }

  private run(action: Observable<Factura>, message: string): void {
    this.acting.set(true);
    this.error.set(null);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: invoice => {
        this.invoice.set(invoice);
        this.acting.set(false);
        this.closeDialogs();
        this.toast.add({ severity: 'success', summary: message });
      },
      error: (err: UiError) => {
        this.acting.set(false);
        this.closeDialogs();
        // con pagos aplicados no es un cambio ajeno: hay que decir por qué
        const code = readApiError(err).codigo;
        const conflict = err.status === 409 && !code?.startsWith('COM-FAC-');
        this.error.set(conflict ? this.ui.DETAIL.CONFLICT : serverDetail(err) || this.ui.DETAIL.ERROR);
        if (conflict) this.load();
      },
    });
  }
}
