import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { debounceTime } from 'rxjs';
import { CONTA_UI, PARTIDAS_UI } from '@core/constants';
import { ContaPagina, CuentaContable, EstadoPartida, Libro, PartidaResumen } from '@core/models';
import { ContabilidadService } from '@core/services';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { resource } from '@shared/utils/resource';
import { secondSignatureText } from '@core/utils/second-signature';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { accountLabel } from '../plan/plan-tree';
import { CONTA_STYLES } from '../conta-styles';

@Component({
  selector: 'app-partidas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, SelectModule, TableModule,
    TagModule, LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ subtitle() }}</p></div>
      <p-button *appRequiere="'contabilidad.partida.crear'" [label]="ui.NEW" icon="pi pi-plus" routerLink="nueva" />
    </div>
    <section class="surface-panel">
      <form class="page-toolbar" [formGroup]="filters">
        <p-select formControlName="libroId" [options]="bookOptions()" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="common.BOOK" [ariaLabel]="common.BOOK" />
        <p-select formControlName="estado" [options]="states" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="common.STATE" [ariaLabel]="common.STATE" />
        <p-select formControlName="cuentaId" [options]="accountOptions()" optionLabel="label" optionValue="value" [showClear]="true"
          [filter]="true" [placeholder]="ui.ACCOUNT" [ariaLabel]="ui.ACCOUNT" />
        <label>{{ common.FROM }} <input pInputText type="date" formControlName="desde" /></label>
        <label>{{ common.TO }} <input pInputText type="date" formControlName="hasta" /></label>
        <input pInputText type="search" formControlName="documento" [placeholder]="ui.DOCUMENT" [attr.aria-label]="ui.DOCUMENT" />
      </form>

      @if (entries.error()) {
        <app-load-error [message]="entries.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="entries.data()?.contenido ?? []" [loading]="entries.loading()" [lazy]="true" (onLazyLoad)="page($event)"
          [paginator]="(entries.data()?.total ?? 0) > size" [rows]="size" [first]="first()" [totalRecords]="entries.data()?.total ?? 0"
          styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ common.DATE }}</th><th>{{ ui.CONCEPT }}</th><th>{{ ui.TYPE }}</th><th>{{ ui.ORIGIN }}</th>
              <th class="num">{{ ui.AMOUNT }}</th><th>{{ common.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="[row.id]">{{ row.numero ?? ui.DRAFT_TITLE }}</a></td>
              <td>{{ row.fechaContable | isoDate }}</td>
              <td>{{ row.concepto }} @if (row.referencia) { <span class="muted block">{{ row.referencia }}</span> }</td>
              <td>{{ typeName(row) }}</td>
              <td>{{ originName(row) }}</td>
              <td class="num">{{ row.totalDebe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td><p-tag [value]="stateName(row)" [severity]="severity(row)" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="7" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
  `,
  styles: CONTA_STYLES,
})
export class PartidasPageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;

  readonly ui = PARTIDAS_UI;
  readonly subtitle = secondSignatureText(this.ui.SUBTITLE, this.ui.SUBTITLE_EXEMPT);
  readonly common = CONTA_UI;
  readonly size = 20;
  readonly states = Object.entries(PARTIDAS_UI.STATES).map(([value, label]) => ({ value, label }));
  readonly first = signal(0);
  readonly entries = resource<ContaPagina<PartidaResumen>>();
  private readonly books = resource<Libro[]>();
  private readonly accounts = resource<CuentaContable[]>();
  readonly filters = new FormGroup({
    libroId: new FormControl<number | null>(null),
    estado: new FormControl<EstadoPartida | null>(this.params.get('estado') as EstadoPartida | null),
    cuentaId: new FormControl<number | null>(null),
    desde: new FormControl(''),
    hasta: new FormControl(''),
    documento: new FormControl(''),
  });
  readonly bookOptions = computed(() => (this.books.data() ?? []).map(b => ({ value: b.id, label: `${b.codigo} · ${b.nombre}` })));
  readonly accountOptions = computed(() => (this.accounts.data() ?? []).filter(c => c.imputable)
    .map(c => ({ value: c.id, label: accountLabel(c) })));

  constructor() {
    this.filters.valueChanges.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => {
      this.first.set(0);
      this.load();
    });
    this.books.load(this.api.libros());
    this.accounts.load(this.api.cuentas());
    this.load();
  }

  typeName(row: PartidaResumen): string { return PARTIDAS_UI.TYPES[row.tipo]; }
  originName(row: PartidaResumen): string { return PARTIDAS_UI.ORIGINS[row.origen]; }
  stateName(row: PartidaResumen): string { return PARTIDAS_UI.STATES[row.estado]; }
  severity(row: PartidaResumen) { return PARTIDAS_UI.SEVERITY[row.estado]; }

  page(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    if (first === this.first()) return;
    this.first.set(first);
    this.load();
  }

  load(): void {
    const f = this.filters.getRawValue();
    this.entries.load(this.api.partidas({
      libroId: f.libroId ?? undefined, estado: f.estado ?? undefined, cuentaId: f.cuentaId ?? undefined,
      desde: f.desde || undefined, hasta: f.hasta || undefined, documento: f.documento?.trim() || undefined,
    }, this.first() / this.size, this.size));
  }
}
