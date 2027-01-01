import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { catchError, map, of } from 'rxjs';
import { COMPRAS_UI, DISPUTA_UI } from '@core/constants';
import { Disputa, SeguimientoDisputa } from '@core/models';
import { DisputaService, FacturaProveedorService, InspeccionService, OrdenCompraService, SessionService } from '@core/services';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { OrdenNumeroComponent } from '../inspecciones/orden-numero.component';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { CerrarDialogComponent } from './cerrar-dialog.component';
import { CumplimientoService } from './cumplimiento.service';
import { ResolverDialogComponent } from './resolver-dialog.component';
import { SeguimientoDialogComponent } from './seguimiento-dialog.component';

interface Link {
  readonly label: string;
  readonly route: unknown[];
}

@Component({
  selector: 'app-disputa-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TagModule, TerceroLabelComponent,
    UsuarioNombreComponent, OrdenNumeroComponent, SeguimientoDialogComponent, ResolverDialogComponent, CerrarDialogComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ dispute()?.numero ?? ui.NUMBER }}
          @if (dispute(); as d) { <p-tag [value]="ui.STATES[d.estado]" [severity]="ui.SEVERITY[d.estado]" /> }
        </h1>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/compras/disputas" />
    </div>
    <section class="surface-panel">
      @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
      @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (dispute(); as d) {
        <div class="stack">
          <div class="buttons">
            @if (canFollow()) { <p-button [label]="ui.FOLLOW" icon="pi pi-comment" severity="secondary" (onClick)="following.set(true)" /> }
            @if (canResolve()) { <p-button [label]="ui.RESOLVE" icon="pi pi-check" (onClick)="resolving.set(true)" /> }
            @if (canClose()) {
              <p-button [label]="d.estado === 'RESUELTA' ? ui.CLOSE : ui.WITHDRAW" icon="pi pi-lock" severity="secondary"
                [outlined]="true" (onClick)="closing.set(true)" />
            }
          </div>
          <dl class="facts">
            <div><dt>{{ ui.SUPPLIER }}</dt><dd><app-tercero-label [id]="d.proveedorId" /></dd></div>
            <div><dt>{{ ui.ORDER }}</dt><dd><app-orden-numero [id]="d.ordenId" /></dd></div>
            <div><dt>{{ ui.SUBJECT }}</dt><dd>
              @if (subjectLink(); as link) { <a [routerLink]="link.route">{{ link.label }}</a> }
              @else { {{ ui.UNREADABLE }} }
            </dd></div>
            @if (d.sujeto !== 'FACTURA') {
              <div><dt>{{ ui.INVOICE }}</dt><dd>
                @if (invoiceLink(); as link) { <a [routerLink]="link.route">{{ link.label }}</a> }
                @else { {{ d.facturaId === null ? ui.NO_INVOICE : ui.UNREADABLE }} }
              </dd></div>
            }
            <div><dt>{{ ui.CATEGORY }}</dt><dd>{{ ui.CATEGORIES[d.categoria] }}</dd></div>
            <div><dt>{{ ui.AMOUNT }}</dt><dd><strong>{{ d.monto | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
              <small class="block muted">{{ d.retienePago ? ui.HOLDS : ui.NO_HOLD }}</small></dd></div>
            <div><dt>{{ ui.DATE }}</dt><dd>{{ d.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</dd></div>
            <div><dt>{{ ui.OPENED_BY }}</dt><dd><app-usuario-nombre [id]="d.creadoPor" /></dd></div>
            <div class="wide"><dt>{{ ui.REASON }}</dt><dd>{{ d.motivo }}</dd></div>
            @if (d.resolucion) {
              <div><dt>{{ ui.RESOLUTION }}</dt><dd>{{ ui.RESOLUTIONS[d.resolucion] }}</dd></div>
              <div><dt>{{ ui.AGREED }}</dt><dd>{{ d.importeAcordado | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
              <div class="wide"><dt>{{ ui.DETAIL }}</dt><dd>{{ d.detalleResolucion }}</dd></div>
            }
            @if (d.cumplimientoId !== null) {
              <div><dt>{{ ui.FULFILLED_WITH }}</dt><dd>{{ fulfilledWith() ?? ui.UNREADABLE }}</dd></div>
            }
          </dl>
          <section aria-labelledby="di-historia">
            <h2 id="di-historia">{{ ui.HISTORY }}</h2>
            <ol>
              @for (note of d.seguimientos; track note.id) {
                <li>
                  <p class="muted"><app-usuario-nombre [id]="note.usuarioId" /> · {{ note.creadoEn | date: 'dd/MM/yyyy HH:mm' }}
                    · {{ ui.STATES[note.estado] }}</p>
                  <p>{{ note.texto }}</p>
                  @if (note.evidencia) {
                    <p-button [label]="note.evidencia" icon="pi pi-download" severity="secondary" [text]="true" (onClick)="download(note)" />
                  }
                </li>
              }
            </ol>
          </section>
        </div>
        @if (following()) {
          <app-seguimiento-dialog [dispute]="d" [visible]="true" (visibleChange)="following.set($event)"
            (saved)="onSaved($event, ui.FOLLOWED)" (stale)="load()" />
        }
        @if (resolving()) {
          <app-resolver-dialog [dispute]="d" [visible]="true" (visibleChange)="resolving.set($event)"
            (saved)="onSaved($event, ui.RESOLVED)" (stale)="load()" />
        }
        @if (closing()) {
          <app-cerrar-dialog [dispute]="d" [visible]="true" (visibleChange)="closing.set($event)"
            (saved)="onSaved($event, ui.CLOSED)" (stale)="load()" />
        }
      }
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .buttons { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .facts { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); margin: 0; }
    .facts dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .facts dd { margin: 0; overflow-wrap: anywhere; }
    .wide { grid-column: 1 / -1; }
    h2 { font-size: 1.15rem; }
    ol { list-style: none; margin: 0; padding: 0; }
    li { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; margin-bottom: 0.5rem; }
    li p { margin: 0 0 0.25rem; }
    .muted { color: var(--p-text-muted-color); }
    .block { display: block; }
  `,
})
export class DisputaDetailPageComponent {
  private readonly api = inject(DisputaService);
  private readonly invoicesApi = inject(FacturaProveedorService);
  private readonly inspectionsApi = inject(InspeccionService);
  private readonly ordersApi = inject(OrdenCompraService);
  private readonly fulfilment = inject(CumplimientoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = DISPUTA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly dispute = signal<Disputa | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly following = signal(false);
  readonly resolving = signal(false);
  readonly closing = signal(false);
  readonly subjectLink = signal<Link | null>(null);
  readonly invoiceLink = signal<Link | null>(null);
  readonly fulfilledWith = signal<string | null>(null);

  private readonly inDiscussion = computed(() => {
    const state = this.dispute()?.estado;
    return state === 'ABIERTA' || state === 'EN_NEGOCIACION';
  });
  readonly canFollow = computed(() => this.inDiscussion() && this.session.can('compras.disputa.gestionar'));
  readonly canResolve = computed(() => this.inDiscussion() && this.session.can('compras.disputa.resolver'));
  readonly canClose = computed(() => this.dispute() !== null && this.dispute()!.estado !== 'CERRADA'
    && this.session.can('compras.disputa.resolver'));

  constructor() {
    this.load();
  }

  load(): void {
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: dispute => {
        this.show(dispute);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  onSaved(dispute: Disputa, notice: string): void {
    this.error.set(null);
    this.notice.set(notice);
    this.show(dispute);
  }

  download(note: SeguimientoDisputa): void {
    this.api.evidencia(this.id, note.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => downloadBlob(blob, note.evidencia!),
      error: () => this.error.set(this.ui.LOAD_ERROR),
    });
  }

  private show(dispute: Disputa): void {
    this.dispute.set(dispute);
    this.nameDocuments(dispute);
  }

  private nameDocuments(dispute: Disputa): void {
    const invoice = (id: number) => this.invoicesApi.obtener(id).pipe(
      map((f): Link => ({ label: f.numero, route: ['/compras/facturas', f.id] })), catchError(() => of(null)));
    const subject = {
      FACTURA: () => invoice(dispute.sujetoId),
      INSPECCION: () => this.inspectionsApi.obtener(dispute.sujetoId).pipe(
        map((i): Link => ({ label: i.numero, route: ['/compras/inspecciones', i.id] })), catchError(() => of(null))),
      RECEPCION: () => this.ordersApi.recepcionesDeOrden(dispute.ordenId).pipe(
        map(list => {
          const receipt = list.find(r => r.id === dispute.sujetoId);
          return receipt ? {
            label: this.ui.RECEIPT(new DatePipe('en-US').transform(receipt.creadoEn, 'dd/MM/yyyy HH:mm')!),
            route: ['/compras/ordenes', dispute.ordenId],
          } : null;
        }), catchError(() => of(null))),
    }[dispute.sujeto];
    subject().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(link => this.subjectLink.set(link));
    if (dispute.sujeto !== 'FACTURA' && dispute.facturaId !== null) {
      invoice(dispute.facturaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(link => this.invoiceLink.set(link));
    }
    if (dispute.cumplimientoId !== null) {
      this.fulfilment.opciones(dispute).pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
        .subscribe(list => this.fulfilledWith.set(list.find(o => o.id === dispute.cumplimientoId)?.label ?? null));
    }
  }
}
