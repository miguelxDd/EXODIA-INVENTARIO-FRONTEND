import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ToastModule } from 'primeng/toast';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { COMPRAS_UI, SEGREGACION_UI } from '@core/constants';
import { SegregacionCompras } from '@core/models';
import { OrdenCompraService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { UiError, serverDetail } from '../ordenes/orden-utils';

const RULES = ['solicitanteNoAdjudica', 'cotizadorNoAdjudica', 'cotizadorNoAprueba', 'aprobadorSolicitudNoAprueba'] as const;

const toggle = () => new FormControl(false, { nonNullable: true });

@Component({
  selector: 'app-segregacion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ReactiveFormsModule, ButtonModule, MessageModule, ProgressSpinnerModule, ToastModule, ToggleSwitchModule],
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
        <form class="form stack" [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" role="alert" /> }
          @for (rule of rules; track rule) {
            <div class="form-check">
              <p-toggleswitch [inputId]="'seg-' + rule" [formControlName]="rule" />
              <div>
                <label [for]="'seg-' + rule">{{ ui.RULES[rule].LABEL }}</label>
                <small class="field-hint">{{ ui.RULES[rule].HELP }}</small>
                @if (fieldErrors.of(rule); as message) { <small class="field-error" role="alert">{{ message }}</small> }
              </div>
            </div>
          }
          <p class="muted">{{ ui.FIXED_RULE }}</p>
          <div><p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" /></div>
        </form>
      }
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; max-width: 40rem; }
    .form-check small { display: block; }
    .form-check p-toggleswitch { flex-shrink: 0; }
    .muted { margin: 0; color: var(--p-text-muted-color); }
  `,
})
export class SegregacionPageComponent {
  private readonly api = inject(OrdenCompraService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private version = 0;

  readonly ui = SEGREGACION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly rules = RULES;
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly form = new FormGroup({
    solicitanteNoAdjudica: toggle(),
    cotizadorNoAdjudica: toggle(),
    cotizadorNoAprueba: toggle(),
    aprobadorSolicitudNoAprueba: toggle(),
  });
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.segregacion().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
    this.saving.set(true);
    this.saveError.set(null);
    this.api.guardarSegregacion({ ...this.form.getRawValue(), version: this.version })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
          } else if (!this.fieldErrors.show(err)) {
            this.saveError.set(err.status === 403
              ? forbiddenText(err, this.common.FORBIDDEN_HINT) : serverDetail(err) || this.ui.SAVE_ERROR);
          }
        },
      });
  }

  private fill(saved: SegregacionCompras): void {
    this.version = saved.version;
    this.form.reset(saved);
  }
}
