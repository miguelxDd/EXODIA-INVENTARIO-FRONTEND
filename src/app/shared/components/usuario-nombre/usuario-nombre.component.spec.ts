import { TestBed } from '@angular/core/testing';
import { UsuarioNombreService } from '@core/services/usuario-nombre.service';
import { UsuarioNombreComponent } from './usuario-nombre.component';

describe('UsuarioNombreComponent', () => {
  const names = new Map<number, string | null>([[1, 'admin'], [2, null]]);
  const users = { nameOf: (id: number) => names.get(id), ensure: jasmine.createSpy('ensure') };

  const render = (id: number | null, detail = false) => {
    const fixture = TestBed.createComponent(UsuarioNombreComponent);
    fixture.componentRef.setInput('id', id);
    fixture.componentRef.setInput('detail', detail);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent!.trim();
  };

  beforeEach(() => {
    users.ensure.calls.reset();
    TestBed.configureTestingModule({ providers: [{ provide: UsuarioNombreService, useValue: users }] });
  });

  it('shows the name and never the id', () => {
    expect(render(1)).toBe('admin');
    expect(render(2)).toBe('Usuario no disponible');
    expect(render(3)).toBe('Cargando el nombre del usuario');
    expect(users.ensure.calls.allArgs()).toEqual([[[1]], [[2]], [[3]]]);
  });

  it('says there is no author without asking', () => {
    expect(render(null)).toBe('—');
    expect(render(null, true)).toBe('Sin registro de autor');
    expect(users.ensure).not.toHaveBeenCalled();
  });
});
