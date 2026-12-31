import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { BASE_REPARTO, COSTOS_UI, TIPO_COSTO } from '@core/constants/costos.constants';
import { BaseReparto, ConfiguracionReparto, TipoCosto } from '@core/models/costos.model';
import { CostoService } from '@core/services/costo.service';
import { SessionService } from '@core/services/session.service';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { command, resource } from '@shared/utils/resource';

const TYPES = Object.keys(TIPO_COSTO) as TipoCosto[];

@Component({
  selector: 'app-prorrateo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, SelectModule, FormFieldComponent,
    LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ text.TITLE }}</h1><p>{{ text.SUBTITLE }}</p></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/costos/destino" />
    </div>
    @if (settings.error()) {
      <app-load-error [message]="settings.error()!" (retry)="load()" />
    } @else {
      <form class="surface-panel form" [formGroup]="form" (ngSubmit)="save()" novalidate [attr.aria-busy]="settings.loading()">
        @if (!canConfigure) { <p-message severity="info" [text]="text.READ_ONLY" /> }
        @if (saved()) { <div role="status"><p-message severity="success" [text]="text.SAVED" /></div> }
        <div class="form-grid">
          <app-form-field class="span-full" [label]="text.GENERAL" for="proration-base" [hint]="text.GENERAL_HINT"
            [control]="form.controls.base" [error]="saving.of('base')">
            <p-select inputId="proration-base" formControlName="base" [options]="bases()" optionLabel="label" optionValue="value"
              appendTo="body" fluid />
          </app-form-field>
        </div>
        <fieldset class="form-fieldset" formGroupName="porTipo">
          <legend>{{ text.BY_TYPE }}</legend>
          <div class="form-grid">
            @for (type of types; track type) {
              <app-form-field [label]="labels[type]" [for]="'proration-' + type" [error]="saving.of('porTipo.' + type)">
                <p-select [inputId]="'proration-' + type" [formControlName]="type" [options]="bases()" optionLabel="label"
                  optionValue="value" [showClear]="true" [placeholder]="text.USE_GENERAL" appendTo="body" fluid />
              </app-form-field>
            }
          </div>
        </fieldset>
        @if (saving.error()) { <div role="alert"><p-message severity="error" [text]="saving.error()!" /></div> }
        <div class="form-actions">
          <p-button *appRequiere="'costos.destino.configurar'" type="submit" [label]="text.SAVE" icon="pi pi-check"
            [loading]="saving.busy()" [disabled]="!settings.data()" />
        </div>
      </form>
    }
  `,
})
export class ProrrateoPageComponent {
  private readonly api = inject(CostoService);

  readonly ui = COSTOS_UI;
  readonly text = COSTOS_UI.PRORATION;
  readonly types = TYPES;
  readonly labels = TIPO_COSTO;
  readonly canConfigure = inject(SessionService).can('costos.destino.configurar');
  readonly bases = signal<{ value: BaseReparto; label: string }[]>([]);
  readonly saved = signal(false);
  readonly form = new FormGroup({
    base: new FormControl<BaseReparto>('VALOR', { nonNullable: true }),
    porTipo: new FormGroup(Object.fromEntries(TYPES.map(type => [type, new FormControl<BaseReparto | null>(null)])) as
      Record<TipoCosto, FormControl<BaseReparto | null>>),
  });
  readonly settings = resource<ConfiguracionReparto>();
  readonly saving = command(['base', ...TYPES.map(type => `porTipo.${type}`)], this.form);

  constructor() {
    this.form.disable({ emitEvent: false });
    this.load();
  }

  load(): void {
    this.settings.load(this.api.configuracionReparto(), value => this.fill(value));
  }

  save(): void {
    if (!this.canConfigure || !this.settings.data()) return;
    this.saved.set(false);
    const { base, porTipo } = this.form.getRawValue();
    const own = Object.fromEntries(Object.entries(porTipo).filter(([, value]) => value !== null));
    this.saving.run(this.api.configurarReparto({ base, porTipo: own }), value => {
      this.settings.data.set(value);
      this.fill(value);
      this.saved.set(true);
    });
  }

  private fill(value: ConfiguracionReparto): void {
    this.bases.set(value.basesDisponibles.map(base => ({ value: base, label: BASE_REPARTO[base] })));
    this.form.reset({ base: value.base, porTipo: value.porTipo });
    if (this.canConfigure) this.form.enable({ emitEvent: false });
  }
}
