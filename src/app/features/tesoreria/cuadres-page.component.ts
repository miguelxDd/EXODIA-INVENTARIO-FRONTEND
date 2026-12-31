import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { catchError, map, of, switchMap } from 'rxjs';
import { CUADRE_UI } from '@core/constants';
import { TipoCuadre } from '@core/models';
import { ContabilidadService } from '@core/services';
import { CuadreService } from '@core/services/cuadre.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';

@Component({
  selector: 'app-cuadres-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [IsoDatePipe, RouterLink, ButtonModule, TableModule, TagModule, DataDialogComponent, LoadErrorComponent, RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button appRequiereDeshabilitar="tesoreria.cuadre.ejecutar" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open()" />
    </div>
    <div class="surface-panel">
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.TYPE }}</th><th class="num">{{ ui.TOTAL_A }}</th><th class="num">{{ ui.TOTAL_B }}</th>
              <th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/tesoreria/cuadres', row.id]">{{ row.numero }}</a></td>
              <td>{{ typeName(row.tipo) }}@if (row.desde) { <span class="muted">{{ row.desde | isoDate }} — {{ row.hasta | isoDate }}</span> }</td>
              <td class="num">{{ row.totalA | usd }}</td>
              <td class="num">{{ row.totalB | usd }}</td>
              <td><p-tag [value]="row.estado === 'CERRADA' ? ui.STATES.CERRADA : ui.STATES.EN_REVISION"
                [severity]="row.estado === 'CERRADA' ? 'success' : 'warn'" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
    <app-data-dialog [(visible)]="visible" [heading]="ui.NEW" [confirmLabel]="ui.CREATE" [fields]="fields()" [busy]="command.busy()"
      [failure]="command.failure()" (confirmed)="create($event)" />
  `,
})
export class CuadresPageComponent {
  private readonly api = inject(CuadreService);
  private readonly accounting = inject(ContabilidadService);
  private readonly router = inject(Router);
  private readonly submission = new IdempotentSubmission();

  readonly ui = CUADRE_UI;
  readonly size = 20;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly first = signal(0);
  readonly resource = rxResource({
    params: () => this.first() / this.size,
    stream: ({ params }) => this.api.listar(params, this.size),
  });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value().contenido : []);
  readonly total = computed(() => this.resource.hasValue() ? this.resource.value().total : 0);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  // Periods of the main book; without permission to read them the list stays empty.
  private readonly periods = rxResource({
    params: () => this.visible() || undefined,
    stream: () => this.accounting.libros().pipe(
      switchMap(books => {
        const book = books.find(b => b.principal) ?? books[0];
        return book ? this.accounting.periodos(book.id).pipe(map(list => list.map(p => ({
          value: p.id, label: this.ui.PERIOD_OPTION(book.nombre, p.inicio),
        })))) : of([]);
      }),
      catchError(() => of([]))),
  });
  readonly fields = computed<DataField[]>(() => [
    { key: 'tipo', label: this.ui.TYPE, type: 'select', required: true, value: 'ADQUIRENTE',
      options: Object.entries(this.ui.TYPES).map(([value, label]) => ({ value, label })) },
    { key: 'desde', label: this.ui.FROM, type: 'date', required: true, when: v => v['tipo'] === 'ADQUIRENTE' },
    { key: 'hasta', label: this.ui.TO, type: 'date', required: true, when: v => v['tipo'] === 'ADQUIRENTE' },
    { key: 'periodoId', label: this.ui.PERIOD, type: 'select', required: true, when: v => v['tipo'] === 'AUXILIARES',
      options: this.periods.hasValue() ? this.periods.value() : [] },
  ]);

  typeName(value: unknown): string { return this.ui.TYPES[value as TipoCuadre]; }

  page(event: TableLazyLoadEvent): void { this.first.set(event.first ?? 0); }

  open(): void {
    this.command.clear();
    this.visible.set(true);
  }

  create(values: DataValues): void {
    const body = values as unknown as { tipo: TipoCuadre };
    this.command.run(this.api.crear(body, this.submission.keyFor(body)), this.ui.DONE, run => {
      this.submission.reset();
      this.visible.set(false);
      void this.router.navigate(['/tesoreria/cuadres', run.id]);
    });
  }
}
