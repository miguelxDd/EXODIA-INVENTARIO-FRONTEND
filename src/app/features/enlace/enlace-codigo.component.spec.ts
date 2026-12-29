import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ScanOutcome } from '@core/models';
import { ScanResolutionService } from '@core/services/scan-resolution.service';
import { SessionService } from '@core/services/session.service';
import { EnlaceCodigoComponent } from './enlace-codigo.component';

describe('EnlaceCodigoComponent', () => {
  let resolve: jasmine.Spy;
  let navigate: jasmine.Spy;

  async function render(outcome: ScanOutcome, em: string | null, memberships = [{ id: 8, codigo: 'OTRA', nombre: 'Otra' }]) {
    resolve = jasmine.createSpy('resolve').and.returnValue(of(outcome));
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: ScanResolutionService, useValue: { resolve } },
      { provide: SessionService, useValue: {
        companyId: signal(7), companyName: signal('Demo'), mfaPending: signal(false),
        isForeignCompany: (code: string | null) => !!code && code !== 'DEMO',
        companies: () => Promise.resolve(memberships),
      } },
      { provide: ActivatedRoute, useValue: {
        paramMap: of(convertToParamMap({ codigo: 'UB-1' })), queryParamMap: of(convertToParamMap(em ? { em } : {})),
      } },
    ] });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(EnlaceCodigoComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('opens the destination of the code', async () => {
    const destination = { commands: ['/inventario', 'existencias'], queryParams: { id: 3 }, label: 'Ubicación UB-1' };
    const text = await render({ status: 'resolved', code: 'UB-1', destination }, 'DEMO');
    expect(text).toContain('Abriendo Ubicación UB-1');
    expect(navigate).toHaveBeenCalledOnceWith(['/inventario', 'existencias'], { queryParams: { id: 3 }, replaceUrl: true });
  });

  it('says so when nothing recognises the code', async () => {
    expect(await render({ status: 'not-found', code: 'UB-1' }, null)).toContain('No reconocimos este código');
  });

  it('never looks up a code of another company and offers to switch', async () => {
    const text = await render({ status: 'not-found', code: 'UB-1' }, 'OTRA');
    expect(text).toContain('Este código no pertenece a Demo');
    expect(text).toContain('Cambiar de empresa');
    expect(resolve).not.toHaveBeenCalled();
  });

  it('does not offer to switch to a company outside the account', async () => {
    const text = await render({ status: 'not-found', code: 'UB-1' }, 'AJENA');
    expect(text).not.toContain('Cambiar de empresa');
  });
});
