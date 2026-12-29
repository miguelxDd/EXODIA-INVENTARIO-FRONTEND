import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { DOCUMENT_FILTERS_UI } from '@core/constants';
import { DocumentFilters } from '@core/models';
import { WarehouseCacheService } from '@core/services';

export const toIsoDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

@Component({
  selector: 'app-document-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DatePickerModule, InputTextModule, MultiSelectModule, SelectModule],
  template: `
    <form class="page-toolbar" [formGroup]="form" (ngSubmit)="apply()" [attr.aria-label]="ui.ARIA" role="search">
      <input pInputText class="number" formControlName="numero" [placeholder]="ui.NUMBER" [attr.aria-label]="ui.NUMBER" autocomplete="off" />
      @if (stateOptions().length) {
        <p-multiselect formControlName="estado" [options]="stateOptions()" optionLabel="label" optionValue="value"
          [placeholder]="ui.STATE" [ariaLabel]="ui.STATE" [showClear]="true" [filter]="false" (onChange)="apply()" (onClear)="apply()" />
      }
      @for (field of warehouseFields(); track field.control) {
        <p-select [formControlName]="field.control" [options]="warehouses.bodegaOptions()" optionLabel="label" optionValue="id"
          [filter]="true" filterBy="label" [showClear]="true" [placeholder]="field.label" [ariaLabel]="field.label"
          (onChange)="apply()" />
      }
      <p-datepicker formControlName="desde" dateFormat="dd/mm/yy" [showClear]="true" [showIcon]="true" appendTo="body"
        [placeholder]="ui.FROM" [ariaLabel]="ui.FROM" (onSelect)="apply()" (onClear)="apply()" />
      <p-datepicker formControlName="hasta" dateFormat="dd/mm/yy" [showClear]="true" [showIcon]="true" appendTo="body"
        [placeholder]="ui.TO" [ariaLabel]="ui.TO" (onSelect)="apply()" (onClear)="apply()" />
      <p-button type="submit" [label]="ui.SEARCH" icon="pi pi-search" severity="secondary" [outlined]="true" />
      @if (active()) {
        <p-button type="button" [label]="ui.CLEAR" [text]="true" size="small" (onClick)="clear()" />
      }
    </form>
    @if (dateError()) { <small class="field-error" role="alert">{{ ui.DATE_ORDER }}</small> }
  `,
  styles: `
    :host { display: block; }
    .number { max-width: 14rem; }
  `,
})
export class DocumentFiltersComponent implements OnInit {
  readonly warehouses = inject(WarehouseCacheService);
  readonly ui = DOCUMENT_FILTERS_UI;

  /** Without options the state filter is hidden (documents with a single state). */
  readonly states = input<Readonly<Record<string, string>> | null>(null);
  readonly initialStates = input<string[] | null>(null);
  /** Transfers filter by origin and destination besides either of both. */
  readonly transfer = input(false);
  readonly changed = output<DocumentFilters>();

  readonly stateOptions = computed(() => Object.entries(this.states() ?? {}).map(([value, label]) => ({ value, label })));
  readonly warehouseFields = computed(() => this.transfer()
    ? [{ control: 'bodegaOrigenId', label: DOCUMENT_FILTERS_UI.ORIGIN },
      { control: 'bodegaDestinoId', label: DOCUMENT_FILTERS_UI.DESTINATION }]
    : [{ control: 'bodegaId', label: DOCUMENT_FILTERS_UI.WAREHOUSE }]);
  readonly active = signal(false);
  readonly dateError = signal(false);

  readonly form = new FormGroup({
    numero: new FormControl('', { nonNullable: true }),
    estado: new FormControl<string[] | null>(null),
    bodegaId: new FormControl<number | null>(null),
    bodegaOrigenId: new FormControl<number | null>(null),
    bodegaDestinoId: new FormControl<number | null>(null),
    desde: new FormControl<Date | null>(null),
    hasta: new FormControl<Date | null>(null),
  });

  ngOnInit(): void {
    this.warehouses.loadBodegas();
    const initial = this.initialStates();
    if (initial?.length) {
      this.form.controls.estado.setValue(initial);
      this.active.set(true);
    }
  }

  apply(): void {
    const value = this.form.getRawValue();
    this.dateError.set(!!value.desde && !!value.hasta && value.desde > value.hasta);
    if (this.dateError()) return;
    const filters: DocumentFilters = {
      estado: value.estado?.length ? value.estado : undefined,
      bodegaId: value.bodegaId ?? undefined,
      bodegaOrigenId: value.bodegaOrigenId ?? undefined,
      bodegaDestinoId: value.bodegaDestinoId ?? undefined,
      desde: value.desde ? toIsoDay(value.desde) : undefined,
      hasta: value.hasta ? toIsoDay(value.hasta) : undefined,
      numero: value.numero.trim() || undefined,
    };
    this.active.set(Object.values(filters).some(v => v !== undefined));
    this.changed.emit(filters);
  }

  clear(): void {
    this.form.reset();
    this.apply();
  }
}
