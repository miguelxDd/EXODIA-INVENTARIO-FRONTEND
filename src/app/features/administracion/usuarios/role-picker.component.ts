import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { ADMINISTRACION_UI } from '@core/constants';

export interface RoleOption {
  value: number;
  label: string;
}

@Component({
  selector: 'app-role-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, MessageModule, MultiSelectModule],
  template: `
    <div class="form-field">
      @if (failed()) {
        <div role="alert">
          <p-message severity="error" [text]="ui.LOAD_ERROR" />
          <p-button type="button" [label]="retryLabel" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="retry.emit()" />
        </div>
      } @else {
        <label [for]="inputId()">{{ label() }}</label>
        <p-multiselect [inputId]="inputId()" [formControl]="control()" [options]="options()" optionLabel="label" optionValue="value"
          [filter]="true" filterBy="label" display="chip" [showToggleAll]="false" [placeholder]="ui.PICK" appendTo="body" />
        @if (hint()) { <small class="field-hint">{{ hint() }}</small> }
      }
    </div>
  `,
})
export class RolePickerComponent {
  readonly inputId = input.required<string>();
  readonly control = input.required<FormControl<number[]>>();
  readonly options = input.required<RoleOption[]>();
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly failed = input(false);
  readonly retry = output<void>();

  readonly ui = ADMINISTRACION_UI.USERS.ROLE_PICKER;
  readonly retryLabel = ADMINISTRACION_UI.COMMON.RETRY;
}
