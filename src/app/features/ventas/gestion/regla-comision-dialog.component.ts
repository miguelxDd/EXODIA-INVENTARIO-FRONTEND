import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { VENTAS_COMISION_UI } from '@core/constants';
import { BaseComision, ReglaComision, ReglaComisionRequest } from '@core/models';
import { ListaPreciosService, SessionService, VentaGestionService } from '@core/services';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { command } from '@shared/utils/resource';
import { fromIsoDate, toIsoDate } from '../ventas/venta-utils';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';

interface Option { id: number; label: string }

@Component({
  selector: 'app-regla-comision-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DatePickerModule, FechaInicialDirective, DialogModule, InputNumberModule, InputTextModule,
    MessageModule, SelectModule, ProductoPickerComponent, FormFieldComponent],
  template: `
    <p-dialog [header]="rule() ? ui.EDIT_RULE : ui.NEW_RULE" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" styleClass="dialog-lg">
      @if (saving.error()) { <p-message severity="error" [text]="saving.error()!" role="alert" /> }
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="form-grid">
          <app-form-field [label]="ui.NAME" for="rc-nombre" [control]="form.controls.nombre" [error]="saving.of('nombre')">
            <input pInputText id="rc-nombre" formControlName="nombre" maxlength="100" />
          </app-form-field>
          <app-form-field [label]="ui.BASE" for="rc-base" [control]="form.controls.base" [error]="saving.of('base')">
            <p-select inputId="rc-base" formControlName="base" [options]="bases" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.GROUP" for="rc-grupo" [control]="form.controls.grupo" [error]="saving.of('grupo')" [hint]="ui.GROUP_HINT">
            <input pInputText id="rc-grupo" formControlName="grupo" maxlength="40" />
          </app-form-field>
          <app-form-field [label]="ui.PRIORITY" for="rc-prioridad" [control]="form.controls.prioridad" [error]="saving.of('prioridad')">
            <p-inputNumber inputId="rc-prioridad" formControlName="prioridad" />
          </app-form-field>
          <app-form-field [label]="ui.SELLER" for="rc-vendedor" [control]="form.controls.vendedorId" [error]="saving.of('vendedorId')" [hint]="canSeeSellers() ? null : ui.SELLERS_UNAVAILABLE">
            <p-select inputId="rc-vendedor" formControlName="vendedorId" [options]="sellers()" optionLabel="label" optionValue="id"
              [filter]="true" filterBy="label" [showClear]="true" [placeholder]="ui.ALL_SELLERS" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.PRICE_LIST" for="rc-lista" [control]="form.controls.listaPrecioId" [error]="saving.of('listaPrecioId')">
            <p-select inputId="rc-lista" formControlName="listaPrecioId" [options]="lists()" optionLabel="label" optionValue="id"
              [showClear]="true" [placeholder]="ui.ANY" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.PRODUCT" for="rc-producto" [control]="form.controls.productoId" [error]="saving.of('productoId')">
            <app-producto-picker inputId="rc-producto" formControlName="productoId" />
          </app-form-field>
          <app-form-field [label]="ui.CATEGORY" for="rc-categoria" [control]="form.controls.categoriaId" [error]="saving.of('categoriaId')" [hint]="canSeeCategories() ? null : ui.CATEGORIES_UNAVAILABLE">
            <p-select inputId="rc-categoria" formControlName="categoriaId" [options]="categories()" optionLabel="label" optionValue="id"
              [filter]="true" filterBy="label" [showClear]="true" [placeholder]="ui.ANY" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.FROM" for="rc-desde" [control]="form.controls.desde" [error]="saving.of('desde')">
            <p-datepicker appFechaInicial inputId="rc-desde" formControlName="desde" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.TO" for="rc-hasta" [control]="form.controls.hasta" [error]="saving.of('hasta')">
            <p-datepicker appFechaInicial inputId="rc-hasta" formControlName="hasta" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" appendTo="body" />
          </app-form-field>
        </div>
        <label class="check"><p-checkbox formControlName="activa" [binary]="true" /> {{ ui.ACTIVE }}</label>

        <fieldset formArrayName="tramos">
          <legend>{{ ui.TIERS }}</legend>
          @for (tier of tiers.controls; track tier; let i = $index) {
            <div class="tier" [formGroupName]="i">
              <app-form-field [label]="ui.TIER_FROM" [for]="'rc-desde-' + i" [control]="tier.controls.desde" [error]="saving.of('tramos.' + i + '.desde')">
                <p-inputNumber [inputId]="'rc-desde-' + i" formControlName="desde" mode="currency" currency="USD" locale="en-US" [min]="0" />
              </app-form-field>
              <app-form-field [label]="ui.TIER_PERCENT" [for]="'rc-pct-' + i" [control]="tier.controls.porcentaje" [error]="saving.of('tramos.' + i + '.porcentaje')">
                <p-inputNumber [inputId]="'rc-pct-' + i" formControlName="porcentaje" [min]="0" [max]="100" [maxFractionDigits]="4" suffix=" %" />
              </app-form-field>
              @if (tiers.length > 1) {
                <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="ui.REMOVE_TIER" (onClick)="removeTier(i)" />
              }
            </div>
          }
          @if (tiers.length < 20) {
            <p-button type="button" [label]="ui.ADD_TIER" icon="pi pi-plus" [text]="true" (onClick)="addTier()" />
          }
        </fieldset>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="closed.emit()" />
        <p-button type="button" [label]="ui.SAVE" [loading]="saving.busy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    form { display: flex; flex-direction: column; gap: 1rem; }
    fieldset { display: flex; flex-direction: column; gap: 0.5rem; border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius); padding: 0.75rem; min-width: 0; }
    .tier { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem; }
    .check { display: flex; align-items: center; gap: 0.5rem; }
  `,
})
export class ReglaComisionDialogComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaGestionService);
  private readonly precios = inject(ListaPreciosService);
  private readonly session = inject(SessionService);
  private readonly fb = inject(FormBuilder);
  private readonly injector = inject(Injector);

  readonly rule = input<ReglaComision | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  readonly ui = VENTAS_COMISION_UI;
  readonly bases = (Object.keys(VENTAS_COMISION_UI.BASES) as BaseComision[]).map(value => ({ value, label: VENTAS_COMISION_UI.BASES[value] }));
  readonly sellers = signal<Option[]>([]);
  readonly lists = signal<Option[]>([]);
  readonly categories = signal<Option[]>([]);
  readonly canSeeSellers = computed(() => this.session.can('ventas.vendedor.asignar'));
  readonly canSeeCategories = computed(() => this.session.can('catalogo.categoria.consultar'));

  readonly form = this.fb.group({
    nombre: ['', Validators.required],
    base: this.fb.nonNullable.control<BaseComision>('VENTA_NETA'),
    grupo: ['General', Validators.required],
    prioridad: [1 as number | null, Validators.required],
    vendedorId: [null as number | null],
    listaPrecioId: [null as number | null],
    productoId: [null as number | null],
    categoriaId: [null as number | null],
    desde: [businessNow() as Date | null, Validators.required],
    hasta: [null as Date | null],
    activa: this.fb.nonNullable.control(true),
    tramos: this.fb.array([this.tier(0, null)]),
  });

  readonly saving = command([...Object.keys(this.form.controls), 'tramos.*.desde', 'tramos.*.porcentaje'], this.form);

  get tiers(): FormArray<ReturnType<ReglaComisionDialogComponent['tier']>> { return this.form.controls.tramos; }

  ngOnInit(): void {
    const rule = this.rule();
    if (rule) {
      this.tiers.clear();
      rule.tramos.forEach(t => this.tiers.push(this.tier(t.desde, t.porcentaje)));
      this.form.patchValue({
        nombre: rule.nombre, base: rule.base, grupo: rule.grupo, prioridad: rule.prioridad, vendedorId: rule.vendedorId,
        listaPrecioId: rule.listaPrecioId, productoId: rule.productoId, categoriaId: rule.categoriaId,
        desde: fromIsoDate(rule.desde), hasta: rule.hasta ? fromIsoDate(rule.hasta) : null, activa: rule.activa,
      });
    }
    if (rule?.vendedorId) this.sellers.set([{ id: rule.vendedorId, label: rule.vendedorNombre ?? this.ui.NO_NAME }]);
    if (this.canSeeSellers()) {
      this.ventas.vendedores().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: sellers => this.sellers.update(current => [
          ...current.filter(c => !sellers.some(s => s.usuarioId === c.id)),
          ...sellers.map(s => ({ id: s.usuarioId, label: s.nombre })),
        ]),
      });
    }
    this.precios.listas().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: lists => this.lists.set(lists.map(l => ({ id: l.id, label: l.nombre }))),
      error: () => this.lists.set([]),
    });
    if (this.canSeeCategories()) {
      this.ventas.categorias().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => this.categories.set(list.map(c => ({ id: c.id, label: c.ruta || c.nombre }))),
        error: () => this.categories.set([]),
      });
    }
  }

  addTier(): void { this.tiers.push(this.tier(null, null)); }
  removeTier(index: number): void { this.tiers.removeAt(index); }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    const request: ReglaComisionRequest = {
      nombre: v.nombre!.trim(), base: v.base, grupo: v.grupo!.trim(), prioridad: v.prioridad!,
      vendedorId: v.vendedorId, listaPrecioId: v.listaPrecioId, productoId: v.productoId, categoriaId: v.categoriaId,
      desde: toIsoDate(v.desde!), hasta: v.hasta ? toIsoDate(v.hasta) : null, activa: v.activa,
      tramos: v.tramos.map(t => ({ desde: t.desde!, porcentaje: t.porcentaje! })),
    };
    const rule = this.rule();
    this.saving.run(rule ? this.ventas.actualizarRegla(rule.id, rule.version, request) : this.ventas.crearRegla(request),
      () => this.saved.emit());
  }

  private tier(desde: number | null, porcentaje: number | null) {
    return this.fb.group({
      desde: [desde, Validators.required],
      porcentaje: [porcentaje, Validators.required],
    });
  }
}
