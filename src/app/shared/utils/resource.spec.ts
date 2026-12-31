import { TestBed } from '@angular/core/testing';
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
});
