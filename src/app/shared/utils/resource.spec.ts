import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { Subject, of, throwError } from 'rxjs';
import { command, errorText, resource } from './resource';

describe('resource', () => {
  const inject = <T>(factory: () => T) => TestBed.runInInjectionContext(factory);

  it('keeps only the latest load', () => {
    const state = inject(() => resource<string>());
    const slow = new Subject<string>();
    state.load(slow);
    state.load(of('nuevo'));
    slow.next('viejo');
    expect(state.data()).toBe('nuevo');
    expect(state.loading()).toBeFalse();
  });

  it('explains a failure with its code', () => {
    const state = inject(() => resource<string>());
    state.load(throwError(() => ({ status: 409, error: { codigoError: 'CON-PAR-004', mensaje: 'Ya está revertida.' } })));
    expect(state.error()).toBe('Ya está revertida. (CON-PAR-004)');
  });

  it('lists the field errors after the message', () => {
    expect(errorText({ status: 422, error: { mensaje: 'Datos inválidos.', errores: [{ campo: 'x', mensaje: 'Falta x.' }] } }))
      .toBe('Datos inválidos. Falta x.');
  });

  it('ignores a second run while the first is pending', () => {
    const action = inject(() => command());
    const first = new Subject<number>();
    const done = jasmine.createSpy('done');
    action.run(first, done);
    action.run(of(2), done);
    expect(done).not.toHaveBeenCalled();
    first.next(1);
    expect(done).toHaveBeenCalledOnceWith(1);
  });

  it('puts each field error under its field and leaves the rest to the banner', () => {
    const form = new FormControl('');
    const action = inject(() => command(['codigo', 'lineas.*.importe'], form));
    action.run(throwError(() => ({ status: 400, error: { mensaje: 'Datos inválidos.', errores: [
      { campo: 'codigo', mensaje: 'Ya existe.' }, { campo: 'lineas[1].importe', mensaje: 'Falta.' },
      { campo: 'otro', mensaje: 'Sin campo en pantalla.' }] } })), () => undefined);
    expect(action.of('codigo')).toBe('Ya existe.');
    expect(action.of('lineas.1.importe')).toBe('Falta.');
    expect(action.error()).toBe('Revisa los campos marcados. Sin campo en pantalla.');
    form.setValue('x');
    expect(action.of('codigo')).toBeNull();
  });
});
