import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ESTRUCTURA_UI, LOCATIONS_UI, STRUCTURE_TYPE_LABELS } from '@core/constants';
import { GeneracionEstructuraResponse, GenerarEstructuraRequest, NodeType, NodoResponse } from '@core/models';
import { StructureService, WarehouseSetupService, typeOptions } from '@core/services';
import { StructureNodePickerComponent } from '@shared/components/structure-node-picker/structure-node-picker.component';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { MAX_GENERATION_LEVELS, allowedChildTypes, defaultChildType, isAllowedChild } from '@core/utils/structure-hierarchy';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

const UI = ESTRUCTURA_UI.GENERATOR;

type LevelForm = FormGroup<{
  tipo: FormControl<NodeType>;
  cantidad: FormControl<number | null>;
  prefijo: FormControl<string>;
  desde: FormControl<number | null>;
  digitos: FormControl<number | null>;
}>;

const PREFIX = /^[A-Za-z0-9]*$/;

function newLevel(tipo: NodeType): LevelForm {
  return new FormGroup({
    tipo: new FormControl(tipo, { nonNullable: true }),
    cantidad: new FormControl<number | null>(2, { validators: [Validators.required, Validators.min(1), Validators.max(1000)] }),
    prefijo: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(10), Validators.pattern(PREFIX)] }),
    desde: new FormControl<number | null>(null, { validators: [Validators.min(0)] }),
    digitos: new FormControl<number | null>(null, { validators: [Validators.min(1), Validators.max(6)] }),
  });
}

@Component({
  selector: 'app-structure-generator-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, 
    ReactiveFormsModule, DialogModule, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule, MessageModule,
    ProgressSpinnerModule, SelectModule, TableModule, StructureNodePickerComponent,
  ],
  template: `
    <p-dialog [header]="ui.TITLE" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [draggable]="false"
      styleClass="dialog-lg">
      <form class="form" [formGroup]="form" (ngSubmit)="simulate()">
        <p class="field-hint">{{ ui.INTRO }}</p>

        <app-form-field [error]="fieldErrors.of('padreId')" [label]="ui.PARENT" for="gen-parent">
          <app-structure-node-picker inputId="gen-parent" formControlName="padreId" [bodegaId]="bodegaId()" [onlyWithChildren]="true"
            [placeholder]="ui.PARENT_ROOT" (picked)="onParentPicked($event)" />
        </app-form-field>

        <h3 class="group-title">{{ ui.LEVELS }}</h3>
        <div formArrayName="niveles" class="levels">
          @for (level of levels.controls; track level; let i = $index) {
            <div class="level" [formGroupName]="i" role="group" [attr.aria-label]="ui.LEVEL(i + 1)">
              <div class="level-head">
                <strong>{{ ui.LEVEL(i + 1) }}</strong>
                <p-button type="button" icon="pi pi-times" severity="secondary" [text]="true" [rounded]="true"
                  [ariaLabel]="ui.REMOVE_LEVEL(i + 1)" [disabled]="levels.length === 1" (onClick)="removeLevel(i)" />
              </div>
              <div class="form-grid form-grid--3">
                <app-form-field [error]="fieldErrors.of('niveles.' + i + '.tipo')" [label]="ui.TYPE" [for]="'gen-type-' + i" [control]="level.controls.tipo">
                  <p-select [inputId]="'gen-type-' + i" formControlName="tipo" [options]="levelOptions()[i]" optionLabel="label"
                    optionValue="value" appendTo="body" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('niveles.' + i + '.cantidad')" [label]="ui.COUNT" [for]="'gen-count-' + i" [control]="level.controls.cantidad">
                  <p-inputnumber [inputId]="'gen-count-' + i" formControlName="cantidad" [useGrouping]="false" [min]="1" [max]="1000" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('niveles.' + i + '.prefijo')" [label]="ui.PREFIX" [for]="'gen-prefix-' + i" [control]="level.controls.prefijo">
                  <input [id]="'gen-prefix-' + i" pInputText formControlName="prefijo" maxlength="10" [placeholder]="ui.PREFIX_PLACEHOLDER" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('niveles.' + i + '.desde')" [label]="ui.FROM" [for]="'gen-from-' + i">
                  <p-inputnumber [inputId]="'gen-from-' + i" formControlName="desde" [useGrouping]="false" [min]="0" placeholder="1" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('niveles.' + i + '.digitos')" [label]="ui.DIGITS" [for]="'gen-digits-' + i">
                  <p-inputnumber [inputId]="'gen-digits-' + i" formControlName="digitos" [useGrouping]="false" [min]="1" [max]="6" placeholder="2" />
                </app-form-field>
              </div>
            </div>
          }
        </div>
        @if (canAddLevel()) {
          <p-button type="button" [label]="ui.ADD_LEVEL" icon="pi pi-plus" severity="secondary" [outlined]="true" (onClick)="addLevel()" />
        } @else if (levels.length >= maxLevels) {
          <small class="field-hint">{{ ui.MAX_LEVELS }}</small>
        }

        <div class="form-check">
          <p-checkbox inputId="gen-locations-toggle" formControlName="withLocations" [binary]="true" />
          <label for="gen-locations-toggle">{{ ui.LOCATIONS_TOGGLE }}</label>
        </div>
        @if (withLocations()) {
          <div class="level" formGroupName="ubicaciones">
            <strong>{{ ui.LOCATIONS }}</strong>
            <div class="form-grid form-grid--3">
              <app-form-field [error]="fieldErrors.of('ubicaciones.cantidad')" [label]="ui.LOCATIONS_COUNT" for="gen-loc-count" [control]="form.controls.ubicaciones.controls.cantidad">
                <p-inputnumber inputId="gen-loc-count" formControlName="cantidad" [useGrouping]="false" [min]="1" [max]="1000" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('ubicaciones.prefijo')" [label]="ui.PREFIX" for="gen-loc-prefix" [control]="form.controls.ubicaciones.controls.prefijo">
                <input id="gen-loc-prefix" pInputText formControlName="prefijo" maxlength="10" [placeholder]="ui.PREFIX_PLACEHOLDER" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('ubicaciones.desde')" [label]="ui.FROM" for="gen-loc-from">
                <p-inputnumber inputId="gen-loc-from" formControlName="desde" [useGrouping]="false" [min]="0" placeholder="1" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('ubicaciones.digitos')" [label]="ui.DIGITS" for="gen-loc-digits">
                <p-inputnumber inputId="gen-loc-digits" formControlName="digitos" [useGrouping]="false" [min]="1" [max]="6" placeholder="2" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('ubicaciones.tipoUbicacion')" [label]="ui.LOCATION_TYPE" for="gen-loc-type">
                <p-select inputId="gen-loc-type" formControlName="tipoUbicacion" [options]="locationTypes()" optionLabel="label" optionValue="value"
                  [showClear]="true" appendTo="body" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('ubicaciones.tipoZona')" [label]="ui.ZONE_TYPE" for="gen-loc-zone">
                <p-select inputId="gen-loc-zone" formControlName="tipoZona" [options]="zoneTypes()" optionLabel="label" optionValue="value"
                  [showClear]="true" appendTo="body" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('ubicaciones.ambiente')" [label]="ui.ENVIRONMENT" for="gen-loc-env">
                <input id="gen-loc-env" pInputText formControlName="ambiente" maxlength="20" />
              </app-form-field>
            </div>
          </div>
        }

        @if (!request()) { <small class="field-error" role="alert">{{ ui.INVALID }}</small> }
        @if (error()) { <p-message severity="error" [text]="error()!" /> }

        <div class="result" aria-live="polite">
          @if (busy()) {
            <div class="loading-center"><p-progress-spinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }"
              [attr.aria-label]="busy() === 'simulate' ? ui.SIMULATING : ui.GENERATING" /></div>
          } @else if (result(); as r) {
            <p-message [severity]="r.simulada ? 'info' : 'success'" [text]="r.simulada ? ui.RESULT_SIMULATED : ui.RESULT_DONE" />
            @if (stale()) { <p-message severity="warn" [text]="ui.STALE" /> }
            <dl class="totals">
              <div><dt>{{ ui.TOTAL }}</dt><dd>{{ r.total }}</dd></div>
              <div><dt>{{ ui.CREATED }}</dt><dd>{{ r.creados }}</dd></div>
              <div><dt>{{ ui.EXISTING }}</dt><dd>{{ r.existentes }}</dd></div>
            </dl>
            <p-table [value]="r.detalle" styleClass="p-datatable-sm" [tableStyle]="{ 'min-width': '20rem' }">
              <ng-template #header>
                <tr><th>{{ ui.TYPE_COLUMN }}</th><th>{{ ui.CREATED }}</th><th>{{ ui.EXISTING }}</th></tr>
              </ng-template>
              <ng-template #body let-row>
                <tr><td>{{ typeLabel(row.tipo) }}</td><td>{{ row.creados }}</td><td>{{ row.existentes }}</td></tr>
              </ng-template>
            </p-table>
            @if (r.muestra.length) {
              <strong class="sample-title">{{ ui.SAMPLE }}</strong>
              <ul class="sample">
                @for (code of r.muestra; track code) { <li><code>{{ code }}</code></li> }
              </ul>
            }
          } @else {
            <small class="field-hint">{{ ui.NEED_SIMULATION }}</small>
          }
        </div>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CLOSE" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.SIMULATE" icon="pi pi-eye" severity="secondary" [outlined]="true"
          [disabled]="!request() || busy() !== null" [loading]="busy() === 'simulate'" (onClick)="simulate()" />
        <p-button type="button" [label]="ui.GENERATE" icon="pi pi-check" [disabled]="!canGenerate()" [loading]="busy() === 'generate'" (onClick)="generate()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .group-title { margin: 0; font-size: 1rem; }
    .levels { display: grid; gap: var(--form-gap); }
    .level { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: var(--space-sm); display: grid; gap: var(--form-gap); }
    .level-head { display: flex; align-items: center; justify-content: space-between; }
    .result { display: grid; gap: 0.75rem; }
    .totals { display: flex; flex-wrap: wrap; gap: 1.5rem; margin: 0; }
    .totals div { display: grid; }
    .totals dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .totals dd { margin: 0; font-size: 1.4rem; font-weight: 600; }
    .sample { display: flex; flex-wrap: wrap; gap: 0.5rem; list-style: none; margin: 0; padding: 0; }
    .sample-title { font-size: 0.9rem; }
    code { background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
  `,
})
export class StructureGeneratorDialogComponent {
  private readonly structure = inject(StructureService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submission = new IdempotentSubmission();

  readonly visible = model(false);
  readonly bodegaId = input.required<number>();
  readonly initialParent = input<NodoResponse | null>(null);
  readonly generated = output<GeneracionEstructuraResponse>();

  readonly ui = UI;
  readonly maxLevels = MAX_GENERATION_LEVELS;
  private readonly setup = inject(WarehouseSetupService);
  readonly locationTypes = computed(() => typeOptions(this.setup.setup()?.tiposUbicacion, null, LOCATIONS_UI.FORM.INACTIVE_TYPE));
  readonly zoneTypes = computed(() => typeOptions(this.setup.setup()?.tiposZona, null, LOCATIONS_UI.FORM.INACTIVE_TYPE));

  readonly parentNode = signal<NodoResponse | null>(null);
  readonly busy = signal<'simulate' | 'generate' | null>(null);
  readonly error = signal<string | null>(null);
  readonly result = signal<GeneracionEstructuraResponse | null>(null);
  private readonly resultPlan = signal('');
  private readonly revision = signal(0);

  readonly form = new FormGroup({
    padreId: new FormControl<number | null>(null),
    niveles: new FormArray<LevelForm>([]),
    withLocations: new FormControl(false, { nonNullable: true }),
    ubicaciones: new FormGroup({
      cantidad: new FormControl<number | null>(10, { validators: [Validators.required, Validators.min(1), Validators.max(1000)] }),
      prefijo: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(10), Validators.pattern(PREFIX)] }),
      desde: new FormControl<number | null>(null, { validators: [Validators.min(0)] }),
      digitos: new FormControl<number | null>(null, { validators: [Validators.min(1), Validators.max(6)] }),
      tipoUbicacion: new FormControl<string | null>(null),
      tipoZona: new FormControl<string | null>(null),
      ambiente: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(20)] }),
    }),
  });

  get levels(): FormArray<LevelForm> { return this.form.controls.niveles; }

  readonly withLocations = computed(() => { this.revision(); return this.form.controls.withLocations.value; });

  readonly levelOptions = computed(() => {
    this.revision();
    let previous = this.parentNode()?.tipo ?? null;
    return this.levels.controls.map(level => {
      const options = allowedChildTypes(previous).map(value => ({ value, label: STRUCTURE_TYPE_LABELS[value] }));
      previous = level.controls.tipo.value;
      return options;
    });
  });

  readonly request = computed<GenerarEstructuraRequest | null>(() => {
    this.revision();
    return this.form.valid ? this.buildRequest() : null;
  });

  private readonly planKey = computed(() => JSON.stringify(this.request()));
  readonly stale = computed(() => this.result() !== null && this.resultPlan() !== this.planKey());
  readonly canGenerate = computed(() => {
    const result = this.result();
    return !!result && result.simulada && !this.stale() && this.request() !== null && this.busy() === null;
  });
  readonly canAddLevel = computed(() => {
    this.revision();
    const last = this.levels.at(this.levels.length - 1)?.controls.tipo.value ?? this.parentNode()?.tipo ?? null;
    return this.levels.length < MAX_GENERATION_LEVELS && allowedChildTypes(last).length > 0;
  });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.setup.ensure();
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
    effect(() => {
      if (this.visible()) untracked(() => this.open());
    });
  }

  typeLabel(type: string): string {
    return type === 'UBICACION' ? 'Ubicación' : STRUCTURE_TYPE_LABELS[type as NodeType] ?? type;
  }

  onParentPicked(node: NodoResponse | null): void {
    this.parentNode.set(node);
    this.refresh();
  }

  addLevel(): void {
    const last = this.levels.at(this.levels.length - 1)?.controls.tipo.value ?? this.parentNode()?.tipo ?? null;
    const type = defaultChildType(last);
    if (type) this.levels.push(newLevel(type));
  }

  removeLevel(index: number): void {
    this.levels.removeAt(index);
  }

  simulate(): void {
    const request = this.request();
    const bodegaId = this.bodegaId();
    if (!request || this.busy()) return;
    this.run('simulate', this.structure.simulate(bodegaId, request), request, UI.SIMULATE_ERROR);
  }

  generate(): void {
    const request = this.request();
    if (!request || !this.canGenerate()) return;
    this.run('generate', this.structure.generate(this.bodegaId(), request, this.submission.keyFor(request)), request, UI.GENERATE_ERROR);
  }

  private run(kind: 'simulate' | 'generate', call: ReturnType<StructureService['simulate']>, request: GenerarEstructuraRequest, fallback: string): void {
    this.busy.set(kind);
    this.error.set(null);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.busy.set(null);
        this.result.set(response);
        this.resultPlan.set(JSON.stringify(request));
        if (kind === 'generate') {
          this.submission.reset();
          this.generated.emit(response);
        }
      },
      error: (err: unknown) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.busy.set(null);
        this.error.set(codedErrorMessage(err, fallback, { 'INV-014': UI.CONFLICT_ERROR, 'INV-409': UI.IDEMPOTENCY_ERROR }));
      },
    });
  }

  private open(): void {
    const parent = this.initialParent();
    this.parentNode.set(parent);
    this.result.set(null);
    this.error.set(null);
    this.busy.set(null);
    this.submission.reset();
    this.levels.clear({ emitEvent: false });
    this.levels.push(newLevel(defaultChildType(parent?.tipo ?? null) ?? 'ZONA'), { emitEvent: false });
    this.form.patchValue({ padreId: parent?.id ?? null, withLocations: false }, { emitEvent: false });
    this.form.controls.ubicaciones.reset({ cantidad: 10, prefijo: '', desde: null, digitos: null, tipoUbicacion: null, tipoZona: null, ambiente: '' }, { emitEvent: false });
    this.refresh();
  }

  // Keeps each level a valid child of the previous one when a type or the parent changes.
  private refresh(): void {
    const locations = this.form.controls.ubicaciones;
    if (this.form.controls.withLocations.value) locations.enable({ emitEvent: false }); else locations.disable({ emitEvent: false });
    let previous = this.parentNode()?.tipo ?? null;
    for (let i = 0; i < this.levels.length; i++) {
      const control = this.levels.at(i).controls.tipo;
      if (!isAllowedChild(previous, control.value)) {
        const fallback = defaultChildType(previous);
        if (!fallback) {
          while (this.levels.length > i) this.levels.removeAt(this.levels.length - 1, { emitEvent: false });
          break;
        }
        control.setValue(fallback, { emitEvent: false });
      }
      previous = control.value;
    }
    this.revision.update(n => n + 1);
  }

  private buildRequest(): GenerarEstructuraRequest {
    const value = this.form.getRawValue();
    const optional = <T>(v: T | null | undefined | ''): T | undefined => (v === null || v === undefined || v === '' ? undefined : v);
    const locations = value.ubicaciones;
    return {
      padreId: optional(value.padreId),
      niveles: value.niveles.map(level => ({
        tipo: level.tipo,
        cantidad: level.cantidad!,
        prefijo: optional(level.prefijo.trim()),
        desde: optional(level.desde),
        digitos: optional(level.digitos),
      })),
      ubicaciones: value.withLocations ? {
        cantidad: locations.cantidad!,
        prefijo: optional(locations.prefijo.trim()),
        desde: optional(locations.desde),
        digitos: optional(locations.digitos),
        tipoUbicacion: optional(locations.tipoUbicacion),
        tipoZona: optional(locations.tipoZona),
        ambiente: optional(locations.ambiente.trim()),
      } : undefined,
    };
  }
}
