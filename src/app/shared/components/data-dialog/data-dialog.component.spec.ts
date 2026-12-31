import { TestBed } from '@angular/core/testing';
import { DataDialogComponent } from './data-dialog.component';

describe('DataDialogComponent', () => {
  async function mount() {
    const fixture = TestBed.createComponent(DataDialogComponent);
    fixture.componentRef.setInput('heading', 'Cuenta');
    fixture.componentRef.setInput('confirmLabel', 'Guardar');
    fixture.componentRef.setInput('fields', [{ key: 'codigo', label: 'Código', type: 'text', required: true }]);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  it('shows a server error under its field until it is edited', async () => {
    const fixture = await mount();
    fixture.componentRef.setInput('fieldErrors', [{ campo: 'codigo', mensaje: 'Ya existe' }]);
    fixture.detectChanges();

    expect(fixture.componentInstance.serverError('codigo')).toBe('Ya existe');
    expect(document.body.textContent).toContain('Ya existe');
    fixture.componentInstance.form.controls['codigo'].setValue('B-2');
    expect(fixture.componentInstance.serverError('codigo')).toBeNull();
    fixture.destroy();
  });

  it('does not confirm with a required field empty', async () => {
    const fixture = await mount();
    const confirmed: unknown[] = [];
    fixture.componentInstance.confirmed.subscribe(values => confirmed.push(values));

    fixture.componentInstance.submit();

    expect(confirmed).toEqual([]);
    fixture.destroy();
  });
});
