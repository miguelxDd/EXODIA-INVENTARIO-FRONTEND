import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import type { AccionEfectiva, ServicioAcciones } from '@core/models';
import { RolService, SessionService } from '@core/services';
import { UserExtrasComponent } from './user-extras.component';

const action = (codigo: string, nombre: string) =>
  ({ codigo, nombre, tipo: 'LECTURA', riesgo: 'BAJO' as const, alcance: 'NINGUNO', dependeDe: [] });
const CATALOG: ServicioAcciones[] = [{ servicio: 'ventas', nombre: 'Ventas', porAccion: true, recursos: [{
  codigo: 'venta', nombre: 'Ventas', acciones: [action('ver', 'Consultar'), action('crear', 'Crear'), action('anular', 'Anular')],
}] }];
const EXTRA: AccionEfectiva = {
  accion: 'crear', nombre: 'Crear', servicio: 'Ventas', roles: [],
  adicional: { motivo: 'Turno', venceEn: null, asignadoPor: 1, asignadoEn: '2026-12-30T10:00:00Z' },
};

describe('UserExtrasComponent', () => {
  let service: jasmine.SpyObj<RolService>;
  let lastFixture: ComponentFixture<UserExtrasComponent>;

  function create(self = false) {
    service = jasmine.createSpyObj<RolService>('RolService', ['grantExtra', 'removeExtra']);
    service.grantExtra.and.returnValue(of([EXTRA]));
    TestBed.configureTestingModule({
      providers: [
        MessageService,
        { provide: RolService, useValue: service },
        { provide: SessionService, useValue: { can: () => true, actions: () => new Set(['ver', 'crear']) } },
      ],
    });
    const fixture = TestBed.createComponent(UserExtrasComponent);
    fixture.componentRef.setInput('userId', 9);
    fixture.componentRef.setInput('self', self);
    fixture.componentRef.setInput('catalog', CATALOG);
    fixture.componentRef.setInput('actions', [{ accion: 'ver', nombre: 'Consultar', servicio: 'Ventas', roles: [2] }, EXTRA]);
    lastFixture = fixture;
    return fixture.componentInstance;
  }

  it('should offer only what the session holds and no role already gives', () => {
    const extras = create();
    expect(extras.options().flatMap(g => g.items.map(i => i.value))).toEqual(['crear']);
    expect(extras.extras().map(a => a.accion)).toEqual(['crear']);
  });

  it('should require a reason and an expiry from tomorrow on', () => {
    const extras = create();
    extras.form.setValue({ accion: 'crear', motivo: '  ', venceEn: null });
    extras.add();
    extras.form.setValue({ accion: 'crear', motivo: 'Turno', venceEn: new Date(2000, 0, 1) });
    extras.add();
    expect(extras.untilError()).toContain('a partir de mañana');
    const laterToday = new Date();
    laterToday.setHours(23, 59, 59, 999);
    extras.form.controls.venceEn.setValue(laterToday);
    extras.add();
    expect(service.grantExtra).not.toHaveBeenCalled();
    extras.form.controls.venceEn.setValue(extras.minDate);
    expect(extras.untilError()).toBeNull();

    extras.form.setValue({ accion: 'crear', motivo: ' Turno ', venceEn: null });
    extras.add();
    expect(service.grantExtra).toHaveBeenCalledOnceWith(9, { accion: 'crear', motivo: 'Turno', venceEn: null });
  });

  it('should say under the field why a typed date is not accepted, without losing it', async () => {
    const extras = create();
    extras.form.patchValue({ accion: 'crear', motivo: 'Turno' });
    const fixture = lastFixture;
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const input = element.querySelector<HTMLInputElement>('#extra-until')!;
    const today = new Date();
    const two = (n: number) => String(n).padStart(2, '0');
    input.value = `${two(today.getDate())}/${two(today.getMonth() + 1)}/${today.getFullYear()} 23:59`;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '9' }));
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(element.querySelector('#extra-until-error')?.textContent).toContain('a partir de mañana');
    expect(extras.valid()).toBeFalse();
  });

  it('should not let people add permissions to themselves', () => {
    const extras = create(true);
    extras.form.setValue({ accion: 'crear', motivo: 'Turno', venceEn: null });
    extras.add();
    expect(extras.canManage()).toBeFalse();
    expect(service.grantExtra).not.toHaveBeenCalled();
  });
});
