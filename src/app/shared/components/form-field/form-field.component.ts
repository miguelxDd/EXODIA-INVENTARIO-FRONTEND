import { ChangeDetectionStrategy, Component, ElementRef, afterEveryRender, computed, effect, inject, input, signal } from '@angular/core';
import { AbstractControl, Validators } from '@angular/forms';
import { ErrorMessages, errorMessage } from '../../forms/form-errors';

/**
 * Label, control, help and error of one field. The projected control must use `for` as its id (or inputId);
 * the component wires the aria attributes to it. The error shows once the control is touched.
 */
@Component({
  selector: 'app-form-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'form-field', '[class.form-field--invalid]': '!!message()' },
  template: `
    <label [attr.for]="controlId()">{{ label() }}@if (isRequired()) {<span class="required" aria-hidden="true"> *</span>}</label>
    <ng-content />
    @if (hint()) { <small class="field-hint" [id]="controlId() + '-hint'">{{ hint() }}</small> }
    @if (message()) { <small class="field-error" role="alert" [id]="controlId() + '-error'">{{ message() }}</small> }
  `,
})
export class FormFieldComponent {
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly revision = signal(0);

  readonly label = input.required<string>();
  readonly controlId = input.required<string>({ alias: 'for' });
  readonly control = input<AbstractControl | null>(null);
  readonly hint = input<string | null>(null);
  readonly messages = input<ErrorMessages | undefined>(undefined);
  /** Error that does not come from the control itself (cross-field or server rules). */
  readonly error = input<string | null>(null);
  readonly required = input<boolean | null>(null);

  readonly isRequired = computed(() => {
    this.revision();
    return this.required() ?? this.control()?.hasValidator(Validators.required) ?? false;
  });

  readonly message = computed(() => {
    this.revision();
    const external = this.error();
    if (external) return external;
    const control = this.control();
    return control?.invalid && control.touched ? errorMessage(control.errors, this.messages()) : null;
  });

  constructor() {
    effect(onCleanup => {
      const subscription = this.control()?.events.subscribe(() => this.revision.update(n => n + 1));
      onCleanup(() => subscription?.unsubscribe());
    });
    afterEveryRender({ write: () => this.describeControl() });
  }

  private describeControl(): void {
    const id = this.controlId();
    const target = this.host.nativeElement.querySelector(`[id="${id}"]`);
    if (!target) return;
    const described = [this.hint() && `${id}-hint`, this.message() && `${id}-error`].filter(Boolean).join(' ');
    this.setAttribute(target, 'aria-describedby', described || null);
    this.setAttribute(target, 'aria-required', this.isRequired() ? 'true' : null);
    this.setAttribute(target, 'aria-invalid', this.message() ? 'true' : null);
  }

  private setAttribute(target: Element, name: string, value: string | null): void {
    if (target.getAttribute(name) === value) return;
    if (value === null) target.removeAttribute(name);
    else target.setAttribute(name, value);
  }
}
