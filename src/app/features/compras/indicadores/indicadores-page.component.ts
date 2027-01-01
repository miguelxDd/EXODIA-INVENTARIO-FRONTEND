import { DecimalPipe, NgTemplateOutlet, formatCurrency, formatNumber } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { Observable, Subscription } from 'rxjs';
import { FACTURA_UI, INDICADOR_UI, LINEA_UI, ORDEN_ESTADO_LABELS } from '@core/constants';
import {
  AgrupacionCompras, FiltroIndicadores, IndicadorAhorro, IndicadorCiclos, IndicadorComprasAgrupadas, IndicadorDiferencias,
  IndicadorEntregas, IndicadorOrdenesAbiertas, Sucursal,
} from '@core/models';
import { IndicadorCompraService, ScopeOptionsService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';
import { Barra, BarrasComponent } from './barras.component';

const money = (value: number): string => formatCurrency(value, 'en-US', '$', 'USD', '1.2-2');
const number = (value: number | null, fallback: string): string => value === null ? fallback : formatNumber(value, 'en-US', '1.0-1');

function section<T>(destroyRef: DestroyRef, fallback: string) {
  const data = signal<T | null>(null);
  const error = signal<string | null>(null);
  const loading = signal(false);
  let reading: Subscription | undefined;
  return {
    data, error, loading,
    load(source: Observable<T>): void {
      reading?.unsubscribe();
      loading.set(true);
      error.set(null);
      reading = source.pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: value => {
          data.set(value);
          loading.set(false);
        },
        error: (err: UiError) => {
          data.set(null);
          error.set(serverDetail(err) || fallback);
          loading.set(false);
        },
      });
    },
  };
}

@Component({
  selector: 'app-indicadores-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, NgTemplateOutlet, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, MessageModule,
    ProgressSpinnerModule, SelectModule, TableModule, TabsModule, FormFieldComponent, TerceroPickerComponent, BarrasComponent],
  templateUrl: './indicadores-page.component.html',
  styles: `
    .tiles { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); margin: 0 0 1rem; }
    .tiles > div { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; }
    dt, small, .muted { color: var(--p-text-muted-color); }
    dd { margin: 0.25rem 0; font-size: 1.5rem; font-weight: 600; }
    h2 { font-size: 1.05rem; }
    .num { text-align: right; white-space: nowrap; }
    .error { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  `,
})
export class IndicadoresPageComponent {
  private readonly api = inject(IndicadorCompraService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = INDICADOR_UI;
  readonly orderStates = ORDEN_ESTADO_LABELS;
  readonly groupings = (Object.keys(INDICADOR_UI.GROUPINGS) as AgrupacionCompras[])
    .map(value => ({ value, label: INDICADOR_UI.GROUPINGS[value] }));

  readonly filters = new FormGroup({
    desde: new FormControl<Date | null>(null),
    hasta: new FormControl<Date | null>(null),
    sucursalId: new FormControl<number | null>(null),
    proveedorId: new FormControl<number | null>(null),
  });
  readonly grouping = new FormControl<AgrupacionCompras>('PROVEEDOR', { nonNullable: true });
  readonly branches = signal<Sucursal[]>([]);
  readonly branchesError = signal(false);

  readonly ciclos = section<IndicadorCiclos>(this.destroyRef, INDICADOR_UI.LOAD_ERROR);
  readonly entregas = section<IndicadorEntregas>(this.destroyRef, INDICADOR_UI.LOAD_ERROR);
  readonly compras = section<IndicadorComprasAgrupadas>(this.destroyRef, INDICADOR_UI.LOAD_ERROR);
  readonly diferencias = section<IndicadorDiferencias>(this.destroyRef, INDICADOR_UI.LOAD_ERROR);
  readonly abiertas = section<IndicadorOrdenesAbiertas>(this.destroyRef, INDICADOR_UI.LOAD_ERROR);
  readonly ahorro = section<IndicadorAhorro>(this.destroyRef, INDICADOR_UI.LOAD_ERROR);

  readonly groupBars = computed<Barra[]>(() => {
    const data = this.compras.data();
    return (data?.filas ?? []).map(row => ({
      label: data!.agruparPor === 'TIPO_LINEA' ? this.lineType(row.nombre) : row.nombre,
      value: row.importe,
      text: money(row.importe),
      detail: this.ui.SHARE(number(row.porcentaje, '0'), row.ordenes),
    }));
  });
  readonly deliveryBars = computed<Barra[]>(() => (this.entregas.data()?.proveedores ?? [])
    .filter(p => p.porcentajeATiempo !== null)
    .map(p => ({
      label: p.proveedor, value: p.porcentajeATiempo!, text: `${number(p.porcentajeATiempo, '')} %`,
      detail: this.ui.MEASURED(p.aTiempo, p.medidas),
    })));
  readonly ruleBars = computed<Barra[]>(() => (this.diferencias.data()?.porRegla ?? []).map(r => ({
    label: FACTURA_UI.RULE_NAMES[r.regla] ?? r.regla, value: r.facturas, text: String(r.facturas),
  })));
  readonly ageBars = computed<Barra[]>(() => (this.abiertas.data()?.tramos ?? []).map(t => ({
    label: this.ui.AGE(t.tramo), value: t.pendiente, text: money(t.pendiente), detail: this.ui.ORDER_COUNT(t.ordenes),
  })));

  constructor() {
    inject(ScopeOptionsService).branches().pipe(takeUntilDestroyed()).subscribe({
      next: list => this.branches.set(list),
      error: () => this.branchesError.set(true),
    });
    this.grouping.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.loadGroups());
    this.load();
  }

  stage(code: string): string { return this.ui.STAGES[code] ?? code; }
  invoiceState(code: string): string { return (FACTURA_UI.STATES as Record<string, string>)[code] ?? code; }
  orderState(code: string): string { return (ORDEN_ESTADO_LABELS as Record<string, string>)[code] ?? code; }
  days(value: number | null): string { return number(value, this.ui.NONE); }
  percent(value: number | null): string { return value === null ? this.ui.NONE : `${number(value, '')} %`; }
  money(value: number): string { return money(value); }

  filtro(): FiltroIndicadores {
    const v = this.filters.getRawValue();
    return {
      ...(v.desde ? { desde: toIsoDate(v.desde) } : {}),
      ...(v.hasta ? { hasta: toIsoDate(v.hasta) } : {}),
      ...(v.sucursalId === null ? {} : { sucursalId: v.sucursalId }),
      ...(v.proveedorId === null ? {} : { proveedorId: v.proveedorId }),
    };
  }

  load(): void {
    const filtro = this.filtro();
    this.ciclos.load(this.api.ciclos(filtro));
    this.entregas.load(this.api.entregas(filtro));
    this.loadGroups();
    this.diferencias.load(this.api.diferencias(filtro));
    this.abiertas.load(this.api.abiertas(filtro));
    this.ahorro.load(this.api.ahorro(filtro));
  }

  private loadGroups(): void {
    this.compras.load(this.api.compras(this.filtro(), this.grouping.value));
  }

  private lineType(code: string): string {
    return (LINEA_UI.TYPES as Record<string, string>)[code] ?? code;
  }
}
