import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { COTIZACION_UI } from '@core/constants';
import { VersionOferta } from '@core/models';
import { CotizacionService } from '@core/services';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-cotizacion-versiones-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, DialogModule, MessageModule, ProgressSpinnerModule, TagModule, TerceroLabelComponent,
    UsuarioNombreComponent, IsoDatePipe],
  template: `
    <p-dialog [header]="ui.VERSIONS_OF" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <p><app-tercero-label [id]="supplierId()" /></p>
      @if (error()) {
        <p-message severity="error" [text]="error()!" role="alert" />
      } @else if (!versions()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2rem', height: '2rem' }" /></div>
      } @else {
        <ol reversed>
          @for (v of versions(); track v.numero) {
            <li>
              <strong>{{ ui.VERSION(v.numero) }}</strong>
              @if (v.tardia) { <p-tag severity="warn" [value]="ui.LATE" /> }
              <span class="muted"> · {{ v.registradaEn | date: 'dd/MM/yyyy HH:mm' }} · <app-usuario-nombre [id]="v.registradaPor" /></span>
              <div>{{ ui.FIELDS.OFFER_DATE }}: {{ v.oferta.fecha | isoDate }}
                @if (v.oferta.referencia) { · {{ v.oferta.referencia }} }
                @if (v.oferta.flete) { · {{ ui.FIELDS.FREIGHT }} {{ v.oferta.flete | currency: 'USD' : 'symbol' : '1.2-2' }} }
                @if (v.oferta.descuento) { · {{ ui.DISCOUNT }} {{ v.oferta.descuento | currency: 'USD' : 'symbol' : '1.2-2' }} }
              </div>
              <div>{{ ui.FIELDS.PRICE }}:
                @for (line of v.oferta.lineas; track line.lineaId) {
                  {{ line.precioUnitario | currency: 'USD' : 'symbol' : '1.2-6' }}{{ $last ? '' : ', ' }}
                }
              </div>
              @if (v.oferta.motivoTardanza) { <div class="muted">{{ ui.LATE_REASON }}: {{ v.oferta.motivoTardanza }}</div> }
            </li>
          } @empty {
            <li>{{ ui.VERSIONS_EMPTY }}</li>
          }
        </ol>
      }
    </p-dialog>
  `,
  styles: `li { margin-bottom: 0.75rem; } .muted { color: var(--p-text-muted-color); }`,
})
export class CotizacionVersionesDialogComponent {
  private readonly api = inject(CotizacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = COTIZACION_UI;
  readonly quoteId = input.required<number>();
  readonly supplierId = input.required<number>();
  readonly closed = output<void>();
  readonly versions = signal<VersionOferta[] | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.api.versiones(this.quoteId(), this.supplierId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.versions.set([...list].reverse()),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
  }
}
