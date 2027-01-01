import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { COMPRAS_UI, FISCAL_SEVERITY, FISCAL_UI } from '@core/constants';
import { EstadoFiscal, Factura, VerificacionFiscal } from '@core/models';
import { FacturaProveedorService } from '@core/services';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { downloadBlob } from '@shared/utils/download-blob';
import { FacturaVerificacionDialogComponent } from './factura-verificacion-dialog.component';

@Component({
  selector: 'app-factura-fiscal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonModule, MessageModule, TableModule, TagModule, UsuarioNombreComponent, RequiereDirective,
    FacturaVerificacionDialogComponent],
  template: `
    @let f = invoice();
    <section aria-labelledby="fp-fiscal">
      <h2 id="fp-fiscal">{{ ui.TITLE }}</h2>
      <p>{{ ui.HINT }}</p>
      <dl class="facts">
        <div><dt>{{ ui.STATE }}</dt><dd><p-tag [value]="ui.STATES[state()]" [severity]="severity[state()]" /></dd></div>
        @if (f.ambiente) { <div><dt>{{ ui.ENVIRONMENT }}</dt><dd>{{ ui.ENVIRONMENTS[f.ambiente] ?? f.ambiente }}</dd></div> }
        @if (f.receptorDocumento || f.receptorNrc) {
          <div><dt>{{ ui.RECEIVER }}</dt><dd>{{ ui.RECEIVER_ID(f.receptorDocumento, f.receptorNrc) }}</dd></div>
        }
        @if (f.observacionFiscal) { <div><dt>{{ ui.OBSERVATION }}</dt><dd>{{ f.observacionFiscal }}</dd></div> }
      </dl>
      @if (state() === 'RECHAZADO' || state() === 'INVALIDADO') { <p-message severity="error" [text]="ui.BLOCKS_PAYMENT" /> }
      @if (f.cantidadAutorizada) { <p>{{ ui.QUANTITY_AUTHORIZED }}</p> }

      @if (f.verificaciones?.length) {
        <p-table [value]="f.verificaciones!" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.DATE }}</th><th>{{ ui.RESULT }}</th><th>{{ ui.NOTE }}</th><th>{{ ui.USER }}</th><th>{{ ui.EVIDENCE }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td class="nowrap">{{ row.hechoEn | date: 'dd/MM/yyyy HH:mm' }}</td>
              <td><p-tag [value]="ui.STATES[asState(row.resultado)]" [severity]="severity[asState(row.resultado)]" /></td>
              <td class="note">{{ row.nota || common.NO_VALUE }}</td>
              <td>
                @if (row.origen === 'AUTOMATICA') { {{ ui.AUTOMATIC }} } @else { <app-usuario-nombre [id]="row.hechoPor" /> }
              </td>
              <td>
                @if (row.adjuntoNombre) {
                  <p-button type="button" icon="pi pi-download" [label]="row.adjuntoNombre" severity="secondary" [text]="true"
                    [ariaLabel]="ui.DOWNLOAD(row.adjuntoNombre)" [loading]="downloading() === row.id" (onClick)="download(row)" />
                } @else { {{ common.NO_VALUE }} }
              </td>
            </tr>
          </ng-template>
        </p-table>
      } @else {
        <p class="muted">{{ ui.HISTORY_EMPTY }}</p>
      }
      @if (downloadError()) { <p-message severity="error" role="alert" [text]="ui.DOWNLOAD_ERROR" /> }
      @if (f.estado !== 'ANULADA') {
        <div *appRequiere="'compras.factura.verificar_fiscal'" class="register">
          <p-button [label]="ui.REGISTER" icon="pi pi-verified" severity="secondary" (onClick)="open.set(true)" />
        </div>
      }
    </section>
    @if (open()) {
      <app-factura-verificacion-dialog [invoice]="f" [(visible)]="open" (saved)="saved.emit($event)" (stale)="stale.emit()" />
    }
  `,
  styles: `
    h2 { margin: 0 0 0.25rem; font-size: 1.15rem; }
    .facts { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); margin: 0 0 0.75rem; }
    .facts dt, .muted { color: var(--p-text-muted-color); }
    .facts dt { font-size: 0.85rem; }
    .facts dd { margin: 0; overflow-wrap: anywhere; }
    .nowrap { white-space: nowrap; }
    .note { min-width: 12rem; overflow-wrap: anywhere; }
    .register { margin-top: 0.75rem; }
  `,
})
export class FacturaFiscalComponent {
  private readonly invoices = inject(FacturaProveedorService);
  private readonly destroyRef = inject(DestroyRef);

  readonly invoice = input.required<Factura>();
  readonly saved = output<Factura>();
  readonly stale = output<void>();

  readonly ui = FISCAL_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly severity = FISCAL_SEVERITY;
  readonly open = signal(false);
  readonly downloading = signal<number | null>(null);
  readonly downloadError = signal(false);

  state(): EstadoFiscal { return this.invoice().estadoFiscal!; }

  asState(value: unknown): EstadoFiscal { return value as EstadoFiscal; }

  download(entry: VerificacionFiscal): void {
    this.downloading.set(entry.id);
    this.downloadError.set(false);
    this.invoices.adjuntoFiscal(this.invoice().id, entry.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        downloadBlob(blob, entry.adjuntoNombre!);
        this.downloading.set(null);
      },
      error: () => {
        this.downloadError.set(true);
        this.downloading.set(null);
      },
    });
  }
}
