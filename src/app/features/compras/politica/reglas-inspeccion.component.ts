import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { INSPECCION_UI } from '@core/constants';
import { CriterioInspeccion, ReglaInspeccion } from '@core/models';
import { CategoriaService, InspeccionService } from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-reglas-inspeccion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, SelectModule, FormFieldComponent,
    ProductoLabelComponent, ProductoPickerComponent, TerceroLabelComponent, TerceroPickerComponent],
  template: `
    <h3>{{ ui.RULES.TITLE }}</h3>
    <p class="muted">{{ ui.RULES.HELP }}</p>
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    <ul>
      @for (rule of rules(); track rule.id) {
        <li>
          <strong>{{ ui.RULES.CRITERIA[rule.criterio] }}</strong>
          @switch (rule.criterio) {
            @case ('PRODUCTO') { <app-producto-label [id]="rule.referenciaId" /> }
            @case ('PROVEEDOR') { <app-tercero-label [id]="rule.referenciaId" /> }
            @default { <span>{{ categoryName(rule.referenciaId) }}</span> }
          }
          @if (rule.motivo) { <small class="muted">{{ rule.motivo }}</small> }
          <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
            [ariaLabel]="ui.RULES.REMOVE(ui.RULES.CRITERIA[rule.criterio])" (onClick)="remove(rule)" />
        </li>
      } @empty {
        <li class="muted">{{ ui.RULES.EMPTY }}</li>
      }
    </ul>
    <div [formGroup]="form" class="add">
      <app-form-field [label]="ui.RULES.CRITERION" for="ri-criterio">
        <p-select inputId="ri-criterio" formControlName="criterio" [options]="criteria" optionLabel="label" optionValue="value" appendTo="body" />
      </app-form-field>
      <app-form-field [label]="ui.RULES.CRITERIA[criterion()]" for="ri-ref" [control]="form.controls.referenciaId"
        [error]="errors.of('referenciaId')" [messages]="{ required: ui.REQUIRED }">
        @switch (criterion()) {
          @case ('PRODUCTO') { <app-producto-picker inputId="ri-ref" formControlName="referenciaId" /> }
          @case ('PROVEEDOR') { <app-tercero-picker inputId="ri-ref" formControlName="referenciaId" partyRole="PROVEEDOR" /> }
          @default {
            <p-select inputId="ri-ref" formControlName="referenciaId" [options]="categories()" optionLabel="label" optionValue="value"
              [filter]="true" filterBy="label" appendTo="body" />
          }
        }
      </app-form-field>
      <app-form-field [label]="ui.RULES.REASON" for="ri-motivo">
        <input pInputText id="ri-motivo" formControlName="motivo" maxlength="300" (keydown.enter)="$event.preventDefault(); add()" />
      </app-form-field>
      <p-button type="button" [label]="ui.RULES.ADD" icon="pi pi-plus" severity="secondary" [loading]="saving()" (onClick)="add()" />
    </div>
  `,
  styles: `
    h3 { font-size: 1rem; }
    ul { list-style: none; padding: 0; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    .add { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; }
    .add app-form-field { flex: 1 1 14rem; min-width: 0; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class ReglasInspeccionComponent {
  private readonly api = inject(InspeccionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = INSPECCION_UI;
  readonly criteria = (Object.keys(INSPECCION_UI.RULES.CRITERIA) as CriterioInspeccion[])
    .map(value => ({ value, label: INSPECCION_UI.RULES.CRITERIA[value] }));
  readonly rules = signal<ReglaInspeccion[]>([]);
  readonly categories = signal<{ value: number; label: string }[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({
    criterio: new FormControl<CriterioInspeccion>('PRODUCTO', { nonNullable: true }),
    referenciaId: new FormControl<number | null>(null, Validators.required),
    motivo: new FormControl('', { nonNullable: true }),
  });
  readonly errors = serverFieldErrors([this.form]);
  readonly criterion = toSignal(this.form.controls.criterio.valueChanges, { initialValue: 'PRODUCTO' as CriterioInspeccion });

  constructor() {
    this.form.controls.criterio.valueChanges.pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.referenciaId.reset());
    const failed = (err: UiError) => this.error.set(serverDetail(err) || this.ui.RULES.LOAD_ERROR);
    this.api.reglas().pipe(takeUntilDestroyed()).subscribe({ next: rules => this.rules.set(rules), error: failed });
    inject(CategoriaService).listar().pipe(takeUntilDestroyed()).subscribe({
      next: list => this.categories.set(list.map(c => ({ value: c.id, label: c.ruta }))), error: failed,
    });
  }

  categoryName(id: number): string {
    return this.categories().find(c => c.value === id)?.label ?? this.ui.RULES.UNKNOWN_CATEGORY;
  }

  add(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const { criterio, referenciaId, motivo } = this.form.getRawValue();
    this.saving.set(true);
    this.api.agregarRegla(criterio, referenciaId!, motivo.trim() || undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rule => {
        this.saving.set(false);
        this.rules.update(list => [...list, rule]);
        this.form.controls.referenciaId.reset();
        this.form.controls.motivo.reset();
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err)) this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }

  remove(rule: ReglaInspeccion): void {
    this.error.set(null);
    this.api.quitarRegla(rule.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.rules.update(list => list.filter(r => r.id !== rule.id)),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.SAVE_ERROR),
    });
  }
}
