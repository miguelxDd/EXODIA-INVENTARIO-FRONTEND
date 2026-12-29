import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, output, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { Observable, Subscription, timer } from 'rxjs';
import { ADMINISTRACION_UI } from '@core/constants';
import type { Aprovisionamiento, CodigoPaso, EnlaceActivacion, EstadoPaso, PasoAprovisionamiento } from '@core/models';
import { PlataformaService } from '@core/services';
import { readApiError } from '@core/utils/api-error';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { notBlank } from '@shared/forms/form-validators';
import { adminErrorMessage } from '../admin-errors';

const UI = ADMINISTRACION_UI.PLATFORM.PROVISIONING;
const POLL_MS = 4000;
const SEVERITY: Record<EstadoPaso, 'success' | 'info' | 'warn' | 'danger' | 'secondary'> = {
  COMPLETO: 'success', EN_CURSO: 'info', PENDIENTE: 'warn', FALLIDO: 'danger', MANUAL: 'secondary', OMITIDO: 'secondary',
};

interface Row extends PasoAprovisionamiento {
  name: string;
  stateName: string;
  severity: (typeof SEVERITY)[EstadoPaso];
  detail: string;
  retry: boolean;
  skip: boolean;
  link: boolean;
}

@Component({
  selector: 'app-company-provisioning-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, ProgressSpinnerModule,
    TagModule, RequiereDeshabilitarDirective,
  ],
  template: `
    <p-dialog [header]="title()" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" styleClass="dialog-md">
      @if (loading()) {
        <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" /></div>
      } @else if (loadError()) {
        <div role="alert">
          <p-message severity="error" [text]="loadError()" />
          <p-button class="retry" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
        </div>
      } @else if (state(); as plan) {
        @if (plan.administrador) { <p class="muted">{{ ui.ADMIN(plan.administrador) }}</p> }
        @if (actionError()) { <p-message class="form-alert" severity="error" role="alert" [text]="actionError()" /> }
        <ol class="steps" aria-live="polite">
          @for (row of rows(); track row.paso) {
            <li class="step">
              <div class="step-head">
                <strong>{{ row.name }}</strong>
                <p-tag [value]="row.stateName" [severity]="row.severity" />
              </div>
              @if (row.detail) { <p class="muted">{{ row.detail }}</p> }
              @if (row.estado === 'PENDIENTE' && row.intentos) {
                <p class="muted">{{ ui.ATTEMPTS(row.intentos) }} · {{ ui.NEXT_ATTEMPT }} {{ row.proximoIntento | date: 'shortTime' }}</p>
              }
              <div class="step-actions">
                @if (row.retry) {
                  <p-button appRequiereDeshabilitar="configuracion.plataforma.aprovisionar" [label]="ui.RETRY"
                    [ariaLabel]="ui.RETRY_NAMED(row.name)" icon="pi pi-refresh" size="small" [disabled]="busy()" (onClick)="retry(row.paso)" />
                }
                @if (row.skip) {
                  <p-button appRequiereDeshabilitar="configuracion.plataforma.aprovisionar" [label]="ui.SKIP"
                    [ariaLabel]="ui.SKIP_NAMED(row.name)" severity="secondary" [outlined]="true" size="small" [disabled]="busy()"
                    (onClick)="askSkip(row.paso)" />
                }
                @if (row.link) {
                  <p-button appRequiereDeshabilitar="accesos.plataforma.activar" [label]="ui.LINK" icon="pi pi-link"
                    severity="secondary" size="small" [disabled]="busy()" (onClick)="generateLink()" />
                }
              </div>
              @if (skipping() === row.paso) {
                <form class="skip" (submit)="$event.preventDefault(); skip()">
                  <label [for]="'skip-' + row.paso">{{ ui.SKIP_REASON }}</label>
                  <input pInputText [id]="'skip-' + row.paso" [formControl]="reason" maxlength="300" />
                  <p-button type="submit" [label]="ui.SKIP_CONFIRM" size="small" [disabled]="busy()" />
                </form>
              }
              @if (row.link && link(); as generated) {
                <div class="link">
                  <p class="muted">{{ ui.LINK_HELP }} {{ ui.LINK_EXPIRES }} {{ generated.venceEn | date: 'short' }}.</p>
                  <label class="sr-only" for="activation-link">{{ ui.LINK_LABEL }}</label>
                  <input pInputText id="activation-link" readonly [value]="generated.enlace" />
                  <p-button [label]="copied() ? ui.COPIED : ui.COPY" icon="pi pi-copy" size="small" (onClick)="copy(generated.enlace)" />
                </div>
              }
            </li>
          }
        </ol>
      }
      <ng-template #footer>
        <p-button [label]="ui.REFRESH" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load(true)" />
        <p-button [label]="ui.CLOSE" (onClick)="closed.emit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .retry { display: inline-block; margin-top: 0.75rem; }
    .muted { margin: 0.25rem 0 0; font-size: 0.8125rem; color: var(--p-text-muted-color); overflow-wrap: anywhere; }
    .steps { margin: 0.75rem 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 0.625rem; }
    .step { padding: 0.75rem; border: 1px solid var(--panel-border); border-radius: var(--radius-sm); }
    .step-head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .step-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.5rem; }
    .step-actions:empty { display: none; }
    .skip, .link { display: flex; flex-direction: column; gap: 0.5rem; align-items: flex-start; margin-top: 0.5rem; }
    .skip input, .link input { width: 100%; }
  `,
})
export class CompanyProvisioningDialogComponent implements OnInit {
  private readonly service = inject(PlataformaService);
  private readonly destroyRef = inject(DestroyRef);

  readonly companyId = input.required<number>();
  readonly companyName = input.required<string>();
  readonly closed = output<void>();
  readonly ui = UI;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly title = computed(() => UI.TITLE(this.companyName()));

  readonly state = signal<Aprovisionamiento | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly actionError = signal('');
  readonly busy = signal(false);
  readonly skipping = signal<CodigoPaso | null>(null);
  readonly link = signal<EnlaceActivacion | null>(null);
  readonly copied = signal(false);
  readonly reason = new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] });
  readonly rows = computed<Row[]>(() => (this.state()?.pasos ?? []).map(step => this.row(step)));

  private pending?: Subscription;
  private reading?: Subscription;

  ngOnInit(): void {
    this.load();
    this.destroyRef.onDestroy(() => {
      this.pending?.unsubscribe();
      this.reading?.unsubscribe();
    });
  }

  load(quiet = false): void {
    this.pending?.unsubscribe();
    this.reading?.unsubscribe();
    if (!quiet) this.loading.set(true);
    this.loadError.set('');
    this.reading = this.service.provisioning(this.companyId()).subscribe({
      next: state => this.show(state),
      error: error => {
        this.loading.set(false);
        // A failed background refresh keeps what was already on screen.
        if (quiet && this.state()) this.schedule();
        else this.loadError.set(readApiError(error).estado === 404 ? UI.NONE : adminErrorMessage(error, UI.LOAD_ERROR));
      },
    });
  }

  retry(paso: CodigoPaso): void {
    this.act(this.service.retryStep(this.companyId(), paso));
  }

  askSkip(paso: CodigoPaso): void {
    this.reason.reset();
    this.skipping.set(this.skipping() === paso ? null : paso);
  }

  skip(): void {
    const paso = this.skipping();
    if (!paso || this.reason.invalid) {
      this.reason.markAsTouched();
      return;
    }
    this.act(this.service.skipStep(this.companyId(), paso, this.reason.value.trim()));
  }

  generateLink(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.copied.set(false);
    this.service.activationLink(this.companyId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: link => {
        this.busy.set(false);
        this.link.set(link);
      },
      error: error => {
        this.busy.set(false);
        this.actionError.set(readApiError(error).codigo === 'ACC-059' ? UI.LINK_DONE : adminErrorMessage(error, UI.LINK_ERROR));
      },
    });
  }

  copy(value: string): void {
    void navigator.clipboard?.writeText(value).then(() => this.copied.set(true));
  }

  private act(action: Observable<Aprovisionamiento>): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.pending?.unsubscribe();
    this.reading?.unsubscribe();
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: state => {
        this.busy.set(false);
        this.skipping.set(null);
        this.show(state);
      },
      error: error => {
        this.busy.set(false);
        if (readApiError(error).codigo === 'CFG-051') {
          this.actionError.set(UI.CHANGED);
          this.load(true);
        } else {
          this.actionError.set(adminErrorMessage(error, UI.ACTION_ERROR));
          this.schedule();
        }
      },
    });
  }

  private show(state: Aprovisionamiento): void {
    this.state.set(state);
    this.loading.set(false);
    this.schedule();
  }

  private schedule(): void {
    this.pending?.unsubscribe();
    if (this.state()?.estado !== 'EN_CURSO') return;
    this.pending = timer(POLL_MS).subscribe(() => this.load(true));
  }

  private row(step: PasoAprovisionamiento): Row {
    const remote = step.paso === 'BODEGA' || (step.paso === 'ADMINISTRADOR' && !!this.state()?.administrador);
    const result = step.resultado ? (UI.RESULTS as Record<string, string>)[step.resultado] : undefined;
    const manual = step.estado === 'MANUAL' ? (UI.MANUAL_HELP as Record<string, string>)[step.paso] : undefined;
    const skipped = step.estado === 'OMITIDO' && step.motivo ? UI.SKIPPED_REASON(step.motivo) : undefined;
    const failed = step.estado === 'PENDIENTE' || step.estado === 'FALLIDO' ? step.error : undefined;
    return {
      ...step,
      name: UI.PASOS[step.paso],
      stateName: UI.STATES[step.estado],
      severity: SEVERITY[step.estado],
      detail: skipped ?? failed ?? manual ?? result ?? '',
      retry: remote && ['PENDIENTE', 'FALLIDO', 'OMITIDO'].includes(step.estado),
      skip: ['PENDIENTE', 'FALLIDO', 'MANUAL'].includes(step.estado),
      link: step.resultado === 'ACTIVACION_PENDIENTE' || step.resultado === 'INVITADO',
    };
  }
}
