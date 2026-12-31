import { ChangeDetectionStrategy, Injector, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { CONSOLIDACION_UI } from '@core/constants/consolidacion.constants';
import { GrupoConsolidacion } from '@core/models/consolidacion.model';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { gestionError } from '@core/utils/gestion-error';
import { toPeriodo } from '@core/utils/periodo';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { ReferenciasStore } from '@shared/referencias/referencias.store';
import { command } from '@shared/utils/resource';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

@Component({
  selector: 'app-envio-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ReferenciasStore],
  imports: [ReactiveFormsModule, ButtonModule, DatePickerModule, MessageModule, ProgressSpinnerModule, SelectModule,
    LoadErrorComponent, RequiereDeshabilitarDirective, FormFieldComponent],
  template: `
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>
    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else if (!groups().length) {
      <p class="empty-msg">{{ ui.EMPTY }}</p>
    } @else {
      @if (refs.failed().length) { <app-load-error [message]="labels.LOAD_ERROR" (retry)="refs.retry()" /> }
      <form class="surface-panel form" [formGroup]="form" (ngSubmit)="send()">
        <div class="form-grid">
        <app-form-field [label]="ui.GROUP" for="send-group" [control]="form.controls.grupo">
          <p-select inputId="send-group" formControlName="grupo" [options]="groups()" optionLabel="nombre" optionValue="id" fluid />
        </app-form-field>
        <app-form-field [label]="ui.BOOK" for="send-book" [control]="form.controls.libro" [error]="sending.of('libroId')">
          <p-select inputId="send-book" [ariaLabel]="ui.BOOK" formControlName="libro" [options]="refs.libroOptions()" optionLabel="label" optionValue="value"
            [filter]="true" fluid />
        </app-form-field>
        <app-form-field [label]="labels.PERIOD" for="send-period" [control]="form.controls.periodo" [error]="sending.of('periodo')">
          <p-datepicker inputId="send-period" formControlName="periodo" view="month" dateFormat="mm/yy" appendTo="body" fluid />
        </app-form-field>
        </div>
      @if (sending.error()) { <p-message severity="error" role="alert" [text]="sending.error()!" /> }
      @if (sent()) { <p-message severity="success" role="status" [text]="sent()!" /> }
      <div class="action-buttons">
        <p-button [label]="ui.SEND" icon="pi pi-send" [loading]="sending.busy()"
          appRequiereDeshabilitar="consolidacion.balanza.enviar" (onClick)="send()" />
      </div>
      </form>
    }
  `,
})
export class EnvioPageComponent {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly refs = inject(ReferenciasStore);
  readonly labels = CONSOLIDACION_UI;
  readonly ui = CONSOLIDACION_UI.MEMBER_SEND;
  readonly groups = signal<GrupoConsolidacion[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly sent = signal<string | null>(null);
  readonly form = new FormGroup({
    grupo: new FormControl<number | null>(null, Validators.required),
    libro: new FormControl<number | null>(null, Validators.required),
    periodo: new FormControl<Date | null>(null, Validators.required),
  });
  readonly sending = command(['libroId', 'periodo'], this.form);

  constructor() {
    this.refs.load('libros');
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => { this.sent.set(null); this.sending.reset(); });
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.participaciones().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: groups => {
        this.groups.set(groups);
        if (groups.length === 1) this.form.controls.grupo.setValue(groups[0].id);
        this.loading.set(false);
      },
      error: (e: unknown) => { this.error.set(gestionError(e, this.labels.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  send(): void {
    const { grupo, libro, periodo } = this.form.getRawValue();
    if (grupo === null || libro === null || periodo === null) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.sending.run(this.api.enviar(grupo, libro, toPeriodo(periodo)),
      result => this.sent.set(this.ui.SENT(result.cuentas, result.revision)));
  }
}
