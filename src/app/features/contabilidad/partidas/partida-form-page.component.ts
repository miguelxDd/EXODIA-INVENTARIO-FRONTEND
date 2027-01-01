import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { catchError, forkJoin, of } from 'rxjs';
import { CONTA_UI, PARTIDAS_UI } from '@core/constants';
import { CuentaContable, Dimension, Libro, Partida, PartidaLinea, PartidaRequest, Sentido, Sucursal, TipoPartida } from '@core/models';
import { ContabilidadService, ScopeOptionsService, TerceroService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { command, resource } from '@shared/utils/resource';
import { toIsoDate } from '../../compras/ordenes/orden-utils';
import { accountLabel } from '../plan/plan-tree';
import { CONTA_STYLES } from '../conta-styles';
import { businessNow } from '@core/utils/business-date';

interface Catalog {
  books: Libro[];
  accounts: CuentaContable[];
  centers: Dimension[];
  projects: Dimension[];
  branches: Sucursal[];
}

type ThirdType = PartidaLinea['terceroTipo'];

const newLine = (line?: PartidaLinea, side: Sentido = 'DEBE') => new FormGroup({
  cuentaId: new FormControl<number | null>(line?.cuentaId ?? null, Validators.required),
  sentido: new FormControl<Sentido>(line?.sentido ?? side, { nonNullable: true }),
  importe: new FormControl<number | null>(line?.importe ?? null, [Validators.required, Validators.min(0.01)]),
  sucursalId: new FormControl<number | null>(line?.sucursalId ?? null),
  centroCostoId: new FormControl<number | null>(line?.centroCostoId ?? null),
  proyectoId: new FormControl<number | null>(line?.proyectoId ?? null),
  terceroTipo: new FormControl<ThirdType>(line?.terceroTipo ?? null),
  terceroId: new FormControl<number | null>(line?.terceroId ?? null),
  terceroNombre: new FormControl(line?.terceroNombre ?? '', { nonNullable: true }),
  glosa: new FormControl(line?.glosa ?? '', { nonNullable: true }),
});

export type LineForm = ReturnType<typeof newLine>;

/** Sums in cents so decimals never leave a phantom difference. */
export function totals(lines: readonly { sentido: Sentido; importe: number | null }[]) {
  const sum = (side: Sentido) => lines.filter(l => l.sentido === side).reduce((s, l) => s + Math.round((l.importe ?? 0) * 100), 0);
  const debe = sum('DEBE');
  const haber = sum('HABER');
  return { debe: debe / 100, haber: haber / 100, diferencia: Math.abs(debe - haber) / 100, cuadra: debe === haber && debe > 0 };
}

@Component({
  selector: 'app-partida-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, ButtonModule, InputNumberModule, InputTextModule, MessageModule,
    ProgressSpinnerModule, SelectModule, FormFieldComponent, LoadErrorComponent, TerceroPickerComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ editingId ? ui.EDIT_TITLE : ui.NEW }}</h1></div>
      <p-button [label]="common.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/contabilidad/partidas" />
    </div>

    @if (catalog.error() || entry.error()) {
      <app-load-error [message]="catalog.error() || entry.error()!" (retry)="load()" />
    } @else if (catalog.loading() || entry.loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (catalog.data()) {
      <form [formGroup]="form" (ngSubmit)="save()" class="form">
        <div class="surface-panel form-grid form-grid--3">
          <app-form-field [error]="saving.of('libroId')" [label]="common.BOOK" for="libro" [control]="form.controls.libroId">
            <p-select inputId="libro" formControlName="libroId" [options]="bookOptions()" optionLabel="label" optionValue="value" />
          </app-form-field>
          <app-form-field [error]="saving.of('fechaContable')" [label]="common.DATE" for="fecha" [control]="form.controls.fechaContable">
            <input pInputText type="date" id="fecha" formControlName="fechaContable" />
          </app-form-field>
          <app-form-field [error]="saving.of('tipo')" [label]="ui.TYPE" for="tipo">
            <p-select inputId="tipo" formControlName="tipo" [options]="types" optionLabel="label" optionValue="value" />
          </app-form-field>
          <app-form-field class="span-full" [error]="saving.of('concepto')" [label]="ui.CONCEPT" for="concepto" [control]="form.controls.concepto">
            <input pInputText id="concepto" formControlName="concepto" maxlength="250" />
          </app-form-field>
          <app-form-field [error]="saving.of('referencia')" [label]="ui.REFERENCE" for="referencia">
            <input pInputText id="referencia" formControlName="referencia" maxlength="100" />
          </app-form-field>
        </div>

        <div class="surface-panel form-lines" formArrayName="lineas">
          <h2>{{ ui.LINES }}</h2>
          @for (line of lines.controls; track line; let i = $index) {
            <fieldset class="form-line" [formGroupName]="i">
              <div class="form-line-header">
                <legend class="sr-only">{{ ui.LINE(i + 1) }}</legend>
                <span aria-hidden="true">{{ ui.LINE(i + 1) }}</span>
                <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="ui.REMOVE_LINE(i + 1)"
                  [disabled]="lines.length <= 2" (onClick)="removeLine(i)" />
              </div>
              <div class="form-grid form-grid--3">
                <app-form-field [error]="saving.of('lineas.' + i + '.cuentaId')" [label]="ui.ACCOUNT" [for]="'cuenta' + i" [control]="line.controls.cuentaId">
                  <p-select [inputId]="'cuenta' + i" formControlName="cuentaId" [options]="accountOptions()" optionLabel="label"
                    optionValue="value" [filter]="true" appendTo="body" />
                </app-form-field>
                <app-form-field [error]="saving.of('lineas.' + i + '.sentido')" [label]="ui.SIDE" [for]="'sentido' + i">
                  <p-select [inputId]="'sentido' + i" formControlName="sentido" [options]="sides" optionLabel="label" optionValue="value" appendTo="body" />
                </app-form-field>
                <app-form-field [error]="saving.of('lineas.' + i + '.importe')" [label]="ui.AMOUNT" [for]="'importe' + i" [control]="line.controls.importe">
                  <p-inputNumber [inputId]="'importe' + i" formControlName="importe" mode="currency" currency="USD" locale="en-US" />
                </app-form-field>
                <app-form-field [error]="saving.of('lineas.' + i + '.sucursalId')" [label]="ui.BRANCH" [for]="'sucursal' + i" [hint]="hint(line, 'requiereSucursal')">
                  <p-select [inputId]="'sucursal' + i" formControlName="sucursalId" [options]="branchOptions()" optionLabel="label"
                    optionValue="value" [showClear]="true" [placeholder]="ui.NONE" appendTo="body" />
                </app-form-field>
                <app-form-field [error]="saving.of('lineas.' + i + '.centroCostoId')" [label]="ui.COST_CENTER" [for]="'centro' + i" [hint]="hint(line, 'requiereCentroCosto')">
                  <p-select [inputId]="'centro' + i" formControlName="centroCostoId" [options]="centerOptions()" optionLabel="label"
                    optionValue="value" [showClear]="true" [placeholder]="ui.NONE" appendTo="body" />
                </app-form-field>
                <app-form-field [error]="saving.of('lineas.' + i + '.proyectoId')" [label]="ui.PROJECT" [for]="'proyecto' + i" [hint]="hint(line, 'requiereProyecto')">
                  <p-select [inputId]="'proyecto' + i" formControlName="proyectoId" [options]="projectOptions()" optionLabel="label"
                    optionValue="value" [showClear]="true" [placeholder]="ui.NONE" appendTo="body" />
                </app-form-field>
                <app-form-field [error]="saving.of('lineas.' + i + '.terceroTipo')" [label]="ui.THIRD_PARTY" [for]="'tipoTercero' + i" [hint]="hint(line, 'requiereTercero')">
                  <p-select [inputId]="'tipoTercero' + i" formControlName="terceroTipo" [options]="thirdTypes" optionLabel="label"
                    optionValue="value" [showClear]="true" [placeholder]="ui.NONE" appendTo="body" (onChange)="clearThird(line)" />
                </app-form-field>
                @if (line.controls.terceroTipo.value === 'CLIENTE' || line.controls.terceroTipo.value === 'PROVEEDOR') {
                  <app-form-field [error]="saving.of('lineas.' + i + '.terceroId')" [label]="ui.THIRD_PARTY_NAME" [for]="'tercero' + i">
                    <app-tercero-picker [inputId]="'tercero' + i" formControlName="terceroId" [partyRole]="$any(line.controls.terceroTipo.value)" />
                  </app-form-field>
                } @else if (line.controls.terceroTipo.value === 'OTRO') {
                  <app-form-field [error]="saving.of('lineas.' + i + '.terceroNombre')" [label]="ui.THIRD_PARTY_NAME" [for]="'nombre' + i">
                    <input pInputText [id]="'nombre' + i" formControlName="terceroNombre" maxlength="250" />
                  </app-form-field>
                }
                <app-form-field [error]="saving.of('lineas.' + i + '.glosa')" [label]="ui.MEMO" [for]="'glosa' + i">
                  <input pInputText [id]="'glosa' + i" formControlName="glosa" maxlength="250" />
                </app-form-field>
              </div>
            </fieldset>
          }
          <div><p-button type="button" [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" [outlined]="true" (onClick)="addLine()" /></div>
        </div>

        <dl class="facts" aria-live="polite">
          <div><dt>{{ ui.TOTAL_DEBIT }}</dt><dd>{{ sum().debe | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
          <div><dt>{{ ui.TOTAL_CREDIT }}</dt><dd>{{ sum().haber | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
          <div><dt>{{ ui.DIFFERENCE }}</dt><dd>{{ sum().diferencia | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
        </dl>
        <p-message [severity]="sum().cuadra ? 'success' : 'warn'" [text]="sum().cuadra ? ui.BALANCED : ui.UNBALANCED" />
        @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
        <div class="form-actions form-actions--sticky">
          <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" routerLink="/contabilidad/partidas" />
          <p-button type="submit" [label]="ui.SAVE" icon="pi pi-save" [loading]="saving.busy()" />
        </div>
      </form>
    }
  `,
  styles: CONTA_STYLES,
})
export class PartidaFormPageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly scopes = inject(ScopeOptionsService);
  private readonly parties = inject(TerceroService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submission = new IdempotentSubmission();

  readonly editingId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || null;
  readonly ui = PARTIDAS_UI;
  readonly common = CONTA_UI;
  readonly types = PARTIDAS_UI.MANUAL_TYPES.map(value => ({ value, label: PARTIDAS_UI.TYPES[value] }));
  readonly sides = Object.entries(CONTA_UI.SIDES).map(([value, label]) => ({ value, label }));
  readonly thirdTypes = PARTIDAS_UI.THIRD_TYPES;
  readonly catalog = resource<Catalog>();
  readonly entry = resource<Partida>();
  private readonly version = signal<number | undefined>(undefined);

  readonly form = new FormGroup({
    libroId: new FormControl<number | null>(null, Validators.required),
    fechaContable: new FormControl(toIsoDate(businessNow()), { nonNullable: true, validators: [Validators.required] }),
    tipo: new FormControl<TipoPartida>('DIARIO', { nonNullable: true }),
    concepto: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    referencia: new FormControl('', { nonNullable: true }),
    lineas: new FormArray<LineForm>([newLine(), newLine(undefined, 'HABER')]),
  });
  private readonly changes = toSignal(this.form.valueChanges);
  readonly sum = computed(() => {
    this.changes();
    return totals(this.lines.getRawValue());
  });

  readonly bookOptions = computed(() => (this.catalog.data()?.books ?? []).map(b => ({ value: b.id, label: `${b.codigo} · ${b.nombre}` })));
  readonly accountOptions = computed(() => (this.catalog.data()?.accounts ?? []).filter(c => c.imputable && c.activa)
    .map(c => ({ value: c.id, label: accountLabel(c) })));
  readonly centerOptions = computed(() => dimensionOptions(this.catalog.data()?.centers));
  readonly projectOptions = computed(() => dimensionOptions(this.catalog.data()?.projects));
  readonly branchOptions = computed(() => (this.catalog.data()?.branches ?? [])
    .map(s => ({ value: s.id, label: `${s.codigo} · ${s.nombre}` })));

  get lines(): FormArray<LineForm> {
    return this.form.controls.lineas;
  }

  readonly saving = command([
    'libroId', 'fechaContable', 'tipo', 'concepto', 'referencia', 'lineas.*.cuentaId', 'lineas.*.sentido', 'lineas.*.importe', 'lineas.*.sucursalId', 'lineas.*.centroCostoId', 'lineas.*.proyectoId', 'lineas.*.terceroTipo', 'lineas.*.terceroId', 'lineas.*.terceroNombre', 'lineas.*.glosa',
  ], this.form);

  constructor() {
    this.load();
  }

  load(): void {
    this.catalog.load(forkJoin({
      books: this.api.libros(),
      accounts: this.api.cuentas(),
      centers: this.api.dimensiones('CENTRO_COSTO'),
      projects: this.api.dimensiones('PROYECTO'),
      branches: this.scopes.branches().pipe(catchError(() => of([] as Sucursal[]))),
    }), ({ books }) => {
      if (!this.editingId) this.form.controls.libroId.setValue((books.find(b => b.principal) ?? books[0])?.id ?? null);
    });
    if (this.editingId) this.entry.load(this.api.partida(this.editingId), entry => this.fill(entry));
  }

  hint(line: LineForm, flag: 'requiereTercero' | 'requiereCentroCosto' | 'requiereProyecto' | 'requiereSucursal'): string | null {
    const account = this.catalog.data()?.accounts.find(c => c.id === line.controls.cuentaId.value);
    return account?.[flag] ? this.ui.REQUIRED_BY_ACCOUNT : null;
  }

  addLine(): void {
    const { diferencia, debe, haber } = this.sum();
    const line = newLine(undefined, debe > haber ? 'HABER' : 'DEBE');
    if (diferencia) line.controls.importe.setValue(diferencia);
    this.lines.push(line);
  }

  removeLine(index: number): void {
    this.lines.removeAt(index);
  }

  clearThird(line: LineForm): void {
    line.patchValue({ terceroId: null, terceroNombre: '' });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const unnamed = this.lines.getRawValue()
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => line.terceroId !== null && line.terceroTipo !== 'OTRO');
    // The server stores the name next to the id, and the picker only gives the id.
    const names = unnamed.length
      ? forkJoin(unnamed.map(({ line }) => this.parties.obtenerPorId(line.terceroId!)))
      : of([]);
    this.saving.reset();
    names.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: found => {
        found.forEach((party, i) => this.lines.at(unnamed[i].index).controls.terceroNombre.setValue(party.nombre));
        this.send();
      },
      error: () => this.saving.error.set(this.ui.CATALOG_ERROR),
    });
  }

  private send(): void {
    const value = this.form.getRawValue();
    const body: PartidaRequest = {
      libroId: value.libroId!,
      fechaContable: value.fechaContable,
      tipo: value.tipo,
      concepto: value.concepto.trim(),
      referencia: value.referencia.trim() || null,
      lineas: value.lineas.map(line => ({
        ...line,
        cuentaId: line.cuentaId!,
        importe: line.importe!,
        terceroId: line.terceroTipo === 'OTRO' ? null : line.terceroId,
        terceroNombre: line.terceroTipo ? line.terceroNombre.trim() || null : null,
        glosa: line.glosa.trim() || null,
      })),
    };
    const request = this.editingId
      ? this.api.actualizarPartida(this.editingId, { ...body, version: this.version() })
      : this.api.crearPartida(body, this.submission.keyFor(body));
    this.saving.run(request, saved => void this.router.navigate(['/contabilidad/partidas', saved.cabecera.id]));
  }

  private fill(entry: Partida): void {
    const head = entry.cabecera;
    this.version.set(head.version);
    this.lines.clear();
    entry.lineas.forEach(line => this.lines.push(newLine(line)));
    this.form.patchValue({
      libroId: head.libroId, fechaContable: head.fechaContable, tipo: head.tipo, concepto: head.concepto,
      referencia: head.referencia ?? '',
    });
  }
}

function dimensionOptions(items: Dimension[] | undefined) {
  return (items ?? []).filter(d => d.activo).map(d => ({ value: d.id, label: `${d.codigo} · ${d.nombre}` }));
}
