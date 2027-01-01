import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { map } from 'rxjs';
import { ACTIVOS_UI } from '@core/constants';
import { Activo, Depreciacion, MovimientoActivo, PoliticaActivos, Sucursal } from '@core/models';
import { ActivosService, ScopeOptionsService } from '@core/services';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { command, resource } from '@shared/utils/resource';
import { businessNow } from '@core/utils/business-date';

export type AccionActivo = keyof typeof ACTIVOS_UI.ACTIONS;

@Component({
  selector: 'app-activo-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [RouterLink, ButtonModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, UsuarioNombreComponent, RequiereDirective, RequiereDeshabilitarDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    @if (item.data(); as a) {
      <div class="page-header">
        <div><h1>{{ a.codigo }} · {{ a.nombre }} <p-tag [value]="ui.STATES[a.estado]" [severity]="ui.SEVERITY[a.estado]" /></h1>
          <p>{{ a.categoriaNombre }}</p></div>
        <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/activos/registro" />
      </div>
      <section class="surface-panel">
        @if (a.estado === 'EN_SERVICIO') {
          <div class="actions">
            <p-button *appRequiere="'activos.activo.registrar'" [label]="ui.ACTIONS.mejoras.label" icon="pi pi-wrench" [outlined]="true"
              (onClick)="open('mejoras')" />
            <p-button *appRequiere="'activos.activo.trasladar'" [label]="ui.ACTIONS.traslados.label" icon="pi pi-arrow-right-arrow-left"
              [outlined]="true" (onClick)="open('traslados')" />
            @if (policy.data()?.permiteRevaluacion) {
              <p-button appRequiereDeshabilitar="activos.activo.revalorar" [label]="ui.ACTIONS.revaluaciones.label" icon="pi pi-arrow-up"
                [outlined]="true" (onClick)="open('revaluaciones')" />
            }
            @if (policy.data()?.permiteDeterioro) {
              <p-button appRequiereDeshabilitar="activos.activo.revalorar" [label]="ui.ACTIONS.deterioros.label" icon="pi pi-arrow-down"
                severity="warn" [outlined]="true" (onClick)="open('deterioros')" />
            }
            <p-button appRequiereDeshabilitar="activos.activo.dar_baja" [label]="ui.ACTIONS.bajas.label" icon="pi pi-sign-out"
              severity="danger" [outlined]="true" (onClick)="open('bajas')" />
          </div>
        }
        <dl class="facts">
          <div><dt>{{ ui.COST }}</dt><dd>{{ a.costo | usd }}</dd></div>
          <div><dt>{{ ui.DEPRECIATION }}</dt><dd>{{ a.depreciacionAcumulada | usd }}</dd></div>
          @if (a.revaluacion) { <div><dt>{{ ui.REVALUATION }}</dt><dd>{{ a.revaluacion | usd }}</dd></div> }
          @if (a.deterioro) { <div><dt>{{ ui.IMPAIRMENT }}</dt><dd>{{ a.deterioro | usd }}</dd></div> }
          <div><dt>{{ ui.NET }}</dt><dd><strong>{{ a.valorNeto | usd }}</strong></dd></div>
          <div><dt>{{ ui.RESIDUAL }}</dt><dd>{{ a.valorResidual | usd }}</dd></div>
          <div><dt>{{ ui.MONTHS }}</dt><dd>{{ a.mesesDepreciados }} / {{ a.vidaUtilMeses }}</dd></div>
          <div><dt>{{ ui.UNTIL }}</dt><dd>{{ a.depreciadoHasta ?? '—' }}</dd></div>
          <div><dt>{{ ui.ACQUIRED }}</dt><dd>{{ a.fechaAdquisicion | isoDay }}</dd></div>
          <div><dt>{{ ui.IN_SERVICE }}</dt><dd>{{ a.fechaServicio | isoDay }}</dd></div>
          <div><dt>{{ ui.BRANCH }}</dt><dd>{{ branchName(a.sucursalId) }}</dd></div>
          <div><dt>{{ ui.CUSTODIAN }}</dt><dd>{{ a.custodio ?? '—' }}</dd></div>
          <div><dt>{{ ui.SERIAL }}</dt><dd>{{ a.serie ?? '—' }}</dd></div>
          <div><dt>{{ ui.DOCUMENT }}</dt><dd>{{ a.documento ?? '—' }}</dd></div>
          <div><dt>{{ ui.ORIGIN }}</dt><dd>{{ ui.ORIGINS[a.origen] }}</dd></div>
          @if (a.fechaBaja) {
            <div><dt>{{ ui.EXIT_DATE }}</dt><dd>{{ a.fechaBaja | isoDay }}</dd></div>
            <div><dt>{{ ui.REASON }}</dt><dd>{{ a.motivoBaja }}</dd></div>
            @if (a.precioVenta !== null) { <div><dt>{{ ui.PRICE }}</dt><dd>{{ a.precioVenta | usd }}</dd></div> }
            <div><dt>{{ ui.RESULT }}</dt><dd>{{ a.resultado | usd }}</dd></div>
          }
        </dl>
      </section>
      <section class="surface-panel" aria-labelledby="hist">
        <h2 id="hist">{{ ui.HISTORY }}</h2>
        @if (history.error()) { <app-load-error [message]="history.error()!" (retry)="load()" /> }
        <p-table [value]="history.data() ?? []" [loading]="history.loading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.DATE }}</th><th>{{ ui.TYPE }}</th><th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.DETAIL }}</th><th>{{ ui.BY }}</th></tr>
          </ng-template>
          <ng-template #body let-move>
            <tr><td>{{ move.fecha | isoDay }}</td><td>{{ moveName(move) }}</td><td class="num">{{ move.importe | usd }}</td>
              <td class="wrap">{{ move.motivo }}
                @if (move.tipo === 'TRASLADO') {
                  <span class="muted">{{ branchName(move.sucursalAnterior) }} › {{ branchName(move.sucursalNueva) }}
                    · {{ move.custodioAnterior ?? '—' }} › {{ move.custodioNuevo ?? '—' }}</span>
                }
              </td>
              <td><app-usuario-nombre [id]="move.creadoPor" /></td></tr>
          </ng-template>
        </p-table>
      </section>
      <section class="surface-panel" aria-labelledby="dep">
        <h2 id="dep">{{ ui.DEPRECIATIONS }}</h2>
        <p-table [value]="depreciations.data() ?? []" [loading]="depreciations.loading()" styleClass="p-datatable-sm">
          <ng-template #header><tr><th>{{ ui.PERIOD }}</th><th class="num">{{ ui.AMOUNT }}</th><th class="num">{{ ui.NET }}</th></tr></ng-template>
          <ng-template #body let-row>
            <tr><td>{{ row.periodo }}</td><td class="num">{{ row.importe | usd }}</td><td class="num">{{ row.valorNeto | usd }}</td></tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="3" class="empty">{{ ui.NO_DEPRECIATIONS }}</td></tr></ng-template>
        </p-table>
      </section>
      @if (action(); as current) {
        <app-data-dialog [visible]="true" (visibleChange)="action.set(null)" [heading]="ui.ACTIONS[current].label"
          [confirmLabel]="ui.ACTIONS[current].label" [help]="ui.ACTIONS[current].help" [fields]="fields()"
          [danger]="current === 'bajas'" [busy]="acting.busy()" [failure]="acting.failure()" (confirmed)="run($event)" />
      }
    } @else if (item.error()) {
      <app-load-error [message]="item.error()!" (retry)="load()" />
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
})
export class ActivoDetailPageComponent {
  private readonly api = inject(ActivosService);
  private readonly toast = inject(MessageService);
  private id = 0;

  readonly ui = ACTIVOS_UI;
  readonly item = resource<Activo>();
  readonly history = resource<MovimientoActivo[]>();
  readonly depreciations = resource<Depreciacion[]>();
  readonly policy = resource<PoliticaActivos>();
  private readonly branches = resource<Sucursal[]>();
  readonly acting = command();
  readonly action = signal<AccionActivo | null>(null);

  private readonly branchOptions = computed(() => (this.branches.data() ?? []).map(b => ({ value: b.id, label: `${b.codigo} · ${b.nombre}` })));

  readonly fields = computed<DataField[]>(() => {
    const action = this.action();
    const asset = this.item.data();
    if (!action || !asset) return [];
    const date: DataField = { key: 'fecha', label: ACTIVOS_UI.DATE, type: 'date', required: true, value: businessNow() };
    const reason: DataField = { key: 'motivo', label: ACTIVOS_UI.REASON, type: 'textarea', required: true, maxLength: 250 };
    const amount: DataField = { key: 'importe', label: ACTIVOS_UI.AMOUNT, type: 'money', required: true, min: 0.01 };
    switch (action) {
      case 'mejoras':
        return [date, amount, { key: 'mesesAdicionales', label: ACTIVOS_UI.EXTRA_MONTHS, type: 'integer', min: 0, max: 600 }, reason];
      case 'traslados':
        return [date,
          { key: 'sucursalId', label: ACTIVOS_UI.BRANCH, type: 'select', options: this.branchOptions(), value: asset.sucursalId },
          { key: 'custodio', label: ACTIVOS_UI.CUSTODIAN, type: 'text', maxLength: 150, value: asset.custodio }, reason];
      case 'bajas':
        return [date,
          { key: 'tipo', label: ACTIVOS_UI.EXIT_TYPE, type: 'select', required: true, options: ACTIVOS_UI.EXIT_TYPES, value: 'BAJA' },
          { key: 'precioVenta', label: ACTIVOS_UI.PRICE, type: 'money', required: true, min: 0.01, when: v => v['tipo'] === 'VENTA' },
          reason];
      default:
        return [date, amount, reason];
    }
  });

  constructor() {
    this.policy.load(this.api.politica());
    this.branches.load(inject(ScopeOptionsService).branches());
    inject(ActivatedRoute).paramMap.pipe(map(p => Number(p.get('id'))), takeUntilDestroyed()).subscribe(id => {
      this.id = id;
      this.load();
    });
  }

  moveName(move: MovimientoActivo): string { return ACTIVOS_UI.MOVE[move.tipo]; }
  branchName(id: number | null): string {
    return id === null ? ACTIVOS_UI.NO_BRANCH : this.branchOptions().find(b => b.value === id)?.label ?? '—';
  }

  load(): void {
    this.item.load(this.api.obtener(this.id));
    this.history.load(this.api.historial(this.id));
    this.depreciations.load(this.api.depreciacionesDe(this.id));
  }

  open(action: AccionActivo): void {
    this.acting.reset();
    this.action.set(action);
  }

  run(values: DataValues): void {
    const action = this.action()!;
    this.acting.run(this.api.comando(this.id, action, { version: this.item.data()!.version, ...values }), () => {
      this.action.set(null);
      this.toast.add({ severity: 'success', summary: this.ui.DONE });
      this.load();
    });
  }
}
