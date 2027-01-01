import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FIRST_STEPS_UI } from '@core/constants/tenant.constants';
import type { PuestaEnMarcha } from '@core/models/tenant.model';
import { EmpresaService } from '@core/services/empresa.service';
import { FirstStepsComponent } from './first-steps.component';

describe('FirstStepsComponent', () => {
  const create = (data: PuestaEnMarcha) => {
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: EmpresaService, useValue: { setupChecklist: () => of(data) } },
    ] });
    const fixture = TestBed.createComponent(FirstStepsComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('should list what is missing with a link to its screen', () => {
    const root = create({ completos: 1, total: 2, comprobaciones: [
      { codigo: 'LOGO', titulo: 'Logo de la empresa', estado: 'PENDIENTE', detalle: 'Súbelo', ruta: '/administracion/marca' },
      { codigo: 'BODEGAS', titulo: 'Bodegas', estado: 'COMPLETO', ruta: '/catalogos/bodegas' },
    ] });

    expect(root.textContent).toContain(FIRST_STEPS_UI.PROGRESS(1, 2));
    expect(root.querySelector('a')!.getAttribute('href')).toBe('/administracion/marca');
    expect(root.querySelectorAll('a').length).toBe(1);
    expect(root.querySelector('ul')!.hidden).toBeFalse();
  });

  it('should fold itself once everything is done', () => {
    const root = create({ completos: 1, total: 1, comprobaciones: [
      { codigo: 'BODEGAS', titulo: 'Bodegas', estado: 'COMPLETO', ruta: '/catalogos/bodegas' },
    ] });

    expect(root.querySelector('ul')!.hidden).toBeTrue();
    expect(root.textContent).toContain(FIRST_STEPS_UI.DONE);
  });
});
