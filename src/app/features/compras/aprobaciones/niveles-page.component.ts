import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { forkJoin } from 'rxjs';
import { COMPRAS_UI } from '@core/constants';
import { Aprobador, NivelAprobacion, Sucursal } from '@core/models';
import { OrdenCompraService, ScopeOptionsService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { secondSignatureText } from '@core/utils/second-signature';

type LevelForm = FormGroup<{
  nombre: FormControl<string>;
  montoDesde: FormControl<number | null>;
  sucursalId: FormControl<number | null>;
  responsables: FormControl<number[]>;
}>;

const newLevel = (level?: NivelAprobacion): LevelForm => new FormGroup({
  nombre: new FormControl(level?.nombre ?? '', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(100)] }),
  montoDesde: new FormControl<number | null>(level?.montoDesde ?? null, [Validators.required, Validators.min(0)]),
  sucursalId: new FormControl<number | null>(level?.sucursalId ?? null),
  responsables: new FormControl<number[]>(level?.responsables ?? [], { nonNullable: true }),
});

@Component({
  selector: 'app-niveles-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ReactiveFormsModule, ButtonModule, InputNumberModule, InputTextModule, MessageModule, MultiSelectModule,
    ProgressSpinnerModule, SelectModule, ToastModule, FormFieldComponent],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ subtitle() }}</p>
      </div>
    </div>

    <section class="surface-panel">
      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (loadError()) {
        <div role="alert" class="stack">
          <p-message severity="error" [text]="loadError()!" />
          <div><p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
        </div>
      } @else {
        <form class="form stack" [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" role="alert" /> }
          @if (levels.length === 0) { <p class="muted">{{ ui.EMPTY }}</p> }
          <div formArrayName="niveles" class="stack">
            @for (level of levels.controls; track level; let i = $index) {
              <div class="level" [formGroupName]="i">
                <span class="position">{{ ui.POSITION(i + 1) }}</span>
                <app-form-field [error]="fieldErrors.of('niveles.' + i + '.nombre')" [label]="ui.NAME" [for]="'nivel-nombre-' + i" [control]="level.controls.nombre">
                  <input pInputText [id]="'nivel-nombre-' + i" formControlName="nombre" maxlength="100" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('niveles.' + i + '.montoDesde')" [label]="ui.AMOUNT" [for]="'nivel-monto-' + i" [control]="level.controls.montoDesde">
                  <p-inputNumber [inputId]="'nivel-monto-' + i" formControlName="montoDesde" [min]="0" mode="currency"
                    currency="USD" locale="en-US" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('niveles.' + i + '.sucursalId')" [label]="common.BRANCH" [for]="'nivel-sucursal-' + i">
                  <p-select [inputId]="'nivel-sucursal-' + i" formControlName="sucursalId" [options]="branches()" optionLabel="nombre"
                    optionValue="id" [showClear]="true" [placeholder]="ui.ALL_BRANCHES" appendTo="body" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('niveles.' + i + '.responsables')" [label]="ui.APPROVERS" [for]="'nivel-resp-' + i"
                  [hint]="level.controls.responsables.value.length === 1 ? ui.ONLY_ONE : null">
                  <p-multiSelect [inputId]="'nivel-resp-' + i" formControlName="responsables" [options]="approvers()"
                    optionLabel="nombre" optionValue="usuarioId" [placeholder]="ui.ANYONE" appendTo="body" />
                </app-form-field>
                <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                  [ariaLabel]="ui.REMOVE(i + 1)" (onClick)="levels.removeAt(i)" />
              </div>
            }
          </div>
          <div class="buttons">
            <p-button type="button" [label]="ui.ADD" icon="pi pi-plus" severity="secondary" [outlined]="true"
              [disabled]="levels.length >= 10" (onClick)="add()" />
            <p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" />
          </div>
        </form>
      }
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
    form { container-type: inline-size; }
    .muted { color: var(--p-text-muted-color); }
    .level {
      display: grid; gap: 0.75rem; align-items: start; padding: 0.75rem; grid-template-columns: 1fr;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius);
    }
    .position { font-weight: 600; grid-column: 1 / -1; }
    .buttons { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; }
    @container (min-width: 55rem) {
      .level { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.6fr) auto; }
      .level > p-button { margin-top: 1.5rem; }
    }
  `,
})
export class NivelesPageComponent {
  private readonly ordenes = inject(OrdenCompraService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = COMPRAS_UI.LEVELS;
  readonly subtitle = secondSignatureText(this.ui.SUBTITLE, this.ui.SUBTITLE_EXEMPT);
  readonly common = COMPRAS_UI.COMMON;
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly approvers = signal<Aprobador[]>([]);
  readonly branches = signal<Sucursal[]>([]);
  readonly form = new FormGroup({ niveles: new FormArray<LevelForm>([]) });

  get levels(): FormArray<LevelForm> { return this.form.controls.niveles; }

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() { this.load(); }

  add(): void { this.levels.push(newLevel()); }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin([this.ordenes.niveles(), this.ordenes.aprobadores(), this.scopeOptions.branches()])
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ([levels, approvers, branches]) => {
          this.approvers.set(approvers);
          this.branches.set(branches.filter(b => b.activa));
          this.fill(levels);
          this.loading.set(false);
        },
        error: (err: UiError) => {
          this.loadError.set(serverDetail(err) || this.ui.LOAD_ERROR);
          this.loading.set(false);
        },
      });
  }

  save(): void {
    this.saveError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) { focusFirstError(this.injector); return; }
    this.saving.set(true);
    const levels = this.levels.controls.map(level => {
      const v = level.getRawValue();
      return {
        nombre: v.nombre.trim(), montoDesde: v.montoDesde!, responsables: v.responsables,
        ...(v.sucursalId === null ? {} : { sucursalId: v.sucursalId }),
      };
    });
    this.ordenes.guardarNiveles(levels).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.fill(saved);
        this.saving.set(false);
        this.toast.add({ severity: 'success', summary: this.ui.SAVED });
      },
      error: (err: UiError) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.saveError.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }

  private fill(levels: NivelAprobacion[]): void {
    this.levels.clear();
    for (const level of levels) this.levels.push(newLevel(level));
  }
}
