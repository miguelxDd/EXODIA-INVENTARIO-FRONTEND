import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { ADMINISTRACION_UI } from '@core/constants';
import type { PoliticaAprobaciones } from '@core/models';
import { AprobacionesService, SessionService } from '@core/services';
import { readApiError } from '@core/utils/api-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { adminErrorMessage } from '../admin-errors';

const UI = ADMINISTRACION_UI.APPROVALS;
const FIELD = 'adminSistemaExentoSegundaFirma';

@Component({
  selector: 'app-aprobaciones-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [ReactiveFormsModule, ButtonModule, ConfirmDialogModule, MessageModule, ProgressSpinnerModule, ToggleSwitchModule,
    FormFieldComponent, FormSectionComponent, RequiereDeshabilitarDirective],
  template: `
    <p-confirmDialog />
    @if (loading()) {
      <div class="loading-center" role="status" aria-live="polite"><p-progressSpinner strokeWidth="3" /></div>
    } @else if (loadError()) {
      <p-message severity="error" [text]="loadError()" />
      <p-button class="retry" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
    } @else {
      <form class="form form-page" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (saveError()) {
          <p-message class="form-alert" severity="error" role="alert" [text]="saveError()" />
          <p-button class="retry" type="button" [label]="ui.RELOAD" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
        }
        @if (!editable()) { <p-message severity="info" [text]="ui.READ_ONLY" /> }
        <app-form-section [panel]="true" [level]="2" [heading]="ui.HEADING" [description]="ui.INTRO">
          <app-form-field [label]="ui.EXEMPT" for="apr-exento" [control]="form.controls.exento" [hint]="ui.HELP" [error]="fieldError()">
            <p-toggleswitch inputId="apr-exento" formControlName="exento" />
          </app-form-field>
        </app-form-section>
        <div class="form-actions form-actions--sticky">
          <p-button type="button" [label]="common.DISCARD" severity="secondary" [outlined]="true"
            [disabled]="form.pristine || saving()" (onClick)="reset()" />
          <p-button type="submit" appRequiereDeshabilitar="configuracion.aprobaciones.editar" [label]="common.SAVE" icon="pi pi-check"
            [loading]="saving()" [disabled]="editable() && form.pristine" />
        </div>
      </form>
    }
  `,
  styles: `
    .retry { display: inline-block; margin-top: 0.75rem; }
  `,
})
export class AprobacionesTabComponent implements OnInit {
  private readonly service = inject(AprobacionesService);
  private readonly session = inject(SessionService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = UI;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly editable = computed(() => this.session.can('configuracion.aprobaciones.editar'));
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly fieldError = signal<string | null>(null);
  private readonly current = signal<PoliticaAprobaciones | null>(null);

  readonly form = new FormGroup({ exento: new FormControl(false, { nonNullable: true }) });

  constructor() {
    effect(() => {
      const editable = this.editable();
      untracked(() => (editable ? this.form.enable() : this.form.disable()));
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.fieldError.set(null));
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.saveError.set('');
    this.service.current().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: policy => {
        this.apply(policy);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(adminErrorMessage(error, UI.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  reset(): void {
    const policy = this.current();
    if (policy) this.apply(policy);
    this.saveError.set('');
  }

  save(): void {
    if (!this.current() || !this.editable() || this.saving() || this.form.pristine) return;
    this.confirmation.confirm({
      header: UI.CONFIRM_TITLE,
      message: this.form.getRawValue().exento ? UI.CONFIRM_ENABLE : UI.CONFIRM_DISABLE,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.common.SAVE,
      rejectLabel: this.common.CANCEL,
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.send(),
    });
  }

  private send(): void {
    const policy = this.current()!;
    this.saving.set(true);
    this.saveError.set('');
    this.fieldError.set(null);
    this.service.update({ adminSistemaExentoSegundaFirma: this.form.getRawValue().exento, version: policy.version })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: saved => {
          this.apply(saved);
          this.saving.set(false);
          this.messages.add({ severity: 'success', summary: UI.SAVE_SUCCESS, life: 4000 });
          // The own session may have gained or lost the exemption.
          void this.session.refresh();
        },
        error: error => {
          const field = readApiError(error).errores.find(item => item.campo === FIELD);
          if (field) this.fieldError.set(field.mensaje);
          else this.saveError.set(adminErrorMessage(error, UI.SAVE_ERROR, UI.CONFLICT));
          this.saving.set(false);
        },
      });
  }

  private apply(policy: PoliticaAprobaciones): void {
    this.current.set(policy);
    this.form.reset({ exento: policy.adminSistemaExentoSegundaFirma });
    this.fieldError.set(null);
    if (!this.editable()) this.form.disable();
  }
}
