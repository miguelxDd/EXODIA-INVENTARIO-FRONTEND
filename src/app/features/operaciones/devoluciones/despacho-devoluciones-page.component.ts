import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { DESPACHO_DEVOLUCION_UI } from '@core/constants';
import { DevolucionPorDespachar } from '@core/models';
import { DevolucionProveedorService, EquivalenciaCacheService } from '@core/services';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UiError, serverDetail } from '../../compras/ordenes/orden-utils';

@Component({
  selector: 'app-despacho-devoluciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, EquivalenciaCacheService],
  imports: [DecimalPipe, FormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, TableModule, ToastModule,
    BodegaLabelComponent, ProductoLabelComponent, TerceroLabelComponent],
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
    </div>
    <section class="surface-panel">
      @if (error()) {
        <div role="alert"><p-message severity="error" [text]="error()!" />
          <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      }
      <p-table [value]="pending()" [loading]="loading()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.FIELDS.NUMBER }}</th><th>{{ ui.FIELDS.ORDER }}</th><th>{{ ui.FIELDS.SUPPLIER }}</th>
            <th>{{ ui.FIELDS.WAREHOUSE }}</th><th>{{ ui.FIELDS.REASON }}</th><th></th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ row.numero }}</td>
            <td>{{ row.ordenNumero }}</td>
            <td><app-tercero-label [id]="row.proveedorId" /></td>
            <td><app-bodega-label [id]="row.bodegaId" /></td>
            <td>{{ row.motivo }}</td>
            <td><p-button [label]="ui.DISPATCH" icon="pi pi-send" size="small" [loading]="opening() === row.id"
              (onClick)="open(row.id)" /></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
    </section>

    <p-dialog [header]="ui.DIALOG_TITLE(current()?.numero ?? '')" [visible]="!!current()" (visibleChange)="close()"
      [modal]="true" [draggable]="false" styleClass="dialog-lg">
      @if (current(); as d) {
        @if (dialogError()) { <p-message severity="error" role="alert" [text]="dialogError()!" /> }
        @for (group of groups(); track group.productoId) {
          <section>
            <h2><app-producto-label [id]="group.productoId" /></h2>
            <p>{{ ui.REQUESTED((group.cantidad | number: '1.0-6') + ' ' + (units.baseName(group.productoId) ?? '')) }}</p>
            @if (!group.sources.length) {
              <p-message severity="warn" [text]="ui.NONE" />
            } @else {
              <p-table [value]="group.sources" styleClass="p-datatable-sm" [scrollable]="true">
                <ng-template #header>
                  <tr>
                    <th>{{ ui.SOURCE }}</th><th>{{ ui.LOCATION }}</th><th>{{ ui.LOT }}</th>
                    <th class="num">{{ ui.AVAILABLE }}</th><th>{{ ui.TAKE }}</th>
                  </tr>
                </ng-template>
                <ng-template #body let-row>
                  <tr>
                    <td>{{ row.codigoBarras }}</td>
                    <td>{{ row.ubicacion }}</td>
                    <td>{{ row.numeroLote }}</td>
                    <td class="num">{{ row.disponible | number: '1.0-6' }} {{ row.unidad }}</td>
                    <td><p-inputNumber [min]="0" [max]="row.disponible" [maxFractionDigits]="6"
                      [ngModel]="take()[row.contenedorId] ?? null" (onInput)="set(row.contenedorId, $event.value)"
                      [ariaLabel]="ui.TAKE_ARIA(row.codigoBarras)" /></td>
                  </tr>
                </ng-template>
              </p-table>
            }
          </section>
        }
      }
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="close()" />
        <p-button type="button" [label]="ui.CONFIRM" icon="pi pi-check" [loading]="saving()" (onClick)="confirm()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    h2 { margin: 0.75rem 0 0.25rem; font-size: 1.05rem; }
    .num { text-align: right; white-space: nowrap; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
  `,
})
export class DespachoDevolucionesPageComponent {
  private readonly api = inject(DevolucionProveedorService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private idempotencyKey = crypto.randomUUID();
  readonly units = inject(EquivalenciaCacheService);

  readonly ui = DESPACHO_DEVOLUCION_UI;
  readonly pending = signal<DevolucionPorDespachar[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly current = signal<DevolucionPorDespachar | null>(null);
  readonly opening = signal<number | null>(null);
  readonly take = signal<Partial<Record<number, number>>>({});
  readonly saving = signal(false);
  readonly dialogError = signal<string | null>(null);

  readonly groups = computed(() => (this.current()?.lineas ?? []).map(line => ({
    ...line, sources: this.current()!.contenedores.filter(c => c.productoId === line.productoId),
  })));

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.porDespachar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: pending => {
        this.pending.set(pending);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  open(id: number): void {
    this.opening.set(id);
    this.error.set(null);
    this.api.paraDespachar(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: item => {
        this.take.set({});
        this.dialogError.set(null);
        this.current.set(item);
        this.units.ensure(item.lineas.map(l => l.productoId));
        this.opening.set(null);
      },
      error: (err: UiError) => {
        this.opening.set(null);
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
      },
    });
  }

  set(container: number, value: number | string | null | undefined): void {
    this.take.update(current => ({ ...current, [container]: Number(value ?? 0) }));
  }

  close(): void {
    this.current.set(null);
  }

  confirm(): void {
    const item = this.current();
    if (!item || this.saving()) return;
    const lines = Object.entries(this.take()).filter((entry): entry is [string, number] => (entry[1] ?? 0) > 0)
      .map(([contenedorId, cantidad]) => ({ contenedorId: Number(contenedorId), cantidad }));
    if (!lines.length) {
      this.dialogError.set(this.ui.EMPTY_SELECTION);
      return;
    }
    this.saving.set(true);
    this.dialogError.set(null);
    this.api.despachar(item.id, lines, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.idempotencyKey = crypto.randomUUID();
        this.saving.set(false);
        this.close();
        this.toast.add({ severity: 'success', summary: this.ui.DONE(item.numero) });
        this.load();
      },
      error: (err: UiError) => {
        if (err.status && err.status < 500) this.idempotencyKey = crypto.randomUUID();
        this.saving.set(false);
        this.dialogError.set(serverDetail(err) || this.ui.ERROR);
      },
    });
  }
}
