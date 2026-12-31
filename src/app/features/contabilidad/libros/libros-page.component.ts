import { ChangeDetectionStrategy, Component, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { forkJoin } from 'rxjs';
import { CONTA_UI, LIBROS_UI } from '@core/constants';
import { Ejercicio, Libro, Periodo } from '@core/models';
import { ContabilidadService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { command, resource } from '@shared/utils/resource';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { CONTA_STYLES } from '../conta-styles';

type Dialog = 'book' | 'year' | 'period';
const text = (pattern: RegExp) => new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.pattern(pattern)] });
const date = () => new FormControl('', { nonNullable: true, validators: [Validators.required] });

@Component({
  selector: 'app-libros-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, IsoDatePipe, ButtonModule, CheckboxModule, DialogModule, InputNumberModule,
    InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule, TableModule, TagModule, FormFieldComponent,
    LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'contabilidad.libro.gestionar'" [label]="ui.NEW_BOOK" icon="pi pi-plus" (onClick)="open('book')" />
    </div>

    @if (books.error()) {
      <app-load-error [message]="books.error()!" (retry)="loadBooks()" />
    } @else if (books.loading() && !books.data()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (!books.data()?.length) {
      <section class="surface-panel"><p class="empty-msg">{{ common.NO_BOOKS }}</p></section>
    } @else {
      <section class="surface-panel">
        <div class="page-toolbar">
          <label for="libro">{{ common.BOOK }}</label>
          <p-select inputId="libro" [formControl]="book" [options]="bookOptions()" optionLabel="label" optionValue="value" />
        </div>
      </section>
      @if (content.error()) { <app-load-error [message]="content.error()!" (retry)="loadContent()" /> }
      <section class="surface-panel" aria-labelledby="periodos">
        <div class="page-toolbar">
          <h2 id="periodos">{{ ui.PERIODS }}</h2>
          <p-button *appRequiere="'contabilidad.libro.gestionar'" [label]="ui.NEW_PERIOD" icon="pi pi-plus" severity="secondary"
            [outlined]="true" [disabled]="!years().length" (onClick)="open('period')" />
        </div>
        <p-table [value]="periods()" [loading]="content.loading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.YEAR }}</th><th>{{ ui.NUMBER }}</th><th>{{ ui.START }}</th><th>{{ ui.END }}</th><th>{{ common.STATE }}</th>
              <th><span class="sr-only">{{ common.ACTIONS }}</span></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.ejercicio }}</td>
              <td>{{ row.numero }}</td>
              <td>{{ row.inicio | isoDate }}</td>
              <td>{{ row.fin | isoDate }}</td>
              <td><p-tag [value]="row.stateLabel" [severity]="row.severity" /></td>
              <td class="num">
                <p-button [label]="ui.CLOSING" icon="pi pi-lock" severity="secondary" [text]="true" [ariaLabel]="ui.OPEN_PERIOD(row.numero)"
                  [routerLink]="['/contabilidad/periodos', row.id]" [queryParams]="{ libro: row.libroId }" />
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY_PERIODS }}</td></tr></ng-template>
        </p-table>
      </section>
      <section class="surface-panel" aria-labelledby="ejercicios">
        <div class="page-toolbar">
          <h2 id="ejercicios">{{ ui.YEARS }}</h2>
          <p-button *appRequiere="'contabilidad.libro.gestionar'" [label]="ui.NEW_YEAR" icon="pi pi-plus" severity="secondary"
            [outlined]="true" (onClick)="open('year')" />
        </div>
        <p-table [value]="years()" styleClass="p-datatable-sm">
          <ng-template #header><tr><th>{{ common.NAME }}</th><th>{{ ui.START }}</th><th>{{ ui.END }}</th></tr></ng-template>
          <ng-template #body let-row><tr><td>{{ row.nombre }}</td><td>{{ row.inicio | isoDate }}</td><td>{{ row.fin | isoDate }}</td></tr></ng-template>
          <ng-template #emptymessage><tr><td colspan="3" class="empty-msg">{{ ui.EMPTY_YEARS }}</td></tr></ng-template>
        </p-table>
      </section>
    }

    <p-dialog [header]="heading()" [visible]="dialog() !== null" (visibleChange)="close()" [modal]="true" styleClass="dialog-sm">
      @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
      @switch (dialog()) {
        @case ('book') {
          <form [formGroup]="bookForm" (ngSubmit)="save()" class="form">
            <app-form-field [error]="saving.of('codigo')" [label]="common.CODE" for="codigo" [control]="bookForm.controls.codigo">
              <input pInputText id="codigo" formControlName="codigo" maxlength="10" />
            </app-form-field>
            <app-form-field [error]="saving.of('nombre')" [label]="common.NAME" for="nombre" [control]="bookForm.controls.nombre">
              <input pInputText id="nombre" formControlName="nombre" maxlength="120" />
            </app-form-field>
            <button type="submit" class="sr-only">{{ common.SAVE }}</button>
          </form>
        }
        @case ('year') {
          <form [formGroup]="yearForm" (ngSubmit)="save()" class="form">
            <app-form-field [error]="saving.of('nombre')" [label]="common.NAME" for="anio" [control]="yearForm.controls.nombre">
              <input pInputText id="anio" formControlName="nombre" maxlength="20" />
            </app-form-field>
            <app-form-field [error]="saving.of('inicio')" [label]="ui.START" for="inicio" [control]="yearForm.controls.inicio">
              <input pInputText type="date" id="inicio" formControlName="inicio" />
            </app-form-field>
            <app-form-field [error]="saving.of('fin')" [label]="ui.END" for="fin" [control]="yearForm.controls.fin">
              <input pInputText type="date" id="fin" formControlName="fin" />
            </app-form-field>
            <div class="form-check">
              <p-checkbox inputId="mensuales" formControlName="periodosMensuales" [binary]="true" /><label for="mensuales">{{ ui.MONTHLY }}</label>
            </div>
            <button type="submit" class="sr-only">{{ common.SAVE }}</button>
          </form>
        }
        @case ('period') {
          <form [formGroup]="periodForm" (ngSubmit)="save()" class="form">
            <app-form-field [error]="saving.of('ejercicioId')" [label]="ui.YEAR" for="ejercicio" [control]="periodForm.controls.ejercicioId">
              <p-select inputId="ejercicio" formControlName="ejercicioId" [options]="years()" optionLabel="nombre" optionValue="id" appendTo="body" />
            </app-form-field>
            <app-form-field [error]="saving.of('numero')" [label]="ui.NUMBER" for="numero" [control]="periodForm.controls.numero">
              <p-inputNumber inputId="numero" formControlName="numero" [min]="1" [max]="99" />
            </app-form-field>
            <app-form-field [error]="saving.of('inicio')" [label]="ui.START" for="pInicio" [control]="periodForm.controls.inicio">
              <input pInputText type="date" id="pInicio" formControlName="inicio" />
            </app-form-field>
            <app-form-field [error]="saving.of('fin')" [label]="ui.END" for="pFin" [control]="periodForm.controls.fin">
              <input pInputText type="date" id="pFin" formControlName="fin" />
            </app-form-field>
            <button type="submit" class="sr-only">{{ common.SAVE }}</button>
          </form>
        }
      }
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="close()" />
        <p-button [label]="common.SAVE" [loading]="saving.busy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: CONTA_STYLES,
})
export class LibrosPageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly injector = inject(Injector);

  readonly ui = LIBROS_UI;
  readonly common = CONTA_UI;
  readonly books = resource<Libro[]>();
  readonly content = resource<[Ejercicio[], Periodo[]]>();
  readonly book = new FormControl<number | null>(null);
  private readonly bookId = toSignal(this.book.valueChanges, { initialValue: null });
  readonly dialog = signal<Dialog | null>(null);
  readonly bookForm = new FormGroup({ codigo: text(/^[A-Z0-9]{1,10}$/), nombre: text(/.*/) });
  readonly yearForm = new FormGroup({
    nombre: text(/^[A-Za-z0-9-]{1,20}$/), inicio: date(), fin: date(),
    periodosMensuales: new FormControl(true, { nonNullable: true }),
  });
  readonly periodForm = new FormGroup({
    ejercicioId: new FormControl<number | null>(null, Validators.required),
    numero: new FormControl<number | null>(null, Validators.required),
    inicio: date(), fin: date(),
  });

  readonly bookOptions = computed(() => (this.books.data() ?? []).map(b => ({
    value: b.id, label: `${b.codigo} · ${b.nombre}${b.principal ? ` (${LIBROS_UI.MAIN})` : ''}`,
  })));
  readonly years = computed(() => this.content.data()?.[0] ?? []);
  readonly periods = computed(() => {
    const names = new Map(this.years().map(y => [y.id, y.nombre]));
    return (this.content.data()?.[1] ?? []).map(p => ({
      ...p, ejercicio: names.get(p.ejercicioId), stateLabel: LIBROS_UI.PERIOD_STATES[p.estado], severity: LIBROS_UI.PERIOD_SEVERITY[p.estado],
    }));
  });
  readonly heading = computed(() => {
    const dialog = this.dialog();
    return dialog === 'book' ? this.ui.NEW_BOOK : dialog === 'year' ? this.ui.NEW_YEAR : this.ui.NEW_PERIOD;
  });

  readonly saving = command([
    'codigo', 'nombre', 'inicio', 'fin', 'ejercicioId', 'numero',
  ], [this.bookForm, this.yearForm, this.periodForm]);

  constructor() {
    this.book.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.loadContent());
    this.loadBooks();
  }

  loadBooks(): void {
    this.books.load(this.api.libros(), books => {
      if (this.book.value === null) this.book.setValue((books.find(b => b.principal) ?? books[0])?.id ?? null);
    });
  }

  loadContent(): void {
    const id = this.book.value ?? this.bookId();
    if (id !== null) this.content.load(forkJoin([this.api.ejercicios(id), this.api.periodos(id)]));
  }

  open(dialog: Dialog): void {
    this.saving.reset();
    this.bookForm.reset();
    this.yearForm.reset();
    this.periodForm.reset();
    this.periodForm.controls.ejercicioId.setValue(this.years().at(-1)?.id ?? null);
    this.dialog.set(dialog);
  }

  close(): void {
    this.dialog.set(null);
  }

  save(): void {
    const dialog = this.dialog();
    const form: FormGroup = dialog === 'book' ? this.bookForm : dialog === 'year' ? this.yearForm : this.periodForm;
    if (form.invalid) {
      form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const year = this.yearForm.getRawValue();
    const period = this.periodForm.getRawValue();
    const { codigo, nombre } = this.bookForm.getRawValue();
    const request = dialog === 'book' ? this.api.crearLibro(codigo, nombre.trim())
      : dialog === 'year' ? this.api.crearEjercicio({ ...year, libroId: this.book.value! })
        : this.api.crearPeriodo({ ejercicioId: period.ejercicioId!, numero: period.numero!, inicio: period.inicio, fin: period.fin });
    this.saving.run<unknown>(request, () => {
      this.close();
      if (dialog === 'book') this.loadBooks();
      else this.loadContent();
    });
  }
}
