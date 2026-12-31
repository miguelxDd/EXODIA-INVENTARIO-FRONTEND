import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TabsModule } from 'primeng/tabs';
import { ToastModule } from 'primeng/toast';
import { TreeTableModule, TreeTableNodeExpandEvent, TreeTableNodeCollapseEvent, TreeTableNodeSelectEvent } from 'primeng/treetable';
import { ESTRUCTURA_UI, LOCATIONS_UI } from '@core/constants';
import { BodegaResponse, GeneracionEstructuraResponse, LabelOwner, LabelSource, NodoArbolResponse, NodoResponse, UbicacionResponse } from '@core/models';
import { ScopeOptionsService, EtiquetaService, StructureService, UbicacionService, WarehouseCacheService } from '@core/services';
import { LocationFormDialogComponent } from '../ubicaciones/location-form-dialog.component';
import { LocationListComponent } from '../ubicaciones/location-list.component';
import { ReplaceLabelDialogComponent } from '../ubicaciones/replace-label-dialog.component';
import { WarehouseLabelsDialogComponent } from '../ubicaciones/warehouse-labels-dialog.component';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { allowedChildTypes } from '@core/utils/structure-hierarchy';
import { StructureTreeNode, buildTreeNodes, findNode, findTreeNode, initialExpansion, pathTo } from '@core/utils/structure-tree';
import { LabelPreviewDialogComponent } from '@shared/components/label-preview-dialog/label-preview-dialog.component';
import { StructureBatchLabelsDialogComponent } from './structure-batch-labels-dialog.component';
import { StructureGeneratorDialogComponent } from './structure-generator-dialog.component';
import { StructureNodeDetailComponent } from './structure-node-detail.component';
import { StructureNodeDialogComponent } from './structure-node-dialog.component';
import { warehouseOptions as toWarehouseOptions } from '@core/utils/warehouse-branch';
import { RequiereDirective, RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

const UI = ESTRUCTURA_UI;

type View = 'estructura' | 'ubicaciones';

interface LabelTarget {
  readonly owner: LabelOwner;
  readonly id: number;
  readonly code: string;
}

const positiveId = (value: string | null): number | null => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

@Component({
  selector: 'app-estructura-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [RequiereDirective, RequiereDeshabilitarDirective, 
    ReactiveFormsModule, FormsModule, ButtonModule, CheckboxModule, ConfirmDialogModule, MessageModule, ProgressSpinnerModule,
    SelectModule, TagModule, ToastModule, TreeTableModule, LabelPreviewDialogComponent, StructureBatchLabelsDialogComponent,
    StructureGeneratorDialogComponent, StructureNodeDetailComponent, StructureNodeDialogComponent, RouterLink, TabsModule,
    LocationFormDialogComponent, LocationListComponent, ReplaceLabelDialogComponent, WarehouseLabelsDialogComponent,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ pageUi.TITLE }}</h1>
        <p>{{ pageUi.SUBTITLE }}</p>
      </div>
      <div class="header-actions">
        <p-button *appRequiere="'inventario.etiqueta.imprimir'" type="button" [label]="pageUi.LABEL_WAREHOUSE" icon="pi pi-print" severity="secondary" [outlined]="true"
          [disabled]="!warehouse()" (onClick)="allLabelsVisible.set(true)" />
        @if (view() === 'estructura') {
          <p-button appRequiereDeshabilitar="inventario.estructura.gestionar" type="button" [label]="ui.GENERATE" icon="pi pi-sitemap" severity="secondary" [outlined]="true"
            [disabled]="!bodegaId()" (onClick)="generatorVisible.set(true)" />
          <p-button appRequiereDeshabilitar="inventario.estructura.gestionar" type="button" [label]="ui.NEW_ROOT" icon="pi pi-plus" severity="secondary" [outlined]="true"
            [disabled]="!bodegaId()" (onClick)="openRootDialog()" />
        }
        <p-button appRequiereDeshabilitar="inventario.ubicacion.gestionar" type="button" [label]="pageUi.NEW" icon="pi pi-map-marker" [disabled]="!bodegaId()" (onClick)="openNewLocation(null)" />
      </div>
    </div>
    <section class="surface-panel">

      <div class="page-toolbar">
        <p-select [options]="warehouseOptions()" [formControl]="bodegaControl" optionLabel="label" filterBy="label" optionValue="id" [filter]="warehouses().length > 8"
          [placeholder]="ui.WAREHOUSE_PLACEHOLDER" [ariaLabel]="ui.WAREHOUSE_ARIA" [loading]="warehousesLoading()" />
        <div class="check" [hidden]="view() !== 'estructura'">
          <p-checkbox inputId="show-inactive" [ngModel]="includeInactive()" (ngModelChange)="toggleInactive($event)" [binary]="true" [disabled]="!bodegaId()" />
          <label for="show-inactive">{{ ui.SHOW_INACTIVE }}</label>
        </div>
        <a class="config-link" routerLink="/catalogos/configuracion" [queryParams]="{ seccion: 'types' }">{{ pageUi.CONFIGURE_TYPES }}</a>
      </div>
      @if (warehousesError()) {
        <p-message severity="error" [text]="warehousesError()!" />
      } @else if (!bodegaId()) {
        <p-message severity="info" [text]="ui.SELECT_WAREHOUSE" />
      }
    </section>

    @if (!warehousesError() && bodegaId()) {
      <p-tabs [value]="view()" (valueChange)="showView($any($event))">
        <p-tablist>
          <p-tab value="estructura">{{ pageUi.VIEWS.STRUCTURE }}</p-tab>
          <p-tab value="ubicaciones">{{ pageUi.VIEWS.LOCATIONS }}</p-tab>
        </p-tablist>
      </p-tabs>

      @if (view() === 'ubicaciones') {
        <app-location-list [bodegaId]="bodegaId()!" [focusId]="focusId()" [refreshToken]="refreshToken()"
          [active]="!dialogOpen()" (edit)="openEdit($event)" (label)="openLocationLabel($event)" (replace)="openReplaceLocation($event)"
          (deactivate)="confirmDeactivateLocation($event)" (openWarehouse)="openScannedLocation($event)" (openNode)="openScannedNode($event)" />
      }
      <div class="layout" [hidden]="view() !== 'estructura'">
        <section class="tree-pane surface-panel" [attr.aria-label]="ui.TREE_ARIA">
          @if (loading()) {
            <div class="loading-center"><p-progress-spinner strokeWidth="3" /></div>
          } @else if (error()) {
            <p-message severity="error" [text]="error()!" />
            <p-button type="button" [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="loadTree(false)" />
          } @else if (!tree().length) {
            <p-message severity="info" [text]="ui.EMPTY_TREE" />
          } @else {
            <div class="table-scroll">
              <p-treeTable [value]="nodes()" selectionMode="single" [selection]="selectedTreeNode()" [metaKeySelection]="false"
                [tableStyle]="{ 'min-width': '17rem' }" styleClass="p-treetable-sm"
                (onNodeSelect)="onNodeSelect($event)" (onNodeExpand)="onExpand($event)" (onNodeCollapse)="onCollapse($event)">
                <ng-template #header>
                  <tr>
                    <th>{{ ui.COLUMNS.NAME }}</th><th class="count-col">{{ ui.COLUMNS.LOCATIONS }}</th>
                  </tr>
                </ng-template>
                <ng-template #body let-rowNode let-row="rowData">
                  <tr [ttRow]="rowNode" [ttSelectableRow]="rowNode">
                    <td>
                      <span class="code-cell" [title]="row.node.codigo">
                        <p-treeTableToggler [rowNode]="rowNode" />
                        <p-tag [value]="row.typeLabel" [severity]="row.typeSeverity" />
                        <strong>{{ row.name }}</strong>
                        @if (!row.node.activo) { <p-tag [value]="ui.INACTIVE" severity="danger" /> }
                      </span>
                    </td>
                    <td class="count-col">{{ row.locations }}</td>
                  </tr>
                </ng-template>
              </p-treeTable>
            </div>
          }
        </section>

        <section class="detail-pane surface-panel">
          @if (selectionMissing()) {
            <p-message severity="warn" [text]="ui.SCAN.NOT_FOUND" />
          }
          @if (selectedId(); as id) {
            <app-structure-node-detail [nodeId]="id" [refreshToken]="refreshToken()"
              (select)="selectNode($event)" (clearSelection)="clearSelection()" (addChild)="openChildDialog($event)" (addLocation)="openNewLocation($event.id)" (editLocation)="openEdit($event)" (replaceLabel)="openReplaceNode($event)"
              (replaceLocation)="openReplaceLocation($event)"
              (edit)="openEditDialog($event)" (deactivate)="confirmDeactivate($event)" (label)="openNodeLabel($event)"
              (batchLabels)="openBatchLabels($event)" (locationLabel)="openLocationLabel($event)" />
          } @else if (!loading() && tree().length) {
            <p-message severity="info" [text]="ui.NO_MATCH_SELECTED" />
          }
        </section>
      </div>
    }

    @if (bodegaId(); as warehouseId) {
      <app-structure-node-dialog [(visible)]="nodeDialogVisible" [bodegaId]="warehouseId" [parent]="dialogParent()" [node]="dialogNode()"
        (saved)="onNodeSaved($event)" (stale)="refresh()" />
      <app-structure-generator-dialog [(visible)]="generatorVisible" [bodegaId]="warehouseId" [initialParent]="generatorParent()"
        (generated)="onGenerated($event)" />
    }
    @if (locationForm(); as target) {
      <app-location-form-dialog [bodegaId]="bodegaId()!" [location]="target.location" [presetNodeId]="target.nodeId"
        (saved)="onLocationSaved($event)" (closed)="locationForm.set(null)" />
    }
    @if (replaceTarget(); as target) {
      <app-replace-label-dialog [owner]="target.owner" [ownerId]="target.id" [code]="target.code" (replaced)="refresh()"
        (print)="printReplaced(target)" (closed)="replaceTarget.set(null)" />
    }
    @if (allLabelsVisible() && warehouse(); as current) {
      <app-warehouse-labels-dialog [warehouse]="current" (closed)="allLabelsVisible.set(false)" />
    }
    <app-structure-batch-labels-dialog [(visible)]="batchVisible" [root]="batchRoot()" />
    <app-label-preview-dialog [(visible)]="labelVisible" [title]="labelTitle()" [source]="labelSource()" />
  `,
  styles: `
    .header-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .page-toolbar p-select { min-width: 0; max-width: 100%; }
    .check { display: flex; align-items: center; gap: 0.5rem; }
    .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; align-items: start; }
    .tree-pane { padding: 0.75rem; }
    .table-scroll { overflow: auto; max-height: 18rem; }
    @media (min-width: 1024px) {
      .layout { grid-template-columns: minmax(17rem, 2fr) minmax(0, 3fr); }
      .table-scroll { max-height: none; }
    }
    .code-cell { display: inline-flex; align-items: center; gap: 0.5rem; white-space: nowrap; }
    .count-col { width: 6.5rem; text-align: right; }
    .layout[hidden], .check[hidden] { display: none; }
    .config-link { margin-left: auto; }
    p-tabs { display: block; margin-bottom: 1rem; }
  `,
})
export class EstructuraPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly structure = inject(StructureService);
  private readonly labels = inject(EtiquetaService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private expandedIds = new Set<number>();

  private readonly locations = inject(UbicacionService);
  private readonly warehouseCache = inject(WarehouseCacheService);

  readonly ui = UI;
  readonly pageUi = LOCATIONS_UI;
  readonly view = signal<View>('estructura');
  readonly focusId = signal<number | null>(null);
  readonly locationForm = signal<{ location: UbicacionResponse | null; nodeId: number | null } | null>(null);
  readonly replaceTarget = signal<LabelTarget | null>(null);
  readonly allLabelsVisible = signal(false);

  readonly bodegaControl = new FormControl<number | null>(null);
  readonly bodegaId = signal<number | null>(null);
  readonly warehouses = signal<BodegaResponse[]>([]);
  readonly warehousesLoading = signal(false);
  readonly warehouseOptions = computed(() => toWarehouseOptions(this.warehouses()));
  readonly warehousesError = signal<string | null>(null);

  readonly includeInactive = signal(false);
  readonly tree = signal<NodoArbolResponse[]>([]);
  readonly nodes = signal<StructureTreeNode[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly selectedId = signal<number | null>(null);
  readonly selectionMissing = signal(false);
  readonly refreshToken = signal(0);

  readonly selectedTreeNode = computed(() => {
    const id = this.selectedId();
    return id ? findTreeNode(this.nodes(), id) : null;
  });
  readonly warehouse = computed(() => this.warehouses().find(w => w.id === this.bodegaId()) ?? null);
  // While a dialog is open the list must not claim the scanner.
  readonly dialogOpen = computed(() => !!this.locationForm() || !!this.replaceTarget() || this.allLabelsVisible() || this.labelVisible());
  readonly selectedNode = computed(() => {
    const id = this.selectedId();
    return id ? findNode(this.tree(), id) : null;
  });

  readonly nodeDialogVisible = signal(false);
  readonly generatorVisible = signal(false);
  readonly batchVisible = signal(false);
  readonly labelVisible = signal(false);
  readonly dialogParent = signal<NodoResponse | null>(null);
  readonly dialogNode = signal<NodoResponse | null>(null);
  readonly batchRoot = signal<NodoResponse | null>(null);
  readonly labelTitle = signal('');
  readonly labelSource = signal<LabelSource | null>(null);

  readonly generatorParent = computed(() => {
    const node = this.selectedNode();
    return node && node.activo && allowedChildTypes(node.tipo).length > 0 ? node : null;
  });

  ngOnInit(): void {
    this.warehousesLoading.set(true);
    this.scopeOptions.warehouses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.warehouses.set(list); this.warehousesLoading.set(false); },
      error: (err: unknown) => { this.warehousesError.set(codedErrorMessage(err, UI.LOAD_WAREHOUSES_ERROR)); this.warehousesLoading.set(false); },
    });

    this.bodegaControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.navigate({ bodegaId: id, nodoId: null });
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const warehouse = positiveId(params.get('bodegaId'));
      const node = positiveId(params.get('nodoId'));
      this.view.set(params.get('vista') === 'ubicaciones' ? 'ubicaciones' : 'estructura');
      this.focusId.set(positiveId(params.get('id')));
      this.selectedId.set(node);
      this.selectionMissing.set(false);
      if (!warehouse && node) {
        this.resolveWarehouse(node);
      } else if (warehouse !== this.bodegaId()) {
        this.bodegaControl.setValue(warehouse, { emitEvent: false });
        this.bodegaId.set(warehouse);
        this.loadTree(true);
      } else {
        this.reveal();
      }
    });
  }

  loadTree(reset: boolean): void {
    const warehouse = this.bodegaId();
    if (!warehouse) { this.tree.set([]); this.nodes.set([]); this.error.set(null); return; }
    this.loading.set(true);
    this.error.set(null);
    this.structure.tree(warehouse, this.includeInactive()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: tree => {
        this.tree.set(tree);
        if (reset) this.expandedIds = initialExpansion(tree, this.selectedId());
        this.loading.set(false);
        this.reveal();
        const id = this.selectedId();
        this.selectionMissing.set(!!id && !findNode(tree, id));
      },
      error: (err: unknown) => {
        this.error.set(codedErrorMessage(err, UI.LOAD_TREE_ERROR));
        this.loading.set(false);
      },
    });
  }

  toggleInactive(value: boolean): void {
    this.includeInactive.set(value);
    this.loadTree(false);
  }

  refresh(): void {
    this.refreshToken.update(n => n + 1);
    this.loadTree(false);
  }

  selectNode(id: number): void { this.navigate({ bodegaId: this.bodegaId(), nodoId: id }); }
  clearSelection(): void { this.navigate({ bodegaId: this.bodegaId(), nodoId: null }); }

  onNodeSelect(event: TreeTableNodeSelectEvent): void {
    const id = Number(event.node?.key);
    if (id && id !== this.selectedId()) this.selectNode(id);
  }

  onExpand(event: TreeTableNodeExpandEvent): void { this.expandedIds.add(Number(event.node.key)); }
  onCollapse(event: TreeTableNodeCollapseEvent): void { this.expandedIds.delete(Number(event.node.key)); }

  openRootDialog(): void {
    this.dialogParent.set(null);
    this.dialogNode.set(null);
    this.nodeDialogVisible.set(true);
  }

  openChildDialog(parent: NodoResponse): void {
    this.dialogParent.set(parent);
    this.dialogNode.set(null);
    this.nodeDialogVisible.set(true);
  }

  openEditDialog(node: NodoResponse): void {
    this.dialogParent.set(null);
    this.dialogNode.set(node);
    this.nodeDialogVisible.set(true);
  }

  showView(view: View): void {
    this.navigate({ vista: view === 'ubicaciones' ? view : null, id: null });
  }

  openNewLocation(nodeId: number | null): void {
    this.locationForm.set({ location: null, nodeId });
  }

  openEdit(location: UbicacionResponse): void {
    this.locationForm.set({ location, nodeId: null });
  }

  openReplaceNode(node: NodoResponse): void {
    this.replaceTarget.set({ owner: 'nodos', id: node.id, code: node.codigo });
  }

  openReplaceLocation(location: UbicacionResponse): void {
    this.replaceTarget.set({ owner: 'ubicaciones', id: location.id, code: location.codigo });
  }

  printReplaced(target: LabelTarget): void {
    this.replaceTarget.set(null);
    const nodes = target.owner === 'nodos';
    this.labelTitle.set(nodes ? UI.LABELS.NODE_TITLE(target.code) : UI.DETAIL.LABEL_LOCATION(target.code));
    this.labelSource.set(nodes ? this.labels.nodo(target.id, `nodo-${target.code}`) : this.labels.ubicacion(target.id, `ubicacion-${target.code}`));
    this.labelVisible.set(true);
  }

  openScannedLocation({ bodegaId, ubicacionId }: { bodegaId: number; ubicacionId: number }): void {
    this.navigate({ bodegaId, nodoId: null, id: ubicacionId });
  }

  openScannedNode({ bodegaId, nodeId }: { bodegaId: number | null; nodeId: number }): void {
    this.navigate({ bodegaId: bodegaId ?? this.bodegaId(), nodoId: nodeId, vista: null, id: null });
  }

  confirmDeactivateLocation(location: UbicacionResponse): void {
    const copy = LOCATIONS_UI.DEACTIVATE;
    this.confirmation.confirm({
      header: copy.HEADER(location.codigo),
      message: copy.MESSAGE,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: copy.ACCEPT,
      rejectLabel: copy.REJECT,
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.locations.desactivar(location.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.toast('success', copy.DONE(location.codigo));
          this.navigate({ id: null });
          this.refreshLocations();
        },
        error: (err: unknown) => this.messages.add({
          severity: 'error', summary: copy.HEADER(location.codigo), detail: codedErrorMessage(err, copy.ERROR),
        }),
      }),
    });
  }

  openNodeLabel(node: NodoResponse): void {
    this.labelTitle.set(UI.LABELS.NODE_TITLE(node.codigo));
    this.labelSource.set(this.labels.nodo(node.id, `nodo-${node.codigo}`));
    this.labelVisible.set(true);
  }

  openLocationLabel(location: UbicacionResponse): void {
    this.labelTitle.set(UI.DETAIL.LABEL_LOCATION(location.codigo));
    this.labelSource.set(this.labels.ubicacion(location.id, `ubicacion-${location.codigo}`));
    this.labelVisible.set(true);
  }

  openBatchLabels(node: NodoResponse): void {
    this.batchRoot.set(node);
    this.batchVisible.set(true);
  }

  confirmDeactivate(node: NodoResponse): void {
    this.confirmation.confirm({
      header: UI.DEACTIVATE.HEADER(node.codigo),
      message: UI.DEACTIVATE.MESSAGE,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: UI.DEACTIVATE.ACCEPT,
      rejectLabel: UI.DEACTIVATE.REJECT,
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.deactivate(node),
    });
  }

  onNodeSaved(node: NodoResponse): void {
    const created = this.dialogNode() === null;
    this.toast('success', created ? UI.NODE_DIALOG.CREATED(node.codigo) : UI.NODE_DIALOG.UPDATED(node.codigo));
    if (node.padreId) this.expandedIds.add(node.padreId);
    if (created) this.selectNode(node.id);
    this.refresh();
  }

  onLocationSaved({ message }: { location: UbicacionResponse; message: string }): void {
    this.locationForm.set(null);
    this.toast('success', message);
    this.refreshLocations();
  }

  onGenerated(result: GeneracionEstructuraResponse): void {
    this.toast('success', UI.GENERATOR.DONE_TOAST(result.creados));
    this.refresh();
  }

  private refreshLocations(): void {
    this.warehouseCache.refreshLocations(this.bodegaId()!);
    this.refresh();
  }

  private deactivate(node: NodoResponse): void {
    this.structure.deactivateNode(node.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast('success', UI.DEACTIVATE.DONE(node.codigo));
        if (node.padreId) this.selectNode(node.padreId); else this.navigate({ bodegaId: this.bodegaId(), nodoId: null });
        this.refresh();
      },
      error: (err: unknown) => this.messages.add({
        severity: 'error', summary: UI.DEACTIVATE.HEADER(node.codigo),
        detail: codedErrorMessage(err, UI.DEACTIVATE.ERROR, { 'INV-014': UI.DEACTIVATE.BLOCKED }),
      }),
    });
  }

  private resolveWarehouse(nodeId: number): void {
    this.structure.detail(nodeId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => this.navigate({ bodegaId: detail.nodo.bodegaId, nodoId: nodeId }),
      error: (err: unknown) => { this.error.set(codedErrorMessage(err, UI.DETAIL.LOAD_ERROR)); this.selectionMissing.set(true); },
    });
  }

  // Opens the ancestors of the selection so a node reached by scan or breadcrumb is visible.
  private reveal(): void {
    const id = this.selectedId();
    if (id) pathTo(this.tree(), id).slice(0, -1).forEach(ancestor => this.expandedIds.add(ancestor));
    this.nodes.set(buildTreeNodes(this.tree(), this.expandedIds));
  }

  private navigate(queryParams: Record<string, number | string | null>): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private toast(severity: 'success' | 'error', detail: string): void {
    this.messages.add({ severity, summary: LOCATIONS_UI.TITLE, detail });
  }
}
