import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { ADMINISTRACION_UI, SV_ADDRESS_UI } from '@core/constants';
import type { PuntoVenta, Sucursal, UbicacionesMh } from '@core/models';
import { SessionService, UbicacionMhService } from '@core/services';
import { HistorialPanelComponent, HistorialTarget } from '../historial/historial-panel.component';

const UI = ADMINISTRACION_UI.BRANCHES;

export interface DetailTarget {
  branch: Sucursal;
  register?: PuntoVenta;
}

@Component({
  selector: 'app-ficha-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, DialogModule, HistorialPanelComponent],
  template: `
    <p-dialog [header]="title()" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" styleClass="dialog-lg">
      <dl>
        @for (row of rows(); track row.label) {
          <dt>{{ row.label }}</dt><dd>{{ row.value }}</dd>
        }
      </dl>
      @if (canSeeHistory && historyTarget(); as entity) {
        <h3>{{ ui.DETAIL.HISTORY }}</h3>
        <app-historial-panel [fixed]="entity" />
      }
      <ng-template #footer>
        <p-button type="button" [label]="ui.DETAIL.CLOSE" severity="secondary" [outlined]="true" (onClick)="closed.emit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.375rem 1rem; margin: 0; }
    dt { color: var(--p-text-muted-color); }
    dd { margin: 0; overflow-wrap: anywhere; }
    h3 { margin: 1.5rem 0 0.75rem; font-size: 1.05rem; }
  `,
})
export class FichaDialogComponent implements OnInit {
  private readonly session = inject(SessionService);
  private readonly places = inject(UbicacionMhService);
  private readonly destroyRef = inject(DestroyRef);

  readonly target = input.required<DetailTarget>();
  readonly closed = output<void>();

  protected readonly ui = UI;
  readonly canSeeHistory = this.session.can('configuracion') && this.session.isAdmin();
  readonly historyTarget = signal<HistorialTarget | null>(null);
  private readonly catalog = signal<UbicacionesMh | null>(null);

  readonly title = computed(() => UI.DETAIL.TITLE((this.target().register ?? this.target().branch).nombre));
  readonly rows = computed(() => {
    const { branch, register } = this.target();
    const none = ADMINISTRACION_UI.COMMON.NO_VALUE;
    const rows = register
      ? [
        { label: UI.DETAIL.NUMBER, value: register.codigo },
        { label: UI.DETAIL.STATUS, value: register.activo ? UI.ACTIVE : UI.INACTIVE },
        { label: UI.REGISTER_FORM.CODE, value: register.codPuntoVenta },
        { label: UI.REGISTER_FORM.CODE_MH, value: register.codPuntoVentaMH ?? none },
        { label: UI.REGISTER_FORM.PREVIEW, value: UI.REGISTER_FORM.PREVIEW_VALUE(branch.codEstable, register.codPuntoVenta) },
      ]
      : [
        { label: UI.DETAIL.SYSTEM_CODE, value: branch.codigo },
        { label: UI.DETAIL.STATUS, value: branch.activa ? UI.ACTIVE : UI.INACTIVE },
        { label: UI.FORM.TYPE, value: UI.ESTABLISHMENT_TYPES[branch.tipoEstablecimiento] },
        { label: UI.FORM.CODE, value: branch.codEstable },
        { label: UI.FORM.CODE_MH, value: branch.codEstableMH ?? none },
        { label: UI.FORM.ADDRESS, value: this.address(branch) || none },
        { label: UI.FORM.PHONE, value: branch.telefono ?? none },
        { label: UI.FORM.EMAIL, value: branch.correo ?? none },
      ];
    return rows;
  });

  ngOnInit(): void {
    const { branch, register } = this.target();
    this.historyTarget.set(register
      ? { entidad: 'PUNTO_VENTA', entidadId: register.id }
      : { entidad: 'SUCURSAL', entidadId: branch.id });
    if (!register && branch.departamento) {
      // Without the catalog the address shows only its free text.
      this.places.obtener().pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: catalog => this.catalog.set(catalog), error: () => this.catalog.set(null) });
    }
  }

  private address(branch: Sucursal): string {
    const catalog = this.catalog();
    const own = (list: UbicacionesMh['municipios'] | undefined, code: string | undefined) =>
      list?.find(item => item.departamento === branch.departamento && item.codigo === code)?.nombre;
    const department = catalog?.departamentos.find(item => item.codigo === branch.departamento)?.nombre;
    return [
      branch.complemento,
      own(catalog?.distritos, branch.distrito) && `${SV_ADDRESS_UI.DISTRICT} ${own(catalog?.distritos, branch.distrito)}`,
      own(catalog?.municipios, branch.municipio),
      department,
    ].filter(Boolean).join(', ');
  }
}
