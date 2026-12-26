import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FORM_UI } from '@core/constants/form.constants';
import { FormFieldComponent } from './form-field.component';

@Component({
  imports: [FormFieldComponent, ReactiveFormsModule],
  template: `
    <form [formGroup]="form">
      <app-form-field label="Nombre" for="nombre" hint="Ayuda" [control]="form.controls.nombre">
        <input id="nombre" formControlName="nombre" />
      </app-form-field>
    </form>
  `,
})
class HostComponent {
  readonly form = new FormGroup({ nombre: new FormControl('', { nonNullable: true, validators: [Validators.required] }) });
}

describe('FormFieldComponent', () => {
  it('marca obligatorio, muestra el error tras tocar y enlaza aria', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector('input')!;

    expect(root.querySelector('.required')).not.toBeNull();
    expect(input.getAttribute('aria-required')).toBe('true');
    expect(root.querySelector('.field-error')).toBeNull();

    fixture.componentInstance.form.markAllAsTouched();
    await fixture.whenStable();

    expect(root.querySelector('.field-error')?.textContent).toContain(FORM_UI.ERRORS.REQUIRED);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('nombre-hint nombre-error');

    fixture.componentInstance.form.controls.nombre.setValue('Bodega');
    await fixture.whenStable();

    expect(root.querySelector('.field-error')).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });
});
