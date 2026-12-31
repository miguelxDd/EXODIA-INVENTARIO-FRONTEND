// Uso: <app-documento-respaldo [form]="respaldo" idPrefix="rec" [withParty]="true" /> con `respaldo = respaldoForm()`.
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { RESPALDO_UI } from '@core/constants';
import { SessionService } from '@core/services';
import type { ServerFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '../form-field/form-field.component';
import { TerceroPickerComponent } from '../tercero-picker/tercero-picker.component';
import type { RespaldoForm } from './respaldo-form';
import { FechaInicialDirective } from '../../directives/fecha-inicial.directive';

@Component({
  selector: 'app-documento-respaldo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePickerModule, FechaInicialDirective, InputTextModule, SelectModule, FormFieldComponent, TerceroPickerComponent],
  template: `
    <p class="help">{{ ui.HINT }}</p>
    <div class="form-grid form-grid--3" [formGroup]="form()">
      <app-form-field [label]="ui.TYPE" [for]="idPrefix() + '-doc-tipo'" [error]="errorOf('tipo')">
        <p-select [inputId]="idPrefix() + '-doc-tipo'" formControlName="tipo" [options]="types" optionLabel="label" optionValue="value"
          [placeholder]="ui.TYPE_PLACEHOLDER" [showClear]="true" [filter]="true" filterBy="label" appendTo="body" />
      </app-form-field>
      <app-form-field [label]="ui.NUMBER" [for]="idPrefix() + '-doc-numero'" [hint]="ui.NUMBER_HINT" [error]="errorOf('numero')">
        <input pInputText [id]="idPrefix() + '-doc-numero'" formControlName="numero" maxlength="100" />
      </app-form-field>
      <app-form-field [label]="ui.DATE" [for]="idPrefix() + '-doc-fecha'" [error]="errorOf('fecha')">
        <p-datepicker appFechaInicial [inputId]="idPrefix() + '-doc-fecha'" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
      </app-form-field>
      @if (showParty()) {
        <app-form-field class="span-full" [label]="ui.PARTY" [for]="idPrefix() + '-doc-tercero'" [error]="server()?.of('terceroId') ?? null">
          <app-tercero-picker [inputId]="idPrefix() + '-doc-tercero'" formControlName="terceroId" />
        </app-form-field>
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 0.5rem; }
    .help { margin: 0; color: var(--p-text-muted-color); font-size: 0.875rem; }
  `,
})
export class DocumentoRespaldoComponent {
  private readonly canReadCatalog = inject(SessionService).can('catalogo.tercero.consultar');
  private readonly revision = signal(0);

  readonly form = input.required<RespaldoForm>();
  readonly idPrefix = input.required<string>();
  readonly withParty = input(false);
  readonly server = input<ServerFieldErrors | null>(null);

  readonly ui = RESPALDO_UI;
  readonly types = [...RESPALDO_UI.TYPES];
  readonly showParty = computed(() => this.withParty() && this.canReadCatalog);

  constructor() {
    effect(onCleanup => {
      const subscription = this.form().events.subscribe(() => this.revision.update(n => n + 1));
      onCleanup(() => subscription.unsubscribe());
    });
  }

  errorOf(field: string): string | null {
    const rejected = this.server()?.of(`documento.${field}`);
    if (rejected) return rejected;
    this.revision();
    const form = this.form();
    const missing: readonly string[] = form.errors?.['incompleteDocument'] ?? [];
    return form.touched && missing.includes(field) ? RESPALDO_UI.REQUIRED : null;
  }
}
