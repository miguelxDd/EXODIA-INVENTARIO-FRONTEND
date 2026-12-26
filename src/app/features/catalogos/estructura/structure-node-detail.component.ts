import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MenuItem } from 'primeng/api';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import { ESTRUCTURA_UI, STRUCTURE_TYPE_LABELS, STRUCTURE_TYPE_SEVERITY } from '@core/constants';
import { NodoDetalleResponse, NodoResponse, UbicacionResponse } from '@core/models';
import { StructureService } from '@core/services';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { allowedChildTypes } from '@core/utils/structure-hierarchy';

const UI = ESTRUCTURA_UI.DETAIL;

@Component({
  selector: 'app-structure-node-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, FormsModule, DecimalPipe, BreadcrumbModule, ButtonModule, CheckboxModule, MessageModule,
    ProgressSpinnerModule, TableModule, TagModule,
  ],
  template: `
    @if (loading()) {
      <div class="loading-center"><p-progress-spinner strokeWidth="3" [attr.aria-label]="ui.LOADING" /></div>
    } @else if (error()) {
      <p-message severity="error" [text]="error()!" />
      <p-button type="button" [label]="retryLabel" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="reload()" />
    } @else if (detail(); as d) {
      <section class="panel" [attr.aria-label]="d.nodo.codigo">
        <header class="head">
          <div>
            <p-tag [value]="typeLabel()" [severity]="typeSeverity()" />
            <h2>{{ d.nodo.codigo }}</h2>
            <p class="muted">{{ d.nodo.nombre }} · {{ d.nodo.codigoBarras }}</p>
            @if (!d.nodo.activo) { <p-tag severity="danger" [value]="inactiveLabel" /> }
          </div>
          <div class="actions">
            <p-button type="button" [label]="ui.ADD_CHILD" icon="pi pi-plus" size="small" [disabled]="!canAddChild()"
              [title]="canAddChild() ? '' : ui.NO_CHILD_TYPES" (onClick)="addChild.emit(d.nodo)" />
            <p-button type="button" [label]="ui.ADD_LOCATION" icon="pi pi-map-marker" size="small" severity="secondary" [outlined]="true"
              [disabled]="!d.nodo.activo" (onClick)="addLocation.emit(d.nodo)" />
            <p-button type="button" [label]="ui.LABEL" icon="pi pi-tag" size="small" severity="secondary" [outlined]="true" (onClick)="label.emit(d.nodo)" />
            <p-button type="button" [label]="batchLabel" icon="pi pi-print" size="small" severity="secondary" [outlined]="true" (onClick)="batchLabels.emit(d.nodo)" />
            <p-button type="button" [label]="ui.EDIT" icon="pi pi-pencil" size="small" severity="secondary" [text]="true"
              [disabled]="!d.nodo.activo" (onClick)="edit.emit(d.nodo)" />
            <p-button type="button" [label]="ui.DEACTIVATE" icon="pi pi-trash" size="small" severity="danger" [text]="true"
              [disabled]="!d.nodo.activo" (onClick)="deactivate.emit(d.nodo)" />
          </div>
        </header>

        <h3>{{ ui.PATH }}</h3>
        <p-breadcrumb [model]="path()" styleClass="path" [ariaLabel]="ui.PATH" />
        <p class="muted">{{ d.ruta }}</p>

        <h3>{{ ui.SUMMARY }}</h3>
        <dl class="stats">
          <div><dt>{{ ui.DESCENDANTS }}</dt><dd>{{ d.resumen.nodosDescendientes }}</dd></div>
          <div><dt>{{ ui.LOCATIONS }}</dt><dd>{{ d.resumen.ubicaciones }}</dd></div>
          <div><dt>{{ ui.CONTAINERS }}</dt><dd>{{ d.resumen.contenedores }}</dd></div>
          <div><dt>{{ ui.QUANTITY }}</dt><dd>{{ d.resumen.cantidad | number: '1.0-4' }}</dd><small class="muted">{{ ui.QUANTITY_NOTE }}</small></div>
        </dl>

        <h3>{{ ui.CHILDREN }}</h3>
        @if (d.hijos.length) {
          <ul class="children">
            @for (child of d.hijos; track child.id) {
              <li>
                <p-button type="button" [label]="child.codigo" [text]="true" size="small" [ariaLabel]="ui.OPEN_CHILD(child.codigo)"
                  (onClick)="select.emit(child.id)" />
                <span class="muted">{{ child.nombre }}</span>
              </li>
            }
          </ul>
        } @else {
          <p class="muted">{{ ui.NO_CHILDREN }}</p>
        }

        <div class="locations-head">
          <h3>{{ ui.LOCATIONS_TITLE }}</h3>
          <div class="check">
            <p-checkbox inputId="detail-descendants" [ngModel]="descendants()" (ngModelChange)="setDescendants($event)" [binary]="true" />
            <label for="detail-descendants">{{ ui.DESCENDANTS_TOGGLE }}</label>
          </div>
        </div>
        @if (locationsError()) {
          <p-message severity="error" [text]="locationsError()!" />
        } @else {
          <p-table [value]="locations()" [loading]="locationsLoading()" styleClass="p-datatable-sm" [tableStyle]="{ 'min-width': '24rem' }"
            [paginator]="locations().length > 10" [rows]="10">
            <ng-template #header>
              <tr><th>{{ ui.LOCATION_COLUMNS.CODE }}</th><th>{{ ui.LOCATION_COLUMNS.NAME }}</th><th>{{ ui.LOCATION_COLUMNS.NODE }}</th><th></th></tr>
            </ng-template>
            <ng-template #body let-location>
              <tr>
                <td><code>{{ location.codigo }}</code></td>
                <td>{{ location.nombre }}</td>
                <td>{{ location.nodoCodigo }}</td>
                <td class="row-actions">
                  <p-button type="button" icon="pi pi-tag" [text]="true" [rounded]="true" severity="secondary"
                    [ariaLabel]="ui.LABEL_LOCATION(location.codigo)" (onClick)="locationLabel.emit(location)" />
                  <a class="icon-link" routerLink="/catalogos/ubicaciones" [queryParams]="{ bodegaId: location.bodegaId, id: location.id }"
                    [attr.aria-label]="ui.OPEN_LOCATIONS + ' ' + location.codigo" [title]="ui.OPEN_LOCATIONS"><i class="pi pi-external-link"></i></a>
                </td>
              </tr>
            </ng-template>
            <ng-template #emptymessage>
              <tr><td colspan="4" class="muted">{{ ui.NO_LOCATIONS }}</td></tr>
            </ng-template>
          </p-table>
        }
      </section>
    }
  `,
  styles: `
    .panel { display: grid; gap: 0.75rem; }
    .head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1rem; }
    h2 { margin: 0.25rem 0 0; font-size: 1.3rem; }
    h3 { margin: 0.5rem 0 0; font-size: 1rem; }
    .muted { color: var(--p-text-muted-color); margin: 0; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: flex-start; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 1rem; margin: 0; }
    .stats div { display: grid; gap: 0.15rem; align-content: start; }
    .stats dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .stats dd { margin: 0; font-size: 1.3rem; font-weight: 600; }
    .children { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; }
    .children li { display: flex; align-items: center; gap: 0.25rem; }
    .locations-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .check { display: flex; align-items: center; gap: 0.5rem; }
    .icon-link { display: inline-flex; align-items: center; justify-content: center; width: 2.5rem; height: 2.5rem; border-radius: 50%; color: var(--p-text-muted-color); }
    .icon-link:hover { background: var(--p-content-hover-background); }
    .row-actions { align-items: center; display: flex; justify-content: flex-end; gap: 0.25rem; }
    code { background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
  `,
})
export class StructureNodeDetailComponent {
  private readonly structure = inject(StructureService);
  private readonly destroyRef = inject(DestroyRef);

  readonly nodeId = input.required<number>();
  // Bump to refetch after a change made elsewhere.
  readonly refreshToken = input(0);

  readonly select = output<number>();
  readonly addChild = output<NodoResponse>();
  readonly addLocation = output<NodoResponse>();
  readonly edit = output<NodoResponse>();
  readonly deactivate = output<NodoResponse>();
  readonly label = output<NodoResponse>();
  readonly batchLabels = output<NodoResponse>();
  readonly locationLabel = output<UbicacionResponse>();

  readonly ui = UI;
  readonly retryLabel = ESTRUCTURA_UI.RETRY;
  readonly inactiveLabel = ESTRUCTURA_UI.INACTIVE;
  readonly batchLabel = ESTRUCTURA_UI.LABELS_BATCH;

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly detail = signal<NodoDetalleResponse | null>(null);
  readonly descendants = signal(true);
  readonly locations = signal<UbicacionResponse[]>([]);
  readonly locationsLoading = signal(false);
  readonly locationsError = signal<string | null>(null);
  private readonly retry = signal(0);

  readonly typeLabel = computed(() => STRUCTURE_TYPE_LABELS[this.detail()?.nodo.tipo ?? 'ZONA']);
  readonly typeSeverity = computed(() => STRUCTURE_TYPE_SEVERITY[this.detail()?.nodo.tipo ?? 'ZONA']);
  readonly canAddChild = computed(() => {
    const node = this.detail()?.nodo;
    return !!node && node.activo && allowedChildTypes(node.tipo).length > 0;
  });
  readonly path = computed<MenuItem[]>(() => (this.detail()?.cadena ?? []).map(node => ({
    label: node.segmento,
    title: node.codigo,
    command: () => this.select.emit(node.id),
  })));

  constructor() {
    combineLatest([toObservable(this.nodeId), toObservable(this.refreshToken), toObservable(this.retry)]).pipe(
      tap(() => { this.loading.set(true); this.error.set(null); }),
      switchMap(([id]) => this.structure.detail(id).pipe(
        catchError((err: unknown) => { this.error.set(codedErrorMessage(err, UI.LOAD_ERROR)); return of(null); }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(detail => { this.detail.set(detail); this.loading.set(false); });

    combineLatest([toObservable(this.nodeId), toObservable(this.refreshToken), toObservable(this.descendants), toObservable(this.retry)]).pipe(
      tap(() => { this.locationsLoading.set(true); this.locationsError.set(null); }),
      switchMap(([id, , descendants]) => this.structure.locations(id, descendants).pipe(
        catchError((err: unknown) => { this.locationsError.set(codedErrorMessage(err, UI.LOCATIONS_ERROR)); return of([]); }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(list => { this.locations.set(list); this.locationsLoading.set(false); });
  }

  reload(): void { this.retry.update(n => n + 1); }

  setDescendants(value: boolean): void { this.descendants.set(value); }
}
