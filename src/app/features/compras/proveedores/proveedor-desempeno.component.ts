import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { MessageModule } from 'primeng/message';
import { PROVEEDOR_UI } from '@core/constants';
import { DesempenoProveedor } from '@core/models';
import { ProveedorComercialService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';

@Component({
  selector: 'app-proveedor-desempeno',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, IsoDatePipe, ReactiveFormsModule, ButtonModule, DatePickerModule, MessageModule, FormFieldComponent],
  template: `
    <form class="range" [formGroup]="form" (ngSubmit)="load()">
      <app-form-field [label]="ui.PERFORMANCE.FROM" for="pr-desde">
        <p-datepicker inputId="pr-desde" formControlName="desde" dateFormat="dd/mm/yy" [showClear]="true" />
      </app-form-field>
      <app-form-field [label]="ui.PERFORMANCE.TO" for="pr-hasta">
        <p-datepicker inputId="pr-hasta" formControlName="hasta" dateFormat="dd/mm/yy" [showClear]="true" />
      </app-form-field>
      <p-button type="submit" [label]="ui.PERFORMANCE.SEARCH" icon="pi pi-search" severity="secondary" />
    </form>
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    @if (data(); as d) {
      <p class="muted">{{ d.desde | isoDate }} – {{ d.hasta | isoDate }}</p>
      <dl class="cards">
        <div><dt>{{ ui.PERFORMANCE.ORDERS }}</dt><dd>{{ d.ordenes }}</dd></div>
        <div><dt>{{ ui.PERFORMANCE.ON_TIME }}</dt>
          <dd>{{ d.cumplimientoPlazo === null ? ui.PERFORMANCE.NONE : (d.cumplimientoPlazo | number: '1.0-1') + ' %' }}</dd>
          <small>{{ ui.PERFORMANCE.OF(d.entregasATiempo, d.entregasMedidas) }}</small></div>
        <div><dt>{{ ui.PERFORMANCE.FILL }}</dt>
          <dd>{{ d.cantidadSurtida === null ? ui.PERFORMANCE.NONE : (d.cantidadSurtida | number: '1.0-1') + ' %' }}</dd></div>
        <div><dt>{{ ui.PERFORMANCE.CLEAN }}</dt>
          <dd>{{ d.facturasSinDiferencias === null ? ui.PERFORMANCE.NONE : (d.facturasSinDiferencias | number: '1.0-1') + ' %' }}</dd>
          <small>{{ ui.PERFORMANCE.OF(d.facturas - d.facturasConDiferencias, d.facturas) }}</small></div>
        @if (d.disputas !== undefined) {
          <div><dt>{{ ui.PERFORMANCE.DISPUTES }}</dt><dd>{{ d.disputas }}</dd>
            <small>{{ ui.PERFORMANCE.OPEN_DISPUTES(d.disputasAbiertas ?? 0) }}</small></div>
          <div><dt>{{ ui.PERFORMANCE.DISPUTED }}</dt><dd>{{ d.montoDisputado | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
        }
      </dl>
    }
  `,
  styles: `
    .range { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: flex-end; }
    .cards { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); margin: 0; }
    .cards > div { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; }
    dt, small, .muted { color: var(--p-text-muted-color); }
    dd { margin: 0.25rem 0; font-size: 1.6rem; font-weight: 600; }
  `,
})
export class ProveedorDesempenoComponent implements OnInit {
  private readonly api = inject(ProveedorComercialService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = PROVEEDOR_UI;
  readonly supplierId = input.required<number>();
  readonly data = signal<DesempenoProveedor | null>(null);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({ desde: new FormControl<Date | null>(null), hasta: new FormControl<Date | null>(null) });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const { desde, hasta } = this.form.getRawValue();
    this.error.set(null);
    this.api.desempeno(this.supplierId(), desde ? toIsoDate(desde) : undefined, hasta ? toIsoDate(hasta) : undefined)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: data => this.data.set(data),
        error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
      });
  }
}
