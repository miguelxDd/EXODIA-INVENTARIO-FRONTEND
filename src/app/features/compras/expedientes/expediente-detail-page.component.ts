import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { COMPRAS_UI, EXPEDIENTE_UI } from '@core/constants';
import { Expediente } from '@core/models';
import { ExpedienteImportacionService, SessionService } from '@core/services';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UiError, failureText } from '../ordenes/orden-utils';
import { ExpedienteCostosComponent } from './expediente-costos.component';
import { ExpedienteDialogComponent } from './expediente-dialog.component';
import { ExpedienteDocumentosComponent } from './expediente-documentos.component';
import { ExpedienteEmbarquesComponent } from './expediente-embarques.component';
import { ExpedienteGastosComponent } from './expediente-gastos.component';

@Component({
  selector: 'app-expediente-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [CurrencyPipe, DecimalPipe, RouterLink, ButtonModule, ConfirmDialogModule, MessageModule, ProgressSpinnerModule,
    TableModule, TagModule, MotivoDialogComponent, ProductoLabelComponent, TerceroLabelComponent, ExpedienteCostosComponent,
    ExpedienteDialogComponent, ExpedienteDocumentosComponent, ExpedienteEmbarquesComponent, ExpedienteGastosComponent],
  template: `
    <p-confirmDialog key="expediente" />
    <div class="page-header">
      <h1>{{ file()?.numero ?? ui.NUMBER }}
        @if (file(); as f) { <p-tag [value]="ui.STATES[f.estado]" [severity]="ui.STATE_SEVERITY[f.estado]" /> }</h1>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/compras/expedientes" />
    </div>
    @if (error()) { <p-message severity="error" role="alert" [text]="error()!" /> }
    @if (notice()) { <p-message severity="success" role="status" [text]="notice()!" /> }
    @if (loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (!file()) {
      <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="reload()" />
    }
    @if (file(); as f) {
      <section class="surface-panel">
        @if (editable()) {
          <div class="actions">
            <p-button [label]="ui.EDIT" icon="pi pi-pencil" severity="secondary" (onClick)="editing.set(true)" />
            <p-button [label]="ui.CLOSE_FILE" icon="pi pi-lock" (onClick)="close(f)" [loading]="acting()" />
            <p-button [label]="ui.VOID_FILE" icon="pi pi-ban" severity="danger" [outlined]="true" (onClick)="openVoid()" />
          </div>
        }
        <dl>
          <div><dt>{{ ui.SUPPLIER }}</dt><dd><app-tercero-label [id]="f.proveedorId" /></dd></div>
          <div><dt>{{ ui.INCOTERM }}</dt><dd>{{ f.incoterm }} {{ f.incotermLugar }}</dd></div>
          <div><dt>{{ ui.COUNTRY }}</dt><dd>{{ f.paisOrigen ?? '—' }}</dd></div>
          <div><dt>{{ ui.MODE }}</dt><dd>{{ f.modalidad ? ui.MODES[f.modalidad] : '—' }}</dd></div>
          <div><dt>{{ ui.AGENT }}</dt><dd>{{ f.agenteAduanal ?? '—' }}</dd></div>
          @if (f.observaciones) { <div><dt>{{ ui.NOTES }}</dt><dd>{{ f.observaciones }}</dd></div> }
          @if (f.motivoEstado) { <div><dt>{{ ui.STATE }}</dt><dd>{{ f.motivoEstado }}</dd></div> }
        </dl>
        <h2>{{ ui.ORDERS }}</h2>
        <p class="muted">{{ ui.BASE_NOTE }}</p>
        <p-table [value]="orderLines()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.ORDER }}</th><th>{{ ui.PRODUCT }}</th><th class="num">{{ ui.ORDERED }}</th>
              <th class="num">{{ ui.SHIPPED }}</th><th class="num">{{ ui.RECEIVED }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/compras/ordenes', row.orderId]">{{ row.orderNumber }}</a> <small>{{ row.total | currency: 'USD' }}</small></td>
              <td><app-producto-label [id]="row.productoId" /></td>
              <td class="num">{{ row.cantidadBase | number: '1.0-6' }}</td>
              <td class="num">{{ row.embarcadaBase | number: '1.0-6' }}</td>
              <td class="num">{{ row.recibidaBase | number: '1.0-6' }}</td>
            </tr>
          </ng-template>
        </p-table>
      </section>
      <section class="surface-panel"><app-expediente-embarques [file]="f" [editable]="editable()" (changed)="apply($event)" /></section>
      <section class="surface-panel"><app-expediente-documentos [file]="f" [editable]="editable()" (changed)="apply($event)" /></section>
      <section class="surface-panel"><app-expediente-gastos [file]="f" [editable]="f.estado === 'ABIERTO'" (changed)="apply($event)" /></section>
      <section class="surface-panel"><app-expediente-costos [file]="f" /></section>
      @if (editing()) {
        <app-expediente-dialog [file]="f" (visibleChange)="editing.set(false)" (saved)="apply({ file: $event, notice: ui.SAVED })" />
      }
      @if (voiding()) {
        <app-motivo-dialog [visible]="true" (visibleChange)="voiding.set(false)" [heading]="ui.VOID_FILE" [help]="ui.VOID_HELP"
          [confirmLabel]="ui.VOID" [maxLength]="500" [busy]="acting()" [error]="voidError()" (confirmed)="voidFile(f, $event)" />
      }
    }
  `,
  styles: `
    section { margin-bottom: 1rem; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; }
    dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 0.75rem; }
    dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    dd { margin: 0; }
    h2 { font-size: 1.15rem; }
    small, .muted { color: var(--p-text-muted-color); }
    .num { text-align: right; white-space: nowrap; }
  `,
})
export class ExpedienteDetailPageComponent {
  private readonly api = inject(ExpedienteImportacionService);
  private readonly confirm = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly route = inject(ActivatedRoute);

  readonly ui = EXPEDIENTE_UI;
  readonly common = COMPRAS_UI.COMMON;
  private readonly canManage = inject(SessionService).can('compras.expediente.gestionar');
  readonly file = signal<Expediente | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly editing = signal(false);
  readonly voiding = signal(false);
  readonly voidError = signal('');
  readonly acting = signal(false);
  readonly editable = computed(() => this.canManage && this.file()?.estado === 'ABIERTO');
  readonly orderLines = computed(() => (this.file()?.ordenes ?? []).flatMap(o => o.lineas
    .map(l => ({ ...l, orderId: o.id, orderNumber: o.numero, total: o.total }))));

  constructor() {
    this.route.paramMap.pipe(map(params => Number(params.get('id'))), switchMap(id => this.read(id)), takeUntilDestroyed()).subscribe();
  }

  reload(): void {
    this.read(Number(this.route.snapshot.paramMap.get('id'))).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  private read(id: number): Observable<unknown> {
    this.loading.set(true);
    this.error.set(null);
    this.file.set(null);
    return this.api.obtener(id).pipe(
      tap(file => {
        this.file.set(file);
        this.loading.set(false);
      }),
      catchError((err: UiError) => {
        this.loading.set(false);
        this.error.set(failureText(err, this.ui.LOAD_ERROR));
        return of(null);
      }),
    );
  }

  apply({ file, notice }: { file: Expediente; notice: string }): void {
    this.editing.set(false);
    this.voiding.set(false);
    this.error.set(null);
    this.file.set(file);
    this.notice.set(notice);
  }

  close(file: Expediente): void {
    this.confirm.confirm({
      key: 'expediente', header: this.ui.CLOSE_FILE, message: this.ui.CLOSE_CONFIRM, acceptLabel: this.ui.CLOSE_FILE,
      rejectLabel: this.common.CANCEL,
      accept: () => this.run(this.api.cerrar(file.id, file.version), this.ui.CLOSED, message => this.error.set(message)),
    });
  }

  openVoid(): void {
    this.voidError.set('');
    this.voiding.set(true);
  }

  voidFile(file: Expediente, reason: string): void {
    this.run(this.api.anular(file.id, file.version, reason), this.ui.VOIDED, message => this.voidError.set(message));
  }

  private run(command: Observable<Expediente>, notice: string, fail: (message: string) => void): void {
    if (this.acting()) return;
    this.acting.set(true);
    this.error.set(null);
    this.notice.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: file => {
        this.acting.set(false);
        this.apply({ file, notice });
      },
      error: (err: UiError) => {
        this.acting.set(false);
        fail(failureText(err, this.ui.SAVE_ERROR));
      },
    });
  }
}
