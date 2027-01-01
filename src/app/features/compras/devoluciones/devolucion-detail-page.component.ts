import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { Observable } from 'rxjs';
import { COMPRAS_UI, DEVOLUCION_UI } from '@core/constants';
import { Devolucion, NotaCreditoRequest } from '@core/models';
import { DevolucionProveedorService, EquivalenciaCacheService, SessionService } from '@core/services';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { NotaCreditoDialogComponent } from './nota-credito-dialog.component';

@Component({
  selector: 'app-devolucion-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, EquivalenciaCacheService],
  imports: [CurrencyPipe, DecimalPipe, IsoDatePipe, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule,
    TagModule, ToastModule, BodegaLabelComponent, MotivoDialogComponent, ProductoLabelComponent, TerceroLabelComponent,
    UsuarioNombreComponent, RequiereDirective, NotaCreditoDialogComponent],
  templateUrl: './devolucion-detail-page.component.html',
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .facts { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); margin: 0; }
    .facts dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .facts dd { margin: 0; overflow-wrap: anywhere; }
    .num { text-align: right; white-space: nowrap; }
    .buttons { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    h2 { margin: 0 0 0.5rem; font-size: 1.15rem; }
  `,
})
export class DevolucionDetailPageComponent {
  private readonly api = inject(DevolucionProveedorService);
  private readonly toast = inject(MessageService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  private noteKey = crypto.randomUUID();
  readonly units = inject(EquivalenciaCacheService);

  readonly ui = DEVOLUCION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly item = signal<Devolucion | null>(null);
  readonly loading = signal(true);
  readonly acting = signal(false);
  readonly error = signal<string | null>(null);
  readonly voidVisible = signal(false);
  readonly closeVisible = signal(false);
  readonly noteVisible = signal(false);
  readonly noteVoidVisible = signal(false);
  readonly noteError = signal('');

  readonly own = computed(() => !this.session.sinSegundaFirma() && this.item()?.creadoPor === this.session.userId());
  readonly canVoid = computed(() => {
    const item = this.item();
    return !!item && !item.notaCredito && ['BORRADOR', 'APROBADA', 'DESPACHADA'].includes(item.estado);
  });
  // Sin factura no hay importe que esperar: el proveedor no tiene nada que acreditar.
  readonly expectsNote = computed(() => this.item()?.estado === 'DESPACHADA' && !!this.item()?.creditoEsperado);

  constructor() {
    const notice = (this.router.getCurrentNavigation()?.extras.state ?? history.state)?.['notice'];
    this.load(typeof notice === 'string' ? notice : undefined);
  }

  load(notice?: string): void {
    this.loading.set(true);
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: item => {
        this.item.set(item);
        this.units.ensure(item.lineas.map(l => l.productoId));
        this.loading.set(false);
        if (notice) this.toast.add({ severity: 'success', summary: notice });
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  approve(): void {
    this.run(this.api.aprobar(this.id, this.item()!.version), this.ui.APPROVED);
  }

  voidReturn(motivo: string): void {
    this.run(this.api.anular(this.id, this.item()!.version, motivo), this.ui.VOIDED);
  }

  closeReturn(motivo: string): void {
    this.run(this.api.cerrarSinCredito(this.id, this.item()!.version, motivo), this.ui.CLOSED);
  }

  voidNote(motivo: string): void {
    this.run(this.api.anularNota(this.id, this.item()!.version, motivo), this.ui.NOTE.VOIDED);
  }

  registerNote(request: NotaCreditoRequest): void {
    this.acting.set(true);
    this.noteError.set('');
    this.api.registrarNota(this.id, request, this.noteKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: item => {
        this.noteKey = crypto.randomUUID();
        this.item.set(item);
        this.acting.set(false);
        this.noteVisible.set(false);
        this.toast.add({ severity: 'success', summary: this.ui.NOTE.REGISTERED });
      },
      error: (err: UiError) => {
        if (err.status && err.status < 500) this.noteKey = crypto.randomUUID();
        this.acting.set(false);
        this.noteError.set(serverDetail(err) || this.ui.ACTION_ERROR);
      },
    });
  }

  private run(action: Observable<Devolucion>, message: string): void {
    this.acting.set(true);
    this.error.set(null);
    const close = () => {
      this.voidVisible.set(false);
      this.closeVisible.set(false);
      this.noteVoidVisible.set(false);
      this.acting.set(false);
    };
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: item => {
        this.item.set(item);
        close();
        this.toast.add({ severity: 'success', summary: message });
      },
      error: (err: UiError) => {
        close();
        this.error.set(serverDetail(err) || this.ui.ACTION_ERROR);
        if (err.status === 409) this.load();
      },
    });
  }
}
