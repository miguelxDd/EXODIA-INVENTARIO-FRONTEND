import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { FORM_UI, VENTAS_CORRECCION_UI } from '@core/constants';
import { PersonaAnulacion } from '@core/models';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';

export const emptyPerson = (): PersonaAnulacion => ({ nombre: '', tipoDocumento: '13', numDocumento: '' });
export const PERSON_FIELDS = ['responsable', 'solicitante']
  .flatMap(path => ['nombre', 'tipoDocumento', 'numDocumento'].map(field => `${path}.${field}`));
export const completePerson = (person: PersonaAnulacion): boolean => !!person.nombre.trim() && !!person.numDocumento.trim();

@Component({
  selector: 'app-persona-anulacion-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, InputTextModule, SelectModule, FormFieldComponent],
  template: `
    <fieldset>
      <legend>{{ heading() }}</legend>
      <app-form-field [label]="ui.NAME" [for]="prefix() + '-nombre'" [required]="true" [error]="problem('nombre')">
        <input pInputText [id]="prefix() + '-nombre'" maxlength="200" [ngModel]="person().nombre" (ngModelChange)="set('nombre', $event)" />
      </app-form-field>
      <app-form-field [label]="ui.ID_TYPE" [for]="prefix() + '-tipo'" [required]="true" [error]="problem('tipoDocumento')">
        <p-select [inputId]="prefix() + '-tipo'" [options]="types" optionLabel="label" optionValue="value" appendTo="body"
          [ngModel]="person().tipoDocumento" (ngModelChange)="set('tipoDocumento', $event)" />
      </app-form-field>
      <app-form-field [label]="ui.ID_NUMBER" [for]="prefix() + '-numero'" [required]="true" [error]="problem('numDocumento')">
        <input pInputText [id]="prefix() + '-numero'" maxlength="25" [ngModel]="person().numDocumento"
          (ngModelChange)="set('numDocumento', $event)" />
      </app-form-field>
    </fieldset>
  `,
  styles: `
    fieldset { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.75rem; margin: 0; padding: 0.75rem;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); min-width: 0; }
  `,
})
export class PersonaAnulacionFieldsComponent {
  readonly ui = VENTAS_CORRECCION_UI;
  readonly types = [...VENTAS_CORRECCION_UI.ID_TYPES];
  readonly prefix = input.required<string>();
  readonly heading = input.required<string>();
  readonly person = model.required<PersonaAnulacion>();

  /** Marks the empty required fields once the person tried to send. */
  readonly tried = input(false);
  /** Request path of this person, to find its server errors. */
  readonly path = input('');
  readonly serverError = input<(path: string) => string | null>(() => null);

  problem(field: keyof PersonaAnulacion): string | null {
    return this.serverError()(`${this.path()}.${field}`)
      ?? (this.tried() && !this.person()[field].trim() ? FORM_UI.ERRORS.REQUIRED : null);
  }

  set(field: keyof PersonaAnulacion, value: string): void {
    this.person.update(current => ({ ...current, [field]: value }));
  }
}
