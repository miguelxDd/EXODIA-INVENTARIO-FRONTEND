import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { TESORERIA_UI } from '@core/constants';
import { LineaExtracto } from '@core/models';
import { TesoreriaService } from '@core/services';
import { injectCommand } from '@core/utils/command';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';

@Component({
  selector: 'app-extracto-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, RequiereDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ statement()?.nombre ?? ui.RECONCILIATION.TITLE }}</h1></div>
      <div class="actions">
        <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/tesoreria/conciliacion" />
        <p-button *appRequiere="'tesoreria.conciliacion.gestionar'" [label]="ui.RECONCILIATION.AUTO" icon="pi pi-bolt"
          [loading]="command.busy()" (onClick)="auto()" />
      </div>
    </div>
    @if (command.error() && !visible()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
    @if (error()) {
      <app-load-error [message]="error()" (retry)="reload()" />
    } @else if (statement(); as s) {
      <div class="surface-panel">
      @if (s.lineasOmitidas > 0) { <p-message severity="info" [text]="ui.RECONCILIATION.SKIPPED(s.lineasOmitidas)" /> }
      <p>{{ ui.RECONCILIATION.PENDING(pending()) }}</p>
      <p-table [value]="s.lineas" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ ui.DATE }}</th><th>{{ ui.RECONCILIATION.DESCRIPTION }}</th><th class="num">{{ ui.AMOUNT }}</th>
            <th>{{ ui.RECONCILIATION.MATCH }}</th><th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ row.fecha | isoDay }}</td>
            <td class="wrap">{{ row.descripcion }} <span class="muted">{{ row.referencia }}</span></td>
            <td class="num">{{ row.importe | usd }}</td>
            <td><p-tag [value]="row.propuestaId && !row.coincidencia ? ui.RECONCILIATION.PENDING_ADJUSTMENT : matchName(row.coincidencia)"
              [severity]="row.coincidencia ? 'success' : 'warn'" /></td>
            <td><div class="cell-actions">
              @if (row.coincidencia) {
                <p-button *appRequiere="'tesoreria.conciliacion.gestionar'" icon="pi pi-times" severity="secondary" [text]="true"
                  [ariaLabel]="ui.RECONCILIATION.UNLINK(row.fila)" (onClick)="unlink(row)" />
              } @else if (!row.propuestaId) {
                <p-button *appRequiere="'tesoreria.conciliacion.gestionar'" icon="pi pi-link" [text]="true"
                  [ariaLabel]="ui.RECONCILIATION.LINK(row.fila)" (onClick)="open('link', row)" />
                <p-button *appRequiere="'tesoreria.conciliacion.gestionar'" icon="pi pi-plus-circle" [text]="true" severity="secondary"
                  [ariaLabel]="ui.RECONCILIATION.ADJUST(row.fila)" (onClick)="open('adjust', row)" />
              }
            </div></td>
          </tr>
        </ng-template>
      </p-table>
      </div>
      <section class="surface-panel" aria-labelledby="solo-libros">
        <h2 id="solo-libros">{{ ui.RECONCILIATION.ONLY_BOOKS }}</h2>
        <p-table [value]="onlyBooks()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.DATE }}</th><th>{{ ui.CONCEPT }}</th><th class="num">{{ ui.AMOUNT }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr><td>{{ row.numero }}</td><td>{{ row.fecha | isoDay }}</td><td class="wrap">{{ row.concepto }}</td>
              <td class="num">{{ (row.sentido === 'SALIDA' ? -row.importe : row.importe) | usd }}</td></tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty">{{ ui.RECONCILIATION.ALL_IN_BANK }}</td></tr></ng-template>
        </p-table>
      </section>
      <app-data-dialog [(visible)]="visible" [heading]="label()" [confirmLabel]="label()" [fields]="fields()" [busy]="command.busy()"
        [failure]="command.failure()" [error]="command.error()" (confirmed)="confirm($event)" />
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
})
export class ExtractoPageComponent {
  private readonly api = inject(TesoreriaService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = TESORERIA_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  private readonly action = signal<'link' | 'adjust'>('link');
  private readonly line = signal<LineaExtracto | null>(null);
  readonly resource = rxResource({ stream: () => this.api.extracto(this.id) });
  private readonly differences = rxResource({ stream: () => this.api.diferencias(this.id) });
  readonly statement = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  readonly onlyBooks = computed(() => this.differences.hasValue() ? this.differences.value().noReflejadasEnBanco : []);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly pending = computed(() => this.statement()?.lineas.filter(l => !l.coincidencia).length ?? 0);
  readonly label = computed(() => this.action() === 'link'
    ? this.ui.RECONCILIATION.LINK(this.line()?.fila ?? 0) : this.ui.RECONCILIATION.ADJUST(this.line()?.fila ?? 0));
  readonly fields = computed<DataField[]>(() => this.action() === 'adjust'
    ? [{ key: 'concepto', label: this.ui.CONCEPT, type: 'text', required: true, maxLength: 250, value: this.line()?.descripcion }]
    : [{ key: 'movimientoId', label: this.ui.RECONCILIATION.MOVEMENT, type: 'select', required: true,
      options: this.onlyBooks().map(m => ({ value: m.id,
        label: this.ui.RECONCILIATION.OPTION(m.numero, new IsoDatePipe().transform(m.fecha), (m.sentido === 'SALIDA' ? -m.importe : m.importe).toFixed(2), m.concepto) })) }]);

  matchName(match: unknown): string {
    return match ? this.ui.RECONCILIATION.MATCHES[match as 'MANUAL'] : this.ui.RECONCILIATION.UNMATCHED;
  }

  reload(): void {
    this.resource.reload();
    this.differences.reload();
  }

  auto(): void {
    this.command.run(this.api.conciliarExtracto(this.id), this.ui.RECONCILIATION.MATCHED, () => this.reload());
  }

  unlink(line: LineaExtracto): void {
    this.command.run(this.api.desconciliarLinea(line.id), this.ui.SAVED, () => this.reload());
  }

  open(action: 'link' | 'adjust', line: LineaExtracto): void {
    this.action.set(action);
    this.line.set(line);
    this.command.clear();
    this.visible.set(true);
  }

  confirm(values: DataValues): void {
    const done = () => {
      this.visible.set(false);
      this.reload();
    };
    const id = this.line()!.id;
    if (this.action() === 'link') this.command.run(this.api.conciliarLinea(id, values['movimientoId'] as number), this.ui.SAVED, done);
    else this.command.run(this.api.proponerAjuste(id, values['concepto'] as string), this.ui.RECONCILIATION.PROPOSED, done);
  }
}
