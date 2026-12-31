import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { distinctUntilChanged, Subscription } from 'rxjs';
import { BodegaService, EstructuraEmpresaService, EtiquetaService, SessionService, WarehouseCacheService } from '@core/services';
import { COUNTRY_SUGGESTIONS, UI_MESSAGES, ALMACENES_UI } from '@core/constants';
import { MAP_UI } from '@core/constants/map.constants';
import {
  ActualizarBodegaRequest, BodegaResponse, CLEARABLE_BODEGA_FIELDS, ClearableBodegaField, CrearBodegaRequest, LabelSource, Sucursal,
} from '@core/models';
import { readApiError } from '@core/utils/api-error';
import { allowedBranches, hasCompanyScope, proposedBranch } from '@core/utils/scope-options';
import { warehouseBranchName } from '@core/utils/warehouse-branch';
import { GeoPoint, osmDirectionsUrl, osmViewUrl, toGeoPoint } from '@core/utils/geo';
import { LocationMapComponent } from '@shared/components/location-map/location-map.component';
import { WarehouseLocationComponent } from './warehouse-location.component';
import { PendingBranchComponent } from './pending-branch.component';
import { LabelPreviewDialogComponent } from '@shared/components/label-preview-dialog/label-preview-dialog.component';
import { DestinationLocationComponent } from '../../inventario/movimientos/destination-location.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';

import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { RequiereDirective, RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

type BodegaForm = FormGroup<{
  codigo: FormControl<string>;
  sucursalId: FormControl<number | null>;
  nombre: FormControl<string>;
  direccion: FormControl<string>;
  ciudad: FormControl<string>;
  pais: FormControl<string>;
  esProductoTerminado: FormControl<boolean>;
  esConsignacion: FormControl<boolean>;
  regimenTemperatura: FormControl<string>;
  tipoOperacion: FormControl<string>;
  capacidadAreaM2: FormControl<number | null>;
  capacidadVolumenM3: FormControl<number | null>;
  capacidadPesoKg: FormControl<number | null>;
  muellesCarga: FormControl<number | null>;
  telefono: FormControl<string>;
  email: FormControl<string>;
  contactoResponsable: FormControl<string>;
  horarioOperacion: FormControl<string>;
  ubicacionStandbyId: FormControl<number | null>;
  latitud: FormControl<number | null>;
  longitud: FormControl<number | null>;
}>;

type BodegaRow = BodegaResponse & {
  direccionLabel: string;
  ciudadLabel: string;
  paisLabel: string;
  productoTerminadoLabel: string;
  consignacionLabel: string;
  sucursalLabel: string;
  sucursalCode: string | null;
  editLabel: string;
  labelLabel: string;
  deactivateLabel: string;
  previewLabel: string;
  point: GeoPoint | null;
  mapUrl: string | null;
  mapLinkLabel: string;
};

const toBranchOption = (s: Sucursal) => ({ id: s.id, label: s.codEstable ? `${s.nombre} · ${s.codEstable}` : s.nombre });

type MapPreview = { name: string; address: string | null; point: GeoPoint; viewUrl: string; directionsUrl: string };

const pairedWith = (other: 'latitud' | 'longitud'): ValidatorFn =>
  control => control.value == null && control.parent?.get(other)?.value != null ? { coordinatePair: true } : null;

const BODEGA_LIMITS = {
  CODE: 30,
  NAME: 200,
  ADDRESS: 500,
  CITY: 100,
  COUNTRY: 100,
  PHONE: 30,
  EMAIL: 200,
  CONTACT: 200,
  SCHEDULE: 200,
} as const;

@Component({
  selector: 'app-bodegas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [RequiereDirective, RequiereDeshabilitarDirective, PendingBranchComponent, DestinationLocationComponent, FormFieldComponent, FormSectionComponent, LabelPreviewDialogComponent,
    ReactiveFormsModule, TableModule, ButtonModule, ConfirmDialogModule, DialogModule,
    InputTextModule, InputNumberModule, SelectModule, CheckboxModule,
    ProgressSpinnerModule, MessageModule, ToastModule, TooltipModule,
    AutoCompleteModule, TextareaModule, LocationMapComponent, WarehouseLocationComponent,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button appRequiereDeshabilitar="inventario.bodega.gestionar" [label]="ui.NEW" icon="pi pi-plus" (onClick)="abrirDialogo()" />
    </div>

    <app-pending-branch *appRequiere="'inventario.bodega.asignar_sucursal'" [branches]="branches()"
      [branchesLoading]="branchesLoading()" [branchesFailed]="branchesFailed()" [revision]="pendingRevision()"
      (retryBranches)="cargarSucursales()" (assigned)="onBranchAssigned()" />

    <section class="surface-panel">
      <div class="page-toolbar">
        <p-select class="branch-filter" [ariaLabel]="branch.FILTER_LABEL" [formControl]="branchFilter" [options]="branchOptions()"
          optionLabel="label" optionValue="id" [placeholder]="branch.FILTER_ALL" [showClear]="true" [filter]="true" filterBy="label"
          [loading]="branchesLoading()" appendTo="body" />
        @if (branchesFailed()) {
          <p-message severity="warn" [text]="branch.LOAD_ERROR" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" [text]="true" (onClick)="cargarSucursales()" />
        }
      </div>

      @if (cargando()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="3" /></div>
      } @else if (error()) {
        <p-message severity="error" [text]="error()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" [text]="true" (onClick)="cargar()" />
      } @else {
        <div>
          <p-table [value]="rows()" [rowHover]="true" [scrollable]="true" styleClass="p-datatable-sm" [attr.aria-label]="ui.LIST_LABEL">
            <ng-template pTemplate="header">
              <tr>
                <th>{{ common.CODE }}</th>
                <th>{{ common.NAME }}</th>
                <th>{{ branch.COLUMN }}</th>
                <th>{{ ui.ADDRESS }}</th>
                <th>{{ ui.CITY }}</th>
                <th>{{ ui.COUNTRY }}</th>
                <th>
                  {{ ui.FINISHED_PRODUCT_SHORT }}
                  <i class="pi pi-info-circle info-icon" [pTooltip]="ui.FINISHED_PRODUCT_TOOLTIP" tooltipPosition="top"></i>
                </th>
                <th>
                  {{ ui.CONSIGNMENT }}
                  <i class="pi pi-info-circle info-icon" [pTooltip]="ui.CONSIGNMENT_TOOLTIP" tooltipPosition="top"></i>
                </th>
                <th>{{ map.COLUMN }}</th>
                <th style="width: 12rem"></th>
              </tr>
            </ng-template>
            <ng-template pTemplate="body" let-b>
              <tr>
                <td><code>{{ b.codigo }}</code></td>
                <td>{{ b.nombre }}</td>
                <td>
                  {{ b.sucursalLabel }}
                  @if (b.sucursalCode) { <code class="branch-code">{{ b.sucursalCode }}</code> }
                </td>
                <td>{{ b.direccionLabel }}</td>
                <td>{{ b.ciudadLabel }}</td>
                <td>{{ b.paisLabel }}</td>
                <td>{{ b.productoTerminadoLabel }}</td>
                <td>{{ b.consignacionLabel }}</td>
                <td class="map-cell">
                  @if (b.mapUrl) {
                    <a [href]="b.mapUrl" target="_blank" rel="noopener noreferrer" [attr.aria-label]="b.mapLinkLabel">{{ map.VIEW }}</a>
                  } @else {
                    <span class="unlocated">{{ map.NOT_LOCATED }}</span>
                  }
                </td>
                <td>
                  <div class="action-buttons">
                    @if (b.point) {
                      <p-button
                        icon="pi pi-map"
                        [text]="true"
                        [rounded]="true"
                        severity="secondary"
                        [ariaLabel]="b.previewLabel"
                        [pTooltip]="map.PREVIEW_ACTION"
                        tooltipPosition="top"
                        (onClick)="openPreview(b)"
                      />
                    }
                    <p-button *appRequiere="'inventario.etiqueta.imprimir'"
                      icon="pi pi-qrcode"
                      [text]="true"
                      [rounded]="true"
                      severity="secondary"
                      [ariaLabel]="b.labelLabel"
                      [pTooltip]="ui.LABEL_ACTION"
                      tooltipPosition="top"
                      (onClick)="abrirEtiqueta(b)"
                    />
                    <p-button appRequiereDeshabilitar="inventario.bodega.gestionar"
                      icon="pi pi-pencil"
                      [ariaLabel]="b.editLabel"
                      [text]="true"
                      [rounded]="true"
                      severity="secondary"
                      [requiereAyuda]="common.EDIT"
                   
                      (onClick)="abrirEdicion(b)"
                    />
                    <p-button appRequiereDeshabilitar="inventario.bodega.gestionar"
                      icon="pi pi-trash"
                      [ariaLabel]="b.deactivateLabel"
                      [text]="true"
                      [rounded]="true"
                      severity="danger"
                      [requiereAyuda]="common.DEACTIVATE"
                   
                      (onClick)="confirmarDesactivar(b)"
                    />
                  </div>
                </td>
              </tr>
            </ng-template>
            <ng-template pTemplate="emptymessage">
              <tr><td colspan="10" class="empty-msg">{{ emptyText() }}</td></tr>
            </ng-template>
          </p-table>
        </div>
      }
    </section>

    <app-label-preview-dialog [(visible)]="labelVisible" [title]="labelTitle()" [source]="labelSource()" />

    <p-dialog [header]="previewTitle()" [(visible)]="previewVisible" [modal]="true" [draggable]="false" [dismissableMask]="true"
      styleClass="dialog-md" (onHide)="preview.set(null)">
      @if (preview(); as place) {
        <div class="preview">
          <app-location-map [latitude]="place.point.lat" [longitude]="place.point.lng" [label]="map.VIEW_LABEL(place.name)" />
          @if (place.address) { <p>{{ place.address }}</p> }
          <p class="coordinates"><code>{{ place.point.lat }}, {{ place.point.lng }}</code></p>
          <div class="preview-links">
            <a [href]="place.viewUrl" target="_blank" rel="noopener noreferrer">
              <i class="pi pi-external-link" aria-hidden="true"></i> {{ map.VIEW }} <span class="sr-only">{{ map.NEW_TAB }}</span>
            </a>
            <a [href]="place.directionsUrl" target="_blank" rel="noopener noreferrer">
              <i class="pi pi-directions" aria-hidden="true"></i> {{ map.DIRECTIONS }} <span class="sr-only">{{ map.NEW_TAB }}</span>
            </a>
          </div>
        </div>
      }
      <ng-template pTemplate="footer">
        <p-button [label]="map.CLOSE" [text]="true" severity="secondary" (onClick)="previewVisible = false" />
      </ng-template>
    </p-dialog>

    <p-dialog
      [header]="editingId() ? ui.EDIT_TITLE : ui.NEW_TITLE"
      [(visible)]="dialogoVisible"
      [modal]="true"
      [draggable]="false"
      styleClass="dialog-lg"
      (onHide)="resetDialog()"
    >
      <form class="form" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        @if (saveError()) {
          <p-message class="form-alert" severity="error" [text]="saveError()!" />
        }

        <app-form-section [heading]="ui.SECTIONS.IDENTITY" [description]="ui.SECTIONS.IDENTITY_HELP">
          <div class="form-grid">
            <app-form-field [label]="common.CODE" for="bodega-codigo" [error]="errors.of('codigo')" [control]="form.controls.codigo"
              [hint]="editingId() ? 'El código no se puede cambiar.' : codeHelp">
              <input id="bodega-codigo" pInputText formControlName="codigo" [readonly]="!!editingId()" maxlength="30"
                [placeholder]="ui.PLACEHOLDERS.CODE" autocomplete="off" (input)="normalizeCode()" />
            </app-form-field>
            <app-form-field [label]="common.NAME" for="bodega-nombre" [error]="errors.of('nombre')" [control]="form.controls.nombre">
              <input id="bodega-nombre" pInputText formControlName="nombre" maxlength="200" [placeholder]="ui.PLACEHOLDERS.NAME" />
            </app-form-field>
            <app-form-field class="span-full" [label]="branch.COLUMN" for="bodega-sucursal" [control]="form.controls.sucursalId"
              [hint]="branchHint()" [error]="branchError() ?? errors.of('sucursalId')">
              <p-select inputId="bodega-sucursal" formControlName="sucursalId" [options]="dialogBranchOptions()" optionLabel="label"
                optionValue="id" [placeholder]="branchPlaceholder()" [filter]="true" filterBy="label" [loading]="branchesLoading()"
                appendTo="body" (onChange)="branchError.set(null)" />
            </app-form-field>
            @if (branchesFailed()) {
              <div class="span-full branch-failed">
                <p-message severity="warn" [text]="branchFallback()" />
                <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" [text]="true" (onClick)="cargarSucursales()" />
              </div>
            }
            <app-form-field [label]="ui.OPERATION_TYPE" for="bodega-tipo-operacion" [error]="errors.of('tipoOperacion')">
              <p-select inputId="bodega-tipo-operacion" formControlName="tipoOperacion" [options]="tipoOperacionOpciones"
                optionLabel="label" optionValue="value" [placeholder]="common.UNDEFINED" [showClear]="true" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.TEMPERATURE" for="bodega-regimen" [error]="errors.of('regimenTemperatura')">
              <p-select inputId="bodega-regimen" formControlName="regimenTemperatura" [options]="regimenOpciones"
                optionLabel="label" optionValue="value" [placeholder]="common.UNDEFINED" [showClear]="true" appendTo="body" />
            </app-form-field>
          </div>
        </app-form-section>

        <app-form-section [heading]="ui.SECTIONS.CONTACT" [description]="ui.SECTIONS.CONTACT_HELP">
          <div class="form-grid">
            <app-form-field class="span-full" [label]="ui.ADDRESS" for="bodega-direccion" [error]="errors.of('direccion')" [control]="form.controls.direccion">
              <textarea id="bodega-direccion" pTextarea formControlName="direccion" rows="2" maxlength="500"
                [placeholder]="ui.PLACEHOLDERS.ADDRESS" autocomplete="street-address"></textarea>
            </app-form-field>
            <app-form-field [label]="ui.CITY" for="bodega-ciudad" [error]="errors.of('ciudad')" [control]="form.controls.ciudad">
              <input id="bodega-ciudad" pInputText formControlName="ciudad" maxlength="100" [placeholder]="ui.PLACEHOLDERS.CITY"
                autocomplete="address-level2" />
            </app-form-field>
            <app-form-field [label]="ui.COUNTRY" for="bodega-pais" [error]="errors.of('pais')" [hint]="countryHelp">
              <p-autocomplete inputId="bodega-pais" formControlName="pais" [suggestions]="filteredCountrySuggestions()"
                (completeMethod)="filterCountrySuggestions($event)" [dropdown]="true" dropdownIcon="pi pi-chevron-down"
                [placeholder]="ui.PLACEHOLDERS.COUNTRY" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.CONTACT_PERSON" for="bodega-responsable" [error]="errors.of('contactoResponsable')" [control]="form.controls.contactoResponsable">
              <input id="bodega-responsable" pInputText formControlName="contactoResponsable" maxlength="200"
                [placeholder]="ui.PLACEHOLDERS.CONTACT_PERSON" />
            </app-form-field>
            <app-form-field [label]="ui.PHONE" for="bodega-telefono" [error]="errors.of('telefono')" [control]="form.controls.telefono">
              <input id="bodega-telefono" pInputText type="tel" formControlName="telefono" maxlength="30"
                [placeholder]="ui.PLACEHOLDERS.PHONE" autocomplete="tel" />
            </app-form-field>
            <app-form-field [label]="ui.EMAIL" for="bodega-email" [error]="errors.of('email')" [control]="form.controls.email">
              <input id="bodega-email" pInputText type="email" formControlName="email" maxlength="200"
                [placeholder]="ui.PLACEHOLDERS.EMAIL" autocomplete="email" />
            </app-form-field>
            <app-form-field [label]="ui.SCHEDULE" for="bodega-horario" [error]="errors.of('horarioOperacion')" [control]="form.controls.horarioOperacion">
              <input id="bodega-horario" pInputText formControlName="horarioOperacion" maxlength="200"
                [placeholder]="ui.PLACEHOLDERS.SCHEDULE" />
            </app-form-field>
            @if (formOpen()) {
              <app-warehouse-location class="span-full" [latitude]="form.controls.latitud" [longitude]="form.controls.longitud"
                [address]="form.controls.direccion" />
            }
            <app-form-field [label]="ui.LATITUDE" for="bodega-latitud" [error]="errors.of('latitud')" [control]="form.controls.latitud"
              [hint]="ui.COORDINATES_HINT" [messages]="coordinateMessages">
              <p-inputnumber inputId="bodega-latitud" formControlName="latitud" [min]="-90" [max]="90" [maxFractionDigits]="7"
                [useGrouping]="false" />
            </app-form-field>
            <app-form-field [label]="ui.LONGITUDE" for="bodega-longitud" [error]="errors.of('longitud')" [control]="form.controls.longitud"
              [messages]="coordinateMessages">
              <p-inputnumber inputId="bodega-longitud" formControlName="longitud" [min]="-180" [max]="180" [maxFractionDigits]="7"
                [useGrouping]="false" />
            </app-form-field>
          </div>
        </app-form-section>

        <app-form-section [heading]="ui.SECTIONS.OPERATION" [description]="ui.SECTIONS.OPERATION_HELP">
          <div class="form-grid">
            <div class="form-check">
              <p-checkbox inputId="bodega-producto-terminado" formControlName="esProductoTerminado" [binary]="true" />
              <label for="bodega-producto-terminado">{{ ui.FINISHED_PRODUCT }}
                <span class="field-hint">{{ ui.FINISHED_PRODUCT_HINT }}</span>
              </label>
            </div>
            <div class="form-check">
              <p-checkbox inputId="bodega-consignacion" formControlName="esConsignacion" [binary]="true" />
              <label for="bodega-consignacion">{{ ui.CONSIGNMENT }}
                <span class="field-hint">{{ ui.CONSIGNMENT_HINT }}</span>
              </label>
            </div>
          </div>
          <div class="form-grid form-grid--4">
            <app-form-field [label]="ui.AREA" for="bodega-area" [error]="errors.of('capacidadAreaM2')">
              <p-inputnumber inputId="bodega-area" formControlName="capacidadAreaM2" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.AREA" />
            </app-form-field>
            <app-form-field [label]="ui.VOLUME" for="bodega-volumen" [error]="errors.of('capacidadVolumenM3')">
              <p-inputnumber inputId="bodega-volumen" formControlName="capacidadVolumenM3" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.VOLUME" />
            </app-form-field>
            <app-form-field [label]="ui.WEIGHT" for="bodega-peso" [error]="errors.of('capacidadPesoKg')">
              <p-inputnumber inputId="bodega-peso" formControlName="capacidadPesoKg" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.WEIGHT" />
            </app-form-field>
            <app-form-field [label]="ui.DOCKS" for="bodega-muelles" [error]="errors.of('muellesCarga')">
              <p-inputnumber inputId="bodega-muelles" formControlName="muellesCarga" [min]="0" [maxFractionDigits]="0" [placeholder]="ui.PLACEHOLDERS.DOCKS" />
            </app-form-field>
          </div>
          @if (editingId(); as id) {
            <div class="form-grid">
              <app-form-field class="span-full" [label]="ui.STANDBY" for="bodega-standby" [error]="errors.of('ubicacionStandbyId')" [hint]="ui.STANDBY_HINT">
                <app-destination-location inputId="bodega-standby" [control]="form.controls.ubicacionStandbyId" [bodegaId]="id"
                  [label]="ui.STANDBY" [placeholder]="ui.STANDBY_PLACEHOLDER" [hint]="false" [clearable]="false" />
              </app-form-field>
            </div>
          }
        </app-form-section>
      </form>
      <ng-template pTemplate="footer">
        <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="dialogoVisible = false" />
        <p-button [label]="editingId() ? common.SAVE : common.CREATE" icon="pi pi-check" (onClick)="guardar()" [loading]="guardando()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .branch-filter { min-width: min(18rem, 100%); }
    td code { white-space: nowrap; }
    .branch-code { margin-left: 0.4rem; color: var(--p-text-muted-color); }
    .branch-failed { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .map-cell { white-space: nowrap; }
    .map-cell a, .preview-links a { color: var(--p-primary-color); }
    .unlocated, .coordinates { color: var(--p-text-muted-color); }
    .preview p { overflow-wrap: anywhere; }
    .preview-links { display: flex; flex-wrap: wrap; gap: 1.25rem; }
    .info-icon { font-size: 0.8rem; color: var(--p-text-muted-color); cursor: help; margin-left: 0.3rem; }
  `],
})
export class BodegasPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = ALMACENES_UI.BODEGAS;
  readonly common = ALMACENES_UI.COMMON;
  readonly branch = ALMACENES_UI.BODEGAS.BRANCH;
  readonly map = MAP_UI;
  readonly coordinateMessages = { coordinatePair: MAP_UI.PAIR_REQUIRED };
  private readonly bodegaService = inject(BodegaService);
  private readonly structure = inject(EstructuraEmpresaService);
  private readonly labels = inject(EtiquetaService);
  private readonly session = inject(SessionService);
  private readonly warehouseCache = inject(WarehouseCacheService);
  private listRequest?: Subscription;
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  // Establishment code of the branch a new warehouse was asked for, from `?nuevaEn=`.
  private requestedBranch: string | null = null;

  // Moves when an edit may have changed which warehouses are still without a branch.
  readonly pendingRevision = signal(0);
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  readonly codeHelp = UI_MESSAGES.BODEGA_CODE_HELP;
  readonly countryHelp = UI_MESSAGES.BODEGA_COUNTRY_HELP;
  readonly countrySuggestions = [...COUNTRY_SUGGESTIONS];
  readonly filteredCountrySuggestions = signal<string[]>([...COUNTRY_SUGGESTIONS]);
  readonly bodegas = signal<BodegaResponse[]>([]);
  readonly branches = signal<Sucursal[]>([]);
  readonly branchesLoading = signal(false);
  readonly branchesFailed = signal(false);
  readonly branchOptions = computed(() => this.branches().map(toBranchOption));
  // The server only accepts a branch within the scope and, with an active branch, that one.
  private readonly reachable = computed(() => {
    const active = this.session.branchId();
    return allowedBranches(this.branches(), this.session.scope()).filter(s => active === null || s.id === active);
  });
  // Without the list of branches only a member of the whole company may leave the choice to the server.
  private readonly mayOmitBranch = computed(() => hasCompanyScope(this.session.scope()) && this.session.branchId() === null);
  private readonly editing = signal<BodegaResponse | null>(null);
  // An assigned branch that is no longer active must still be shown as the current one.
  readonly dialogBranchOptions = computed(() => {
    const current = this.editing()?.sucursal;
    const options = this.reachable().map(toBranchOption);
    if (!current?.asignada || current.id == null || options.some(o => o.id === current.id)) return options;
    return [{ id: current.id, label: warehouseBranchName(current) }, ...options];
  });
  readonly branchHint = computed(() => {
    const bodega = this.editing();
    if (!bodega) {
      if (this.session.scope()?.bodegas.modo === 'LISTA') return this.branch.WAREHOUSE_SCOPE_HINT;
      return this.session.branchId() === null ? this.branch.CREATE_HINT : this.branch.ACTIVE_HINT;
    }
    return bodega.sucursal?.asignada ? this.branch.CHANGE_HINT : this.branch.FIRST_HINT;
  });
  readonly branchPlaceholder = computed(() => {
    const bodega = this.editing();
    return bodega && !bodega.sucursal?.asignada ? this.branch.UNASSIGNED : this.branch.PLACEHOLDER;
  });
  readonly branchFallback = computed(() => {
    const creating = this.mayOmitBranch() ? this.branch.CREATE_FALLBACK : this.branch.CREATE_BLOCKED;
    return `${this.branch.LOAD_ERROR} ${this.editing() ? this.branch.EDIT_FALLBACK : creating}`;
  });
  readonly branchError = signal<string | null>(null);
  readonly filteredBranch = signal<number | null>(null);
  readonly emptyText = computed(() => this.filteredBranch() == null ? this.ui.EMPTY : this.branch.EMPTY_FILTERED);
  readonly branchFilter = new FormControl<number | null>(null);
  readonly labelVisible = signal(false);
  readonly labelSource = signal<LabelSource | null>(null);
  readonly labelTitle = signal('');
  readonly preview = signal<MapPreview | null>(null);
  readonly previewTitle = computed(() => {
    const place = this.preview();
    return place ? MAP_UI.DIALOG_TITLE(place.name) : '';
  });
  previewVisible = false;
  readonly rows = computed<BodegaRow[]>(() => {
    const codes = new Map(this.branches().map(s => [s.id, s.codEstable]));
    return this.bodegas().map(item => {
      const point = toGeoPoint(item.latitud, item.longitud);
      return {
        ...item,
        point,
        mapUrl: point && osmViewUrl(point),
        mapLinkLabel: `${MAP_UI.VIEW}: ${item.codigo} · ${item.nombre} ${MAP_UI.NEW_TAB}`,
        previewLabel: this.ui.ROW_ACTION(MAP_UI.PREVIEW_ACTION, `${item.codigo} · ${item.nombre}`),
        sucursalLabel: warehouseBranchName(item.sucursal),
        sucursalCode: item.sucursal?.asignada && item.sucursal.id != null ? codes.get(item.sucursal.id) ?? null : null,
        editLabel: this.ui.ROW_ACTION(this.common.EDIT, `${item.codigo} · ${item.nombre}`),
        labelLabel: this.ui.ROW_ACTION(this.ui.LABEL_ACTION, `${item.codigo} · ${item.nombre}`),
        deactivateLabel: this.ui.ROW_ACTION(this.common.DEACTIVATE, `${item.codigo} · ${item.nombre}`),
        direccionLabel: item.direccion || this.emptyValue,
        ciudadLabel: item.ciudad || this.emptyValue,
        paisLabel: item.pais || this.emptyValue,
        productoTerminadoLabel: item.esProductoTerminado ? this.common.YES : this.common.NO,
        consignacionLabel: item.esConsignacion ? this.common.YES : this.common.NO,
      };
    });
  });
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly submitted = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly editingId = signal<number | null>(null);

  dialogoVisible = false;
  // Dialog content is created with the page: the map waits for the dialog and starts fresh each time.
  readonly formOpen = signal(false);

  readonly form: BodegaForm = new FormGroup({
    sucursalId: new FormControl<number | null>(null),
    codigo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(BODEGA_LIMITS.CODE)],
    }),
    nombre: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, notBlank, Validators.maxLength(BODEGA_LIMITS.NAME)],
    }),
    direccion: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.ADDRESS)] }),
    ciudad: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.CITY)] }),
    pais: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.COUNTRY)] }),
    esProductoTerminado: new FormControl(false, { nonNullable: true }),
    esConsignacion: new FormControl(false, { nonNullable: true }),
    regimenTemperatura: new FormControl('', { nonNullable: true }),
    tipoOperacion: new FormControl('', { nonNullable: true }),
    capacidadAreaM2: new FormControl<number | null>(null),
    capacidadVolumenM3: new FormControl<number | null>(null),
    capacidadPesoKg: new FormControl<number | null>(null),
    muellesCarga: new FormControl<number | null>(null),
    telefono: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.PHONE)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.EMAIL), Validators.email] }),
    contactoResponsable: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.CONTACT)] }),
    horarioOperacion: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.SCHEDULE)] }),
    ubicacionStandbyId: new FormControl<number | null>(null),
    latitud: new FormControl<number | null>(null, pairedWith('longitud')),
    longitud: new FormControl<number | null>(null, pairedWith('latitud')),
  });

  readonly errors = serverFieldErrors([this.form]);
  readonly regimenOpciones = [...ALMACENES_UI.BODEGAS.TEMPERATURE_OPTIONS];
  readonly tipoOperacionOpciones = [...ALMACENES_UI.BODEGAS.OPERATION_TYPE_OPTIONS];

  ngOnInit(): void {
    this.branchFilter.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.filteredBranch.set(id);
      this.cargar();
    });
    const { latitud, longitud } = this.form.controls;
    // Each coordinate is validated against the other one.
    for (const [changed, other] of [[latitud, longitud], [longitud, latitud]]) {
      changed.valueChanges.pipe(distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
        .subscribe(() => other.updateValueAndValidity());
    }
    this.requestedBranch = this.route.snapshot.queryParamMap.get('nuevaEn');
    this.cargarSucursales();
    this.cargar();
  }

  cargarSucursales(): void {
    this.branchesLoading.set(true);
    this.branchesFailed.set(false);
    this.requireBranch();
    this.structure.list(false).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.branches.set(list);
        this.branchesLoading.set(false);
        this.selectDefaultBranch();
        this.openRequested();
      },
      error: () => {
        this.branchesFailed.set(true);
        this.branchesLoading.set(false);
        this.requireBranch();
      },
    });
  }

  abrirEtiqueta(bodega: BodegaResponse): void {
    this.labelTitle.set(this.ui.LABEL_TITLE(`${bodega.codigo} · ${bodega.nombre}`));
    this.labelSource.set(this.labels.bodega(bodega.id, `bodega-${bodega.codigo}`));
    this.labelVisible.set(true);
  }

  openPreview(bodega: BodegaRow): void {
    if (!bodega.point) return;
    this.preview.set({
      name: `${bodega.codigo} · ${bodega.nombre}`,
      address: bodega.direccion || null,
      point: bodega.point,
      viewUrl: osmViewUrl(bodega.point),
      directionsUrl: osmDirectionsUrl(bodega.point),
    });
    this.previewVisible = true;
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.listRequest?.unsubscribe();
    this.listRequest = this.bodegaService.listar(this.filteredBranch() ?? undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        this.bodegas.set(data);
        this.cargando.set(false);
      },
      error: (err: unknown) => {
        this.error.set(readApiError(err).mensajeServidor ?? UI_MESSAGES.LOAD_BODEGAS);
        this.cargando.set(false);
      },
    });
  }

  abrirDialogo(): void {
    this.resetDialog();
    this.requireBranch();
    this.selectDefaultBranch();
    this.filteredCountrySuggestions.set(this.countrySuggestions);
    this.dialogoVisible = true;
    this.formOpen.set(true);
  }

  abrirEdicion(bodega: BodegaResponse): void {
    this.resetDialog();
    this.editingId.set(bodega.id);
    this.editing.set(bodega);
    this.requireBranch();
    this.form.patchValue({
      // Left empty when unassigned, so an unrelated edit does not assign a branch.
      sucursalId: bodega.sucursal?.asignada ? bodega.sucursal.id ?? null : null,
      codigo: bodega.codigo,
      nombre: bodega.nombre,
      direccion: bodega.direccion ?? '',
      ciudad: bodega.ciudad ?? '',
      pais: bodega.pais ?? '',
      esProductoTerminado: bodega.esProductoTerminado ?? false,
      esConsignacion: bodega.esConsignacion ?? false,
      regimenTemperatura: bodega.regimenTemperatura ?? '',
      tipoOperacion: bodega.tipoOperacion ?? '',
      capacidadAreaM2: bodega.capacidadAreaM2 ?? null,
      capacidadVolumenM3: bodega.capacidadVolumenM3 ?? null,
      capacidadPesoKg: bodega.capacidadPesoKg ?? null,
      muellesCarga: bodega.muellesCarga ?? null,
      telefono: bodega.telefono ?? '',
      email: bodega.email ?? '',
      contactoResponsable: bodega.contactoResponsable ?? '',
      horarioOperacion: bodega.horarioOperacion ?? '',
      ubicacionStandbyId: bodega.ubicacionStandbyId ?? null,
      latitud: bodega.latitud ?? null,
      longitud: bodega.longitud ?? null,
    });
    this.filteredCountrySuggestions.set(this.countrySuggestions);
    this.dialogoVisible = true;
    this.formOpen.set(true);
  }

  guardar(): void {
    this.submitted.set(true);
    this.saveError.set(null);
    this.branchError.set(null);
    this.errors.clear();

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }

    this.guardando.set(true);
    const id = this.editingId();

    if (id) {
      this.bodegaService.actualizar(id, this.buildUpdateRequest()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.dialogoVisible = false;
          this.guardando.set(false);
          this.messageService.add({ severity: 'success', summary: this.ui.UPDATED, detail: UI_MESSAGES.UPDATE_BODEGA_SUCCESS });
          this.resetDialog();
          this.pendingRevision.update(n => n + 1);
          this.warehouseCache.loadBodegas(true);
          this.cargar();
        },
        error: (err: unknown) => this.showSaveError(err, UI_MESSAGES.UPDATE_BODEGA),
      });
    } else {
      this.bodegaService.crear(this.buildCreateRequest()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.dialogoVisible = false;
          this.guardando.set(false);
          this.messageService.add({ severity: 'success', summary: this.ui.CREATED, detail: UI_MESSAGES.CREATE_BODEGA_SUCCESS });
          this.resetDialog();
          this.warehouseCache.loadBodegas(true);
          this.cargar();
        },
        error: (err: unknown) => this.showSaveError(err, UI_MESSAGES.CREATE_BODEGA),
      });
    }
  }

  confirmarDesactivar(bodega: BodegaResponse): void {
    this.confirmationService.confirm({
      message: UI_MESSAGES.DEACTIVATE_BODEGA_CONFIRM,
      header: this.common.DEACTIVATE_TITLE(bodega.nombre),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.common.DEACTIVATE,
      rejectLabel: this.common.CANCEL,
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.desactivar(bodega.id),
    });
  }

  resetDialog(): void {
    this.form.reset({
      sucursalId: null, codigo: '', nombre: '', direccion: '', ciudad: '', pais: '',
      esProductoTerminado: false, esConsignacion: false,
      regimenTemperatura: '', tipoOperacion: '',
      capacidadAreaM2: null, capacidadVolumenM3: null, capacidadPesoKg: null, muellesCarga: null,
      telefono: '', email: '', contactoResponsable: '', horarioOperacion: '', ubicacionStandbyId: null,
      latitud: null, longitud: null,
    });
    this.filteredCountrySuggestions.set(this.countrySuggestions);
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.submitted.set(false);
    this.saveError.set(null);
    this.branchError.set(null);
    this.editingId.set(null);
    this.editing.set(null);
    this.formOpen.set(false);
  }

  normalizeCode(): void {
    const control = this.form.controls.codigo;
    const normalizedValue = control.value.toUpperCase().replace(/\s+/g, '-');

    if (normalizedValue !== control.value) {
      control.setValue(normalizedValue, { emitEvent: false });
    }
  }

  filterCountrySuggestions(event: { query?: string }): void {
    const query = (event.query ?? '').trim().toLocaleLowerCase();

    if (!query) {
      this.filteredCountrySuggestions.set(this.countrySuggestions);
      return;
    }

    this.filteredCountrySuggestions.set(
      this.countrySuggestions.filter(country => country.toLocaleLowerCase().includes(query)),
    );
  }

  private desactivar(id: number): void {
    this.bodegaService.desactivar(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: this.ui.DEACTIVATED, detail: UI_MESSAGES.DEACTIVATE_BODEGA_SUCCESS });
        this.warehouseCache.loadBodegas(true);
        this.cargar();
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: this.common.ERROR, detail: err?.userMessage ?? UI_MESSAGES.DEACTIVATE_BODEGA });
      },
    });
  }

  onBranchAssigned(): void {
    this.warehouseCache.loadBodegas(true);
    this.cargar();
  }

  private openRequested(): void {
    const code = this.requestedBranch;
    if (!code) return;
    this.requestedBranch = null;
    // Removed from the URL so a reload does not open the dialog again.
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: { nuevaEn: null }, queryParamsHandling: 'merge', replaceUrl: true,
    });
    this.abrirDialogo();
    const asked = this.reachable().find(s => s.codEstable === code);
    this.form.controls.sucursalId.setValue(asked?.id ?? null);
    if (!asked) this.branchError.set(this.branch.REQUESTED_NOT_FOUND);
  }

  private selectDefaultBranch(): void {
    const control = this.form.controls.sucursalId;
    if (this.editingId() || control.value != null) return;
    const reachable = this.reachable();
    control.setValue(proposedBranch(reachable, this.session.branchId()) ?? (reachable.length === 1 ? reachable[0].id : null));
  }

  private requireBranch(): void {
    const control = this.form.controls.sucursalId;
    const required = !this.editingId() && !(this.branchesFailed() && this.mayOmitBranch());
    control.setValidators(required ? Validators.required : null);
    control.updateValueAndValidity();
  }

  // INV-SUC-001 and 002 are about the chosen branch, so they show on its field.
  private showSaveError(err: unknown, fallback: string): void {
    const { codigo, mensaje, mensajeServidor } = readApiError(err);
    if (codigo === 'INV-SUC-001' || codigo === 'INV-SUC-002') {
      this.branchError.set(mensaje);
      document.getElementById('bodega-sucursal')?.focus();
    } else {
      this.saveError.set(mensajeServidor ? mensaje : fallback);
      if (this.errors.show(err)) focusFirstError(this.injector);
    }
    this.guardando.set(false);
  }

  private changedBranch(): number | undefined {
    const value = this.form.controls.sucursalId.value;
    const current = this.editing()?.sucursal;
    return value == null || (current?.asignada && current.id === value) ? undefined : value;
  }

  private buildCreateRequest(): CrearBodegaRequest {
    const v = this.form.getRawValue();
    return {
      codigo: v.codigo.trim().toUpperCase(),
      sucursalId: v.sucursalId ?? undefined,
      nombre: v.nombre.trim(),
      direccion: this.opt(v.direccion), ciudad: this.opt(v.ciudad), pais: this.opt(v.pais),
      esProductoTerminado: v.esProductoTerminado, esConsignacion: v.esConsignacion,
      regimenTemperatura: this.opt(v.regimenTemperatura),
      tipoOperacion: this.opt(v.tipoOperacion),
      capacidadAreaM2: v.capacidadAreaM2 ?? undefined,
      capacidadVolumenM3: v.capacidadVolumenM3 ?? undefined,
      capacidadPesoKg: v.capacidadPesoKg ?? undefined,
      muellesCarga: v.muellesCarga ?? undefined,
      telefono: this.opt(v.telefono),
      email: this.opt(v.email),
      contactoResponsable: this.opt(v.contactoResponsable),
      horarioOperacion: this.opt(v.horarioOperacion),
      latitud: v.latitud ?? undefined,
      longitud: v.longitud ?? undefined,
    };
  }

  private buildUpdateRequest(): ActualizarBodegaRequest {
    const v = this.form.getRawValue();
    const request: ActualizarBodegaRequest = {
      ubicacionStandbyId: v.ubicacionStandbyId ?? undefined,
      sucursalId: this.changedBranch(),
      nombre: v.nombre.trim(),
      direccion: this.opt(v.direccion), ciudad: this.opt(v.ciudad), pais: this.opt(v.pais),
      esProductoTerminado: v.esProductoTerminado, esConsignacion: v.esConsignacion,
      regimenTemperatura: this.opt(v.regimenTemperatura),
      tipoOperacion: this.opt(v.tipoOperacion),
      capacidadAreaM2: v.capacidadAreaM2 ?? undefined,
      capacidadVolumenM3: v.capacidadVolumenM3 ?? undefined,
      capacidadPesoKg: v.capacidadPesoKg ?? undefined,
      muellesCarga: v.muellesCarga ?? undefined,
      telefono: this.opt(v.telefono),
      email: this.opt(v.email),
      contactoResponsable: this.opt(v.contactoResponsable),
      horarioOperacion: this.opt(v.horarioOperacion),
      latitud: v.latitud ?? undefined,
      longitud: v.longitud ?? undefined,
    };
    const limpiar = this.clearedFields(request);
    return limpiar.length ? { ...request, limpiar } : request;
  }

  /** What was stored and is now empty; an absent field would leave the old value in place. */
  private clearedFields(request: ActualizarBodegaRequest): ClearableBodegaField[] {
    const stored = this.editing();
    if (!stored) return [];
    const had = (value: unknown) => value != null && value !== '';
    return CLEARABLE_BODEGA_FIELDS.filter(field => had(stored[field]) && request[field] === undefined);
  }

  // A cleared p-select writes null even into a non-nullable control.
  private opt(value: string | null): string | undefined {
    const t = value?.trim();
    return t || undefined;
  }
}
