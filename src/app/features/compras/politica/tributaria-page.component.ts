import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ToastModule } from 'primeng/toast';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { COMPRAS_UI, TRIBUTARIA_UI } from '@core/constants';
import { PoliticaTributaria } from '@core/models';
import { PoliticaTributariaService, SessionService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-tributaria-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    ReactiveFormsModule, ButtonModule, InputNumberModule, MessageModule, ProgressSpinnerModule, ToastModule, ToggleSwitchModule,
    FormFieldComponent, TerceroLabelComponent, TerceroPickerComponent,
  ],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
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
        <form class="stack" [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (saveError()) { <p-message severity="error" [text]="saveError()!" role="alert" /> }
          @if (!canEdit) { <p-message severity="info" [text]="ui.READ_ONLY" /> }
          <div class="form-check">
            <p-toggleswitch inputId="tr-agente" formControlName="agenteRetencion" />
            <div><label for="tr-agente">{{ ui.AGENT }}</label><small class="field-hint">{{ ui.AGENT_HELP }}</small></div>
          </div>
          <div class="form-grid form-grid--2">
            <app-form-field [label]="ui.RATE" for="tr-tasa" [control]="form.controls.tasa" [error]="errors.of('tasaRetencionIva')">
              <p-inputNumber inputId="tr-tasa" formControlName="tasa" [min]="0.01" [max]="13" [maxFractionDigits]="2" suffix=" %" />
            </app-form-field>
            <app-form-field [label]="ui.MINIMUM" for="tr-base" [control]="form.controls.baseMinimaRetencion"
              [error]="errors.of('baseMinimaRetencion')">
              <p-inputNumber inputId="tr-base" formControlName="baseMinimaRetencion" mode="currency" currency="USD" locale="en-US" [min]="0" />
            </app-form-field>
          </div>
          <div class="form-check">
            <p-toggleswitch inputId="tr-excluido" formControlName="emiteSujetoExcluido" />
            <div><label for="tr-excluido">{{ ui.EXCLUDED }}</label><small class="field-hint">{{ ui.EXCLUDED_HELP }}</small></div>
          </div>

          <section aria-labelledby="tr-exentos">
            <h2 id="tr-exentos">{{ ui.EXEMPT }}</h2>
            @if (errors.of('proveedoresNoRetenibles'); as message) { <small class="field-error" role="alert">{{ message }}</small> }
            <ul>
              @for (id of exempt(); track id) {
                <li>
                  <app-tercero-label [id]="id" />
                  @if (canEdit) {
                    <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                      [ariaLabel]="ui.REMOVE" (onClick)="remove(id)" />
                  }
                </li>
              } @empty {
                <li class="muted">{{ ui.NONE }}</li>
              }
            </ul>
            @if (canEdit) {
              <app-form-field [label]="ui.ADD" for="tr-proveedor" [hint]="ui.ADD_HINT">
                <app-tercero-picker inputId="tr-proveedor" partyRole="PROVEEDOR" [formControl]="picked" />
              </app-form-field>
            }
          </section>

          @if (canEdit) { <div><p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" /></div> }
        </form>
      }
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; max-width: 44rem; }
    .form-check small { display: block; }
    .form-check p-toggleswitch { flex-shrink: 0; }
    h2 { margin: 0 0 0.5rem; font-size: 1.1rem; }
    ul { list-style: none; margin: 0 0 0.75rem; padding: 0; }
    li { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class TributariaPageComponent {
  private readonly api = inject(PoliticaTributariaService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = TRIBUTARIA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly canEdit = inject(SessionService).can('compras.tributaria.configurar');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly exempt = signal<number[]>([]);
  private version: number | null = null;

  readonly form = new FormGroup({
    agenteRetencion: new FormControl(false, { nonNullable: true }),
    // Shown as a percentage; the server keeps the fraction.
    tasa: new FormControl<number | null>(1, [Validators.required, Validators.min(0.01), Validators.max(13)]),
    baseMinimaRetencion: new FormControl<number | null>(100, [Validators.required, Validators.min(0)]),
    emiteSujetoExcluido: new FormControl(false, { nonNullable: true }),
  });
  readonly picked = new FormControl<number | null>(null);
  readonly errors = serverFieldErrors([this.form, this.picked]);

  constructor() {
    this.picked.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => {
      if (id === null) return;
      this.exempt.update(list => list.includes(id) ? list : [...list, id]);
      this.picked.reset();
    });
    this.load();
  }

  remove(id: number): void {
    this.exempt.update(list => list.filter(other => other !== id));
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.obtener().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.fill(saved);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(err.status === 403
          ? forbiddenText(err, this.common.FORBIDDEN_HINT) : serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  save(): void {
    if (this.saving()) return;
    this.saveError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.api.guardar({
      agenteRetencion: v.agenteRetencion,
      tasaRetencionIva: Math.round(v.tasa! * 100) / 10000,
      baseMinimaRetencion: v.baseMinimaRetencion!,
      emiteSujetoExcluido: v.emiteSujetoExcluido,
      proveedoresNoRetenibles: this.exempt(),
      version: this.version,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.fill(saved);
        this.saving.set(false);
        this.toast.add({ severity: 'success', summary: this.ui.SAVED });
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (err.status === 409) {
          this.saveError.set(this.ui.CONFLICT);
          this.load();
        } else if (!this.errors.show(err)) {
          this.saveError.set(err.status === 403
            ? forbiddenText(err, this.common.FORBIDDEN_HINT) : serverDetail(err) || this.ui.SAVE_ERROR);
        }
      },
    });
  }

  private fill(saved: PoliticaTributaria): void {
    this.version = saved.version;
    this.exempt.set(saved.proveedoresNoRetenibles);
    this.form.reset({
      agenteRetencion: saved.agenteRetencion,
      tasa: Math.round(saved.tasaRetencionIva * 10000) / 100,
      baseMinimaRetencion: saved.baseMinimaRetencion,
      emiteSujetoExcluido: saved.emiteSujetoExcluido,
    });
    if (!this.canEdit) this.form.disable({ emitEvent: false });
  }
}
