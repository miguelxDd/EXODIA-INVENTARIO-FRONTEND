import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Observable, Subject, catchError, debounceTime, map, of, switchMap, tap } from 'rxjs';
import { EXISTENCIAS_LOTE_UI, INVENTARIO_UI } from '@core/constants';
import { LotExpiryState, LotStockFilters, LotStockPage, ScanScopeVerdict } from '@core/models';
import { ExistenciasLoteService, ScanScopeService, WarehouseCacheService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { LotScanService } from './lot-scan.service';
import { daysText, lotStateTag } from './lot-view';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-lot-stock-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, DecimalPipe, ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, InputTextModule, MessageModule,
    PaginatorModule, ProgressSpinnerModule, SelectModule, TableModule, TagModule, FormFieldComponent, ProductoLabelComponent,
    ProductoPickerComponent, ScanScopeBarComponent,
  ],
  templateUrl: './lot-stock-page.component.html',
  styleUrl: './lot-stock-page.component.scss',
})
export class LotStockPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly stock = inject(ExistenciasLoteService);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly lotScan = inject(LotScanService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = EXISTENCIAS_LOTE_UI;
  readonly common = INVENTARIO_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly stateOptions = Object.entries(EXISTENCIAS_LOTE_UI.STATES).map(([value, label]) => ({ value, label }));

  readonly filters = new FormGroup({
    productoId: new FormControl<number | null>(null),
    bodegaId: new FormControl<number | null>(null),
    estado: new FormControl<LotExpiryState | null>(null),
    numeroLote: new FormControl('', { nonNullable: true }),
    incluirAgotados: new FormControl(false, { nonNullable: true }),
  });

  readonly data = signal<LotStockPage | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly page = signal(0);
  private readonly requests = new Subject<void>();

  readonly rows = computed(() => (this.data()?.lotes.contenido ?? []).map(row => ({
    ...row,
    ...lotStateTag(row.estado),
    key: `${row.loteId}-${row.bodegaId}-${row.unidadId}`,
    product: row.productoSku ? `${row.productoSku} · ${row.productoNombre}` : null,
    days: daysText(row.diasParaVencer),
  })));
  readonly totals = computed(() => this.data()?.totales ?? []);

  constructor() {
    this.warehouses.loadBodegas();
    this.requests.pipe(
      switchMap(() => this.fetch()),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
    this.filters.valueChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.page.set(0);
      this.requests.next();
    });
    this.scanScopes.bind({ handle: code => this.onScan(code) });
    this.requests.next();
  }

  reload(): void {
    this.requests.next();
  }

  clear(): void {
    this.filters.reset();
  }

  onPage(event: PaginatorState): void {
    this.page.set(event.page ?? 0);
    this.requests.next();
  }

  private query(): LotStockFilters {
    const { productoId, bodegaId, estado, numeroLote, incluirAgotados } = this.filters.getRawValue();
    return {
      productoId: productoId ?? undefined,
      bodegaId: bodegaId ?? undefined,
      estado: estado ?? undefined,
      numeroLote: numeroLote.trim() || undefined,
      incluirAgotados,
      pagina: this.page(),
      tamanio: PAGE_SIZE,
    };
  }

  private fetch(): Observable<unknown> {
    this.loading.set(true);
    this.error.set(null);
    return this.stock.byLot(this.query()).pipe(
      tap(data => {
        this.data.set(data);
        this.loading.set(false);
      }),
      catchError((err: unknown) => {
        this.data.set(null);
        this.loading.set(false);
        this.error.set(inventarioErrorMessage(err, EXISTENCIAS_LOTE_UI.ERROR));
        return of(null);
      }),
    );
  }

  // Anything that is not a container or a lot goes on to the global resolution.
  private onScan(code: string): Observable<ScanScopeVerdict> {
    return this.lotScan.read(code).pipe(
      map((reading): ScanScopeVerdict => {
        if (reading.kind === 'other') return 'pass';
        if (reading.kind === 'no-lot') {
          this.scanScopes.notify('warn', EXISTENCIAS_LOTE_UI.SCAN_WITHOUT_LOT);
        } else {
          this.scanScopes.notify('success', EXISTENCIAS_LOTE_UI.SCAN_OPENED(reading.numeroLote));
          void this.router.navigate(['/inventario', 'lotes', reading.loteId]);
        }
        return 'handled';
      }),
      catchError((err: { status?: number }) => {
        if (err.status === 400 || err.status === 404) return of<ScanScopeVerdict>('pass');
        this.scanScopes.notify('error', inventarioErrorMessage(err, EXISTENCIAS_LOTE_UI.SCAN_FAILED));
        return of<ScanScopeVerdict>('handled');
      }),
    );
  }
}
