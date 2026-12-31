import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { VENTAS_CORRECCION_UI } from '@core/constants';
import { PersonaAnulacion } from '@core/models';

export const emptyPerson = (): PersonaAnulacion => ({ nombre: '', tipoDocumento: '13', numDocumento: '' });
export const completePerson = (person: PersonaAnulacion): boolean => !!person.nombre.trim() && !!person.numDocumento.trim();

@Component({
  selector: 'app-persona-anulacion-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, InputTextModule, SelectModule],
  template: `
    <fieldset>
      <legend>{{ heading() }}</legend>
      <div class="form-field">
        <label [for]="prefix() + '-nombre'">{{ ui.NAME }}</label>
        <input pInputText [id]="prefix() + '-nombre'" maxlength="200" [ngModel]="person().nombre" (ngModelChange)="set('nombre', $event)" />
      </div>
      <div class="form-field">
        <label [for]="prefix() + '-tipo'">{{ ui.ID_TYPE }}</label>
        <p-select [inputId]="prefix() + '-tipo'" [options]="types" optionLabel="label" optionValue="value" appendTo="body"
          [ngModel]="person().tipoDocumento" (ngModelChange)="set('tipoDocumento', $event)" />
      </div>
      <div class="form-field">
        <label [for]="prefix() + '-numero'">{{ ui.ID_NUMBER }}</label>
        <input pInputText [id]="prefix() + '-numero'" maxlength="25" [ngModel]="person().numDocumento"
          (ngModelChange)="set('numDocumento', $event)" />
      </div>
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

  set(field: keyof PersonaAnulacion, value: string): void {
    this.person.update(current => ({ ...current, [field]: value }));
  }
}
