import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { ServerFieldErrors, serverFieldErrors } from './server-field-errors';

describe('ServerFieldErrors', () => {
  const failure = (errores: unknown[]) => ({ status: 400, error: { codigoError: 'INV-009', errores } });

  it('should key each error by its field, lines included', () => {
    const errors = new ServerFieldErrors();

    const named = errors.show(failure([
      { campo: 'bodegaId', mensaje: 'requerida' },
      { campo: 'lineas[1].cantidad', mensaje: 'debe ser mayor que 0' },
      { campo: 'documento.numero', mensaje: 'requerido' },
    ]));

    expect(named).toBeTrue();
    expect(errors.of('bodegaId')).toBe('requerida');
    expect(errors.of('lineas.1.cantidad')).toBe('debe ser mayor que 0');
    expect(errors.of('documento.numero')).toBe('requerido');
    expect(errors.of('lineas.0.cantidad')).toBeNull();
  });

  it('should rename request fields and join two messages of the same one', () => {
    const errors = new ServerFieldErrors({ cantidadSolicitada: 'cantidad' });

    errors.show(failure([
      { campo: 'lineas[0].cantidadSolicitada', mensaje: 'requerida' },
      { campo: 'lineas[0].cantidadSolicitada', mensaje: 'positiva' },
    ]));

    expect(errors.of('lineas.0.cantidad')).toBe('requerida. positiva');
  });

  it('should rename a list and point to the row that was sent', () => {
    const errors = new ServerFieldErrors({ lineas: 'lines', cantidadSolicitada: 'cantidad' });

    errors.show(
      failure([{ campo: 'lineas[1].cantidadSolicitada', mensaje: 'requerida' }]),
      { lineas: [0, 3] },
    );

    expect(errors.of('lines.3.cantidad')).toBe('requerida');
    expect(errors.of('lines.1.cantidad')).toBeNull();
  });

  it('should name nothing for a rule without fields', () => {
    expect(new ServerFieldErrors().show({ status: 409, error: { mensaje: 'Sin existencias' } })).toBeFalse();
  });

  it('should forget the errors when the person edits the form', () => {
    const control = new FormControl('');
    const errors = TestBed.runInInjectionContext(() => serverFieldErrors([control]));
    errors.show(failure([{ campo: 'nombre', mensaje: 'requerido' }]));

    control.setValue('A');

    expect(errors.of('nombre')).toBeNull();
  });
});
