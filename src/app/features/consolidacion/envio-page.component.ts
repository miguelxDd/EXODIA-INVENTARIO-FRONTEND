import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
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

@Component({
  selector: 'app-envio-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ReferenciasStore],
  imports: [ReactiveFormsModule, ButtonModule, DatePickerModule, MessageModule, ProgressSpinnerModule, SelectModule,
    LoadErrorComponent, RequiereDeshabilitarDirective],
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
      <form class="form-grid" [formGroup]="form" (ngSubmit)="send()">
        <label class="form-field">{{ ui.GROUP }}
          <p-select formControlName="grupo" [options]="groups()" optionLabel="nombre" optionValue="id" [ariaLabel]="ui.GROUP" />
        </label>
        <label class="form-field">{{ ui.BOOK }}
          <p-select formControlName="libro" [options]="refs.libroOptions()" optionLabel="label" optionValue="value" [filter]="true"
            [ariaLabel]="ui.BOOK" />
        </label>
        <label class="form-field">{{ labels.PERIOD }}
          <p-datepicker formControlName="periodo" view="month" dateFormat="mm/yy" appendTo="body" [ariaLabel]="labels.PERIOD" />
        </label>
      </form>
      @if (sendError()) { <p-message severity="error" role="alert" [text]="sendError()!" /> }
      @if (sent()) { <p-message severity="success" role="status" [text]="sent()!" /> }
      <div class="action-buttons">
        <p-button [label]="ui.SEND" icon="pi pi-send" [loading]="sending()" [disabled]="form.invalid"
          appRequiereDeshabilitar="consolidacion.balanza.enviar" (onClick)="send()" />
      </div>
    }
  `,
})
export class EnvioPageComponent {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly refs = inject(ReferenciasStore);
  readonly labels = CONSOLIDACION_UI;
  readonly ui = CONSOLIDACION_UI.MEMBER_SEND;
  readonly groups = signal<GrupoConsolidacion[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly sending = signal(false);
  readonly sendError = signal<string | null>(null);
  readonly sent = signal<string | null>(null);
  readonly form = new FormGroup({
    grupo: new FormControl<number | null>(null, Validators.required),
    libro: new FormControl<number | null>(null, Validators.required),
    periodo: new FormControl<Date | null>(null, Validators.required),
  });

  constructor() {
    this.refs.load('libros');
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => { this.sent.set(null); this.sendError.set(null); });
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
    if (grupo === null || libro === null || periodo === null || this.sending()) return;
    this.sending.set(true);
    this.sendError.set(null);
    this.api.enviar(grupo, libro, toPeriodo(periodo)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.sending.set(false); this.sent.set(this.ui.SENT(result.cuentas, result.revision)); },
      error: (e: unknown) => { this.sending.set(false); this.sendError.set(gestionError(e, this.labels.ACTION_ERROR)); },
    });
  }
}
