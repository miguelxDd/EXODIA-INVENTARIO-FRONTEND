import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { Subject, catchError, forkJoin, of, switchMap } from 'rxjs';
import { MINMAX_UI, STOCK_LEVEL_UI } from '@core/constants';
import { MaximoMinimoResponse, ResumenMaximoMinimoResponse, StockLevel } from '@core/models';
import { MaximoMinimoService, SessionService, UnidadService, WarehouseCacheService } from '@core/services';
import { formatQuantity } from '@core/utils/format-quantity';
import { codedErrorMessage, inventarioErrorMessage } from '@core/utils/inventario-errors';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { MinMaxFormDialogComponent } from './min-max-form-dialog.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

@Component({
  selector: 'app-min-max-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [RequiereDeshabilitarDirective, 
    ReactiveFormsModule, RouterLink, ButtonModule, ConfirmDialogModule, MessageModule, SelectModule, TableModule, TagModule,
    ToastModule, BodegaLabelComponent, ProductoLabelComponent, ProductoPickerComponent, MinMaxFormDialogComponent,
  ],
  templateUrl: './min-max-page.component.html',
  styleUrl: './min-max-page.component.scss',
})
export class MinMaxPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(MaximoMinimoService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly toasts = inject(MessageService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = MINMAX_UI;
  readonly catalogReadable = inject(SessionService).can('catalogo.producto.consultar');
  readonly stateOptions = Object.entries(STOCK_LEVEL_UI).map(([value, level]) => ({ value: value as StockLevel, label: level.label }));

  readonly bodegaControl = new FormControl<number | null>(null);
  readonly productoControl = new FormControl<number | null>(null);
  readonly stateControl = new FormControl<StockLevel | null>(null);

  readonly rules = signal<MaximoMinimoResponse[] | null>(null);
  readonly summary = signal<ResumenMaximoMinimoResponse | null>(null);
  readonly loading = signal(false);
  readonly refreshing = signal(false);
  readonly error = signal<string | null>(null);
  readonly filtered = signal(false);
  // `null` rule: a new one.
  readonly editing = signal<{ rule: MaximoMinimoResponse | null } | null>(null);
  private readonly unitNames = signal<ReadonlyMap<number, string>>(new Map());
  private readonly loads = new Subject<void>();

  readonly rows = computed(() => (this.rules() ?? []).map((rule, index) => ({
    rule,
    id: rule.id,
    unit: this.unitNames().get(rule.unidadId) ?? '',
    stock: formatQuantity(rule.stockActualCalculado),
    min: formatQuantity(rule.stockMinimo),
    max: formatQuantity(rule.stockMaximo),
    reorder: rule.puntoReorden == null ? '-' : formatQuantity(rule.puntoReorden),
    level: STOCK_LEVEL_UI[rule.estado],
    editAria: MINMAX_UI.ROW_ARIA(MINMAX_UI.EDIT, index + 1),
    deactivateAria: MINMAX_UI.ROW_ARIA(MINMAX_UI.DEACTIVATE, index + 1),
  })));
  readonly cards = computed(() => {
    const summary = this.summary();
    const counts: Record<StockLevel, number | undefined> = {
      DEBAJO: summary?.debajo, EN_RANGO: summary?.enRango, ARRIBA: summary?.arriba,
    };
    return this.stateOptions.map(o => ({ ...o, count: counts[o.value] ?? 0, severity: STOCK_LEVEL_UI[o.value].severity }));
  });

  constructor() {
    this.warehouses.loadBodegas();
    inject(UnidadService).listar().pipe(takeUntilDestroyed()).subscribe({
      next: units => this.unitNames.set(new Map(units.map(u => [u.id, u.nombre]))),
      // Only the unit column stays empty.
      error: () => undefined,
    });
    this.loads.pipe(
      switchMap(() => {
        this.loading.set(true);
        this.error.set(null);
        const bodegaId = this.bodegaControl.value ?? undefined;
        const productoId = this.productoControl.value ?? undefined;
        const estado = this.stateControl.value ?? undefined;
        this.filtered.set(bodegaId != null || productoId != null || estado != null);
        return forkJoin({
          rules: this.service.listar({ bodegaId, productoId, estado }),
          summary: this.service.resumen(bodegaId),
        }).pipe(catchError((err: unknown) => {
          this.error.set(inventarioErrorMessage(err, MINMAX_UI.LOAD_ERROR));
          return of(null);
        }));
      }),
      takeUntilDestroyed(),
    ).subscribe(result => {
      this.loading.set(false);
      this.rules.set(result?.rules ?? null);
      this.summary.set(result?.summary ?? null);
    });
    this.productoControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.productoControl.setValue(numberParam(params.get('productoId')), { emitEvent: false });
      this.bodegaControl.setValue(numberParam(params.get('bodegaId')), { emitEvent: false });
      this.load();
    });
  }

  load(): void {
    this.loads.next();
  }

  toggleState(state: StockLevel): void {
    this.stateControl.setValue(this.stateControl.value === state ? null : state);
    this.load();
  }

  clearFilters(): void {
    this.bodegaControl.setValue(null);
    this.stateControl.setValue(null);
    this.productoControl.setValue(null, { emitEvent: false });
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
    this.load();
  }

  refresh(): void {
    this.refreshing.set(true);
    this.service.recalcular(this.bodegaControl.value ?? undefined, this.productoControl.value ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.refreshing.set(false);
          this.toasts.add({ severity: 'success', summary: MINMAX_UI.REFRESHED });
          this.load();
        },
        error: (err: unknown) => {
          this.refreshing.set(false);
          this.toasts.add({ severity: 'error', summary: codedErrorMessage(err, MINMAX_UI.REFRESH_ERROR) });
        },
      });
  }

  onSaved(message: string): void {
    this.editing.set(null);
    this.toasts.add({ severity: 'success', summary: message });
    this.load();
  }

  deactivate(rule: MaximoMinimoResponse): void {
    this.confirmation.confirm({
      header: MINMAX_UI.DEACTIVATE_HEADER,
      message: MINMAX_UI.DEACTIVATE_CONFIRM,
      acceptLabel: MINMAX_UI.YES,
      rejectLabel: MINMAX_UI.NO,
      rejectButtonProps: { severity: 'secondary', text: true },
      acceptButtonProps: { severity: 'danger' },
      accept: () => this.service.desactivar(rule.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.toasts.add({ severity: 'success', summary: MINMAX_UI.DEACTIVATED });
          this.load();
        },
        error: (err: unknown) => this.toasts.add({ severity: 'error', summary: codedErrorMessage(err, MINMAX_UI.DEACTIVATE_ERROR) }),
      }),
    });
  }
}

function numberParam(value: string | null): number | null {
  const parsed = Number(value);
  return value && Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
