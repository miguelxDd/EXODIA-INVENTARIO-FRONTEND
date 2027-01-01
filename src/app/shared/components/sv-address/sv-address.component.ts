import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SV_ADDRESS_UI } from '@core/constants';
import { DivisionMh, UbicacionesMh } from '@core/models';
import { UbicacionMhService } from '@core/services';
import { SvAddressControls } from '../../forms/sv-address';
import { FormFieldComponent } from '../form-field/form-field.component';

type DivisionField = 'municipio' | 'distrito';
const NONE: DivisionMh[] = [];

/** Salvadoran address with cascading MH selectors. The host form provides `svAddressControls()`. */
@Component({
  selector: 'app-sv-address',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormFieldComponent, ButtonModule, InputTextModule, MessageModule, SelectModule],
  template: `
    @if (failed()) {
      <p-message severity="warn" [text]="ui.LOAD_ERROR" />
      <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
    }
    <div class="form-grid form-grid--3" [formGroup]="group()">
      <app-form-field [label]="ui.DEPARTMENT" [for]="idPrefix() + '-departamento'" [control]="controls().departamento" [error]="serverError()('departamento')">
        <p-select [inputId]="idPrefix() + '-departamento'" formControlName="departamento" [options]="departments()"
          optionLabel="nombre" optionValue="codigo" [placeholder]="catalog() ? ui.DEPARTMENT_PLACEHOLDER : ui.LOADING"
          [filter]="true" [showClear]="true" appendTo="body" />
      </app-form-field>
      <app-form-field [label]="ui.MUNICIPALITY" [for]="idPrefix() + '-municipio'" [control]="controls().municipio" [error]="serverError()('municipio')"
        [required]="!!department()" [hint]="staleHint('municipio')">
        <p-select [inputId]="idPrefix() + '-municipio'" formControlName="municipio" [options]="municipalities()"
          optionLabel="nombre" optionValue="codigo"
          [placeholder]="department() ? ui.MUNICIPALITY_PLACEHOLDER : ui.NEEDS_DEPARTMENT" [filter]="true" appendTo="body" />
      </app-form-field>
      <app-form-field [label]="ui.DISTRICT" [for]="idPrefix() + '-distrito'" [control]="controls().distrito" [error]="serverError()('distrito')"
        [required]="!!department()" [hint]="staleHint('distrito')">
        <p-select [inputId]="idPrefix() + '-distrito'" formControlName="distrito" [options]="districts()"
          optionLabel="nombre" optionValue="codigo"
          [placeholder]="department() ? ui.DISTRICT_PLACEHOLDER : ui.NEEDS_DEPARTMENT" [filter]="true" appendTo="body" />
      </app-form-field>
      <app-form-field class="span-full" [label]="ui.STREET" [for]="idPrefix() + '-complemento'"
        [control]="controls().complemento" [error]="serverError()('complemento')">
        <input [id]="idPrefix() + '-complemento'" pInputText formControlName="complemento" maxlength="250" autocomplete="off" />
      </app-form-field>
    </div>
  `,
  styles: `:host { display: flex; flex-direction: column; gap: var(--form-gap); min-width: 0; }`,
})
export class SvAddressComponent {
  private readonly service = inject(UbicacionMhService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly revision = signal(0);
  private readonly stale = signal<Partial<Record<DivisionField, string>>>({});

  readonly form = input.required<FormGroup<any>>();
  readonly idPrefix = input.required<string>();
  readonly serverError = input<(field: string) => string | null>(() => null);

  protected readonly ui = SV_ADDRESS_UI;
  protected readonly catalog = signal<UbicacionesMh | null>(null);
  protected readonly failed = signal(false);
  protected readonly group = computed(() => this.form() as FormGroup);
  protected readonly controls = computed(() => this.form().controls as unknown as SvAddressControls);

  protected readonly department = computed(() => {
    this.revision();
    return this.controls().departamento.value;
  });
  protected readonly departments = computed(() => this.catalog()?.departamentos ?? []);
  protected readonly municipalities = computed(() => this.within(this.catalog()?.municipios));
  protected readonly districts = computed(() => this.within(this.catalog()?.distritos));

  constructor() {
    this.load();
    effect(onCleanup => {
      const { departamento } = this.controls();
      const values = this.form().valueChanges.subscribe(() => this.revision.update(n => n + 1));
      // Only a user or programmatic change of department revalidates the dependent fields.
      let previous = departamento.value;
      const changes = departamento.valueChanges.subscribe(value => {
        if (previous && value !== previous) this.clearDivisions();
        previous = value;
        this.revalidate();
      });
      onCleanup(() => {
        values.unsubscribe();
        changes.unsubscribe();
      });
      untracked(() => this.revalidate());
    });
    effect(() => {
      const catalog = this.catalog();
      this.revision();
      if (catalog) untracked(() => this.dropStale(catalog));
    });
  }

  protected load(): void {
    this.failed.set(false);
    this.service.obtener().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: catalog => this.catalog.set(catalog),
      error: () => this.failed.set(true),
    });
  }

  protected staleHint(field: DivisionField): string | null {
    const code = this.stale()[field];
    return code && !this.controls()[field].value ? this.ui.STALE(code) : null;
  }

  private within(divisions: DivisionMh[] | undefined): DivisionMh[] {
    const department = this.department();
    return divisions?.filter(d => d.departamento === department) ?? NONE;
  }

  private revalidate(): void {
    const { municipio, distrito } = this.controls();
    municipio.updateValueAndValidity();
    distrito.updateValueAndValidity();
    this.revision.update(n => n + 1);
  }

  private clearDivisions(): void {
    this.stale.set({});
    this.controls().municipio.setValue('');
    this.controls().distrito.setValue('');
  }

  // A code saved under an older division would otherwise stay hidden behind an empty selector.
  private dropStale(catalog: UbicacionesMh): void {
    const { departamento, municipio, distrito } = this.controls();
    const department = departamento.value;
    if (!department) return;
    const check = (field: DivisionField, control: typeof municipio, divisions: DivisionMh[]) => {
      const code = control.value;
      if (!code || divisions.some(d => d.departamento === department && d.codigo === code)) return;
      this.stale.update(current => ({ ...current, [field]: code }));
      control.setValue('');
    };
    check('municipio', municipio, catalog.municipios);
    check('distrito', distrito, catalog.distritos);
  }
}
