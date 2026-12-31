import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DataDialogComponent, DataField } from './data-dialog.component';

const FIELDS: DataField[] = [
  { key: 'codigo', label: 'Código', type: 'text', required: true },
  { key: 'nombre', label: 'Nombre', type: 'text' },
];

const REJECTED = {
  status: 400,
  error: { mensaje: 'Datos inválidos.', errores: [{ campo: 'codigo', mensaje: 'Ya existe.' }, { campo: 'version', mensaje: 'Vieja.' }] },
};

describe('DataDialogComponent', () => {
  let fixture: ComponentFixture<DataDialogComponent>;
  let dialog: DataDialogComponent;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideNoopAnimations()] });
    fixture = TestBed.createComponent(DataDialogComponent);
    dialog = fixture.componentInstance;
    fixture.componentRef.setInput('heading', 'Alta');
    fixture.componentRef.setInput('confirmLabel', 'Guardar');
    fixture.componentRef.setInput('fields', FIELDS);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  it('shows a rejected field under its control and the rest at the top', async () => {
    fixture.componentRef.setInput('failure', REJECTED);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(dialog.serverErrors.of('codigo')).toBe('Ya existe.');
    expect(document.querySelector('.form-field--invalid .field-error')?.textContent).toContain('Ya existe.');
    expect(dialog.banner()).toBe('Revisa los campos marcados. Vieja.');
  });

  it('clears the field error when the person edits', () => {
    fixture.componentRef.setInput('failure', REJECTED);
    fixture.detectChanges();
    dialog.form.controls['codigo'].setValue('B');
    expect(dialog.serverErrors.of('codigo')).toBeNull();
  });
});
