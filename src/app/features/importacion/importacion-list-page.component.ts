import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { Subscription } from 'rxjs';
import { IMPORTACION_ESTADO_LABELS, IMPORTACION_TIPO_LABELS, IMPORTACION_UI } from '@core/constants';
import { EstadoImportacion, Importacion, TipoImportacion } from '@core/models';
import { ImportacionService } from '@core/services';
import { ImportacionEstadoTagComponent } from './importacion-estado-tag.component';
import { UiError, processedCount } from './importacion-utils';
import { forbiddenText } from '@core/utils/api-error';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-importacion-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, TableModule, ButtonModule, SelectModule, MessageModule, ProgressBarModule, TooltipModule,
    DatePipe, ImportacionEstadoTagComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.NEW" icon="pi pi-upload" (onClick)="create()" />
    </div>

    <section class="surface-panel">
      <div class="page-toolbar">
        <p-select [options]="stateOptions" [formControl]="state" optionLabel="label" optionValue="value"
          [placeholder]="ui.FILTER_STATE_ALL" [showClear]="true" [ariaLabel]="ui.FILTER_STATE" appendTo="body" />
        <p-select [options]="typeOptions" [formControl]="type" optionLabel="label" optionValue="value"
          [placeholder]="ui.FILTER_TYPE_ALL" [showClear]="true" [ariaLabel]="ui.FILTER_TYPE" appendTo="body" />
        @if (hasFilters()) {
          <p-button [label]="ui.CLEAR_FILTERS" icon="pi pi-filter-slash" severity="secondary" [text]="true"
            (onClick)="clearFilters()" />
        }
      </div>

      @if (loadError()) {
        <div class="note" role="alert">
          <p-message severity="error" [text]="loadError()!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      }

      <p-table [value]="items()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize"
        [first]="first()" [totalRecords]="total()" [loading]="loading()" [rowHover]="true" [scrollable]="true"
        styleClass="p-datatable-sm" currentPageReportTemplate="{first} - {last} de {totalRecords}"
        [showCurrentPageReport]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.TYPE }}</th>
            <th>{{ ui.COLUMNS.FILE }}</th>
            <th>{{ ui.COLUMNS.STATE }}</th>
            <th class="progress-col">{{ ui.COLUMNS.PROGRESS }}</th>
            <th>{{ ui.COLUMNS.DATE }}</th>
            <th class="actions-col"><span class="sr-only">{{ common.ACTIONS }}</span></th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr class="row-link" tabindex="0" [attr.aria-label]="ui.OPEN + ' ' + row.nombreArchivo"
            (click)="open(row.id)" (keydown.enter)="open(row.id)" (keydown.space)="open(row.id); $event.preventDefault()">
            <td>{{ typeLabel(row.tipo) }}</td>
            <td class="file-cell">{{ row.nombreArchivo }}</td>
            <td><app-importacion-estado-tag [estado]="row.estado" /></td>
            <td class="progress-col">
              <p-progressbar [value]="percent(row)" [showValue]="false" styleClass="slim" />
              <small class="muted">{{ ui.PROGRESS_OF(done(row), row.totalFilas - row.progreso.invalidas) }}</small>
            </td>
            <td>{{ row.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</td>
            <td class="actions-col">
              <p-button icon="pi pi-eye" [text]="true" [rounded]="true" severity="secondary"
                [pTooltip]="ui.OPEN" [ariaLabel]="ui.OPEN + ' ' + row.id" (onClick)="open(row.id, $any($event))" />
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="6" class="empty-msg">
            @if (!loadError()) {
              <strong>{{ ui.EMPTY }}</strong><br />{{ hasFilters() ? ui.EMPTY_FILTERED_HINT : ui.EMPTY_HINT }}
            }
          </td></tr>
        </ng-template>
      </p-table>
    </section>
  `,
  styles: `
    .row-link { cursor: pointer; }
    .file-cell { max-width: 18rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .progress-col { min-width: 10rem; }
    .actions-col { width: 4rem; text-align: right; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    .muted { color: var(--p-text-muted-color); }
    .note { margin-bottom: 1rem; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    :host ::ng-deep .slim { height: 0.4rem; }
  `,
})
export class ImportacionListPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly importaciones = inject(ImportacionService);
  private readonly router = inject(Router);

  readonly ui = IMPORTACION_UI.HISTORY;
  readonly common = IMPORTACION_UI.COMMON;
  readonly typeLabels = IMPORTACION_TIPO_LABELS;
  readonly pageSize = PAGE_SIZE;
  readonly stateOptions = (Object.keys(IMPORTACION_ESTADO_LABELS) as EstadoImportacion[])
    .map(value => ({ value, label: IMPORTACION_ESTADO_LABELS[value] }));
  readonly typeOptions = (Object.keys(IMPORTACION_TIPO_LABELS) as TipoImportacion[])
    .map(value => ({ value, label: IMPORTACION_TIPO_LABELS[value] }));

  readonly state = new FormControl<EstadoImportacion | null>(null);
  readonly type = new FormControl<TipoImportacion | null>(null);

  readonly items = signal<Importacion[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  private readonly filters = signal({ state: null as EstadoImportacion | null, type: null as TipoImportacion | null });
  readonly hasFilters = computed(() => this.filters().state !== null || this.filters().type !== null);

  private request?: Subscription;

  constructor() {
    this.state.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.type.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
  }

  typeLabel(tipo: TipoImportacion): string { return this.typeLabels[tipo]; }

  done(row: Importacion): number { return processedCount(row.progreso); }

  percent(row: Importacion): number {
    const processable = row.totalFilas - row.progreso.invalidas;
    return processable > 0 ? Math.round((this.done(row) / processable) * 100) : 100;
  }

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  reload(): void {
    this.filters.set({ state: this.state.value, type: this.type.value });
    this.first.set(0);
    this.load();
  }

  clearFilters(): void {
    this.state.setValue(null, { emitEvent: false });
    this.type.setValue(null, { emitEvent: false });
    this.reload();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    this.request = this.importaciones.listar({
      estado: this.state.value,
      tipo: this.type.value,
      pagina: Math.floor(this.first() / PAGE_SIZE),
      tamano: PAGE_SIZE,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.items.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.items.set([]);
        this.total.set(0);
        this.loadError.set(err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT) : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  create(): void { void this.router.navigate(['/importacion/nueva']); }

  open(id: number, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/importacion', id]);
  }
}
