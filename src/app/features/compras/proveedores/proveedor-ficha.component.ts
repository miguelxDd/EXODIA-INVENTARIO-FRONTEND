import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { COMPRAS_UI, PROVEEDOR_UI } from '@core/constants';
import { ContactoProveedor, PerfilProveedor, PerfilProveedorRequest } from '@core/models';
import { CategoriaService, ProveedorComercialService } from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, serverDetail } from '../ordenes/orden-utils';

const contactForm = (contact?: ContactoProveedor) => new FormGroup({
  nombre: new FormControl(contact?.nombre ?? '', { nonNullable: true, validators: [Validators.required, notBlank] }),
  cargo: new FormControl(contact?.cargo ?? '', { nonNullable: true }),
  correo: new FormControl(contact?.correo ?? '', { nonNullable: true, validators: Validators.email }),
  telefono: new FormControl(contact?.telefono ?? '', { nonNullable: true }),
});

@Component({
  selector: 'app-proveedor-ficha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, InputNumberModule, InputTextModule, MessageModule, MultiSelectModule, FormFieldComponent],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
      @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
      <div class="form-grid form-grid--2">
        <app-form-field [label]="ui.CURRENCY" for="pf-moneda" [control]="form.controls.moneda" [error]="errors.of('moneda')"
          [messages]="{ required: ui.REQUIRED, pattern: ui.CURRENCY_INVALID }">
          <input pInputText id="pf-moneda" formControlName="moneda" maxlength="3" />
        </app-form-field>
        <app-form-field [label]="ui.CREDIT" for="pf-credito" [error]="errors.of('diasCredito')">
          <p-inputNumber inputId="pf-credito" formControlName="diasCredito" [min]="0" [max]="3650" />
        </app-form-field>
        <app-form-field [label]="ui.LEAD" for="pf-plazo" [error]="errors.of('plazoEntregaDias')">
          <p-inputNumber inputId="pf-plazo" formControlName="plazoEntregaDias" [min]="0" [max]="3650" />
        </app-form-field>
        <app-form-field [label]="ui.MINIMUM" for="pf-minimo" [error]="errors.of('pedidoMinimo')">
          <p-inputNumber inputId="pf-minimo" formControlName="pedidoMinimo" mode="currency" currency="USD" locale="en-US" [min]="0" />
        </app-form-field>
      </div>
      <app-form-field [label]="ui.TERMS" for="pf-condiciones" [error]="errors.of('condicionesPago')">
        <input pInputText id="pf-condiciones" formControlName="condicionesPago" maxlength="300" />
      </app-form-field>
      <app-form-field [label]="ui.CATEGORIES" for="pf-categorias" [error]="errors.of('categorias')">
        <p-multiSelect inputId="pf-categorias" formControlName="categorias" [options]="categories()" optionLabel="label"
          optionValue="value" [filter]="true" filterBy="label" display="chip" appendTo="body" />
      </app-form-field>

      <fieldset formArrayName="contactos">
        <legend>{{ ui.CONTACTS }}</legend>
        @for (contact of form.controls.contactos.controls; track contact; let i = $index) {
          <div class="contact" [formGroupName]="i">
            <app-form-field [label]="ui.NAME" [for]="'pf-nom-' + i" [control]="contact.controls.nombre"
              [error]="errors.of('contactos.' + i + '.nombre')" [messages]="{ required: ui.REQUIRED }">
              <input pInputText [id]="'pf-nom-' + i" formControlName="nombre" maxlength="150" />
            </app-form-field>
            <app-form-field [label]="ui.ROLE" [for]="'pf-cargo-' + i">
              <input pInputText [id]="'pf-cargo-' + i" formControlName="cargo" maxlength="100" />
            </app-form-field>
            <app-form-field [label]="ui.EMAIL" [for]="'pf-correo-' + i" [control]="contact.controls.correo"
              [error]="errors.of('contactos.' + i + '.correo')" [messages]="{ email: ui.EMAIL_INVALID }">
              <input pInputText type="email" [id]="'pf-correo-' + i" formControlName="correo" maxlength="150" />
            </app-form-field>
            <app-form-field [label]="ui.PHONE" [for]="'pf-tel-' + i">
              <input pInputText [id]="'pf-tel-' + i" formControlName="telefono" maxlength="30" />
            </app-form-field>
            @if (canManage()) {
              <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                [ariaLabel]="ui.REMOVE_CONTACT(i + 1)" (onClick)="form.controls.contactos.removeAt(i)" />
            }
          </div>
        }
        @if (canManage()) {
          <p-button type="button" [label]="ui.ADD_CONTACT" icon="pi pi-plus" severity="secondary" [text]="true" (onClick)="addContact()" />
        }
      </fieldset>
      @if (canManage()) { <p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" /> }
    </form>
  `,
  styles: `
    fieldset { border: 0; margin: 0 0 1rem; padding: 0; }
    legend { font-weight: 600; margin-bottom: 0.5rem; }
    .contact { display: grid; gap: 0.75rem; grid-template-columns: repeat(4, minmax(0, 1fr)) auto; align-items: start; }
    @media (max-width: 56rem) { .contact { grid-template-columns: 1fr; } }
  `,
})
export class ProveedorFichaComponent implements OnInit {
  private readonly api = inject(ProveedorComercialService);
  private readonly categoryApi = inject(CategoriaService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = PROVEEDOR_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly supplierId = input.required<number>();
  readonly profile = input<PerfilProveedor | null>(null);
  readonly canManage = input(false);
  readonly saved = output<PerfilProveedor>();
  readonly stale = output<void>();

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly categories = signal<{ value: number; label: string }[]>([]);
  readonly form = new FormGroup({
    moneda: new FormControl('USD', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[A-Z]{3}$/)] }),
    diasCredito: new FormControl<number | null>(null),
    plazoEntregaDias: new FormControl<number | null>(null),
    pedidoMinimo: new FormControl<number | null>(null),
    condicionesPago: new FormControl('', { nonNullable: true }),
    categorias: new FormControl<number[]>([], { nonNullable: true }),
    contactos: new FormArray<ReturnType<typeof contactForm>>([]),
  });
  readonly errors = serverFieldErrors([this.form]);

  ngOnInit(): void {
    this.categoryApi.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.categories.set(list.map(c => ({ value: c.id, label: c.ruta }))),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
    const profile = this.profile();
    if (profile) {
      this.form.patchValue({
        moneda: profile.moneda, diasCredito: profile.diasCredito, plazoEntregaDias: profile.plazoEntregaDias,
        pedidoMinimo: profile.pedidoMinimo, condicionesPago: profile.condicionesPago ?? '', categorias: profile.categorias ?? [],
      });
      for (const contact of profile.contactos ?? []) this.form.controls.contactos.push(contactForm(contact));
    }
    if (!this.canManage()) this.form.disable();
  }

  addContact(): void {
    this.form.controls.contactos.push(contactForm());
  }

  request(): PerfilProveedorRequest {
    const v = this.form.getRawValue();
    return {
      version: this.profile()?.version ?? 0,
      moneda: v.moneda,
      ...(v.diasCredito === null ? {} : { diasCredito: v.diasCredito }),
      ...(v.plazoEntregaDias === null ? {} : { plazoEntregaDias: v.plazoEntregaDias }),
      ...(v.pedidoMinimo === null ? {} : { pedidoMinimo: v.pedidoMinimo }),
      ...(v.condicionesPago.trim() ? { condicionesPago: v.condicionesPago.trim() } : {}),
      categorias: v.categorias,
      contactos: v.contactos.map(c => ({
        nombre: c.nombre.trim(),
        ...(c.cargo.trim() ? { cargo: c.cargo.trim() } : {}),
        ...(c.correo.trim() ? { correo: c.correo.trim() } : {}),
        ...(c.telefono.trim() ? { telefono: c.telefono.trim() } : {}),
      })),
    };
  }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.notice.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    this.api.guardar(this.supplierId(), this.request()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: profile => {
        this.saving.set(false);
        this.notice.set(this.ui.SAVED);
        this.saved.emit(profile);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err)) this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
        if (err.status === 409) this.stale.emit();
      },
    });
  }
}
