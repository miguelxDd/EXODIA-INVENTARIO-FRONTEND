import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { SWITCHER_UI } from '@core/constants/tenant.constants';
import { SessionService, type CompanyMembership, type SwitchResult } from '@core/services/session.service';
import { SwitchCompanyDialogComponent } from './switch-company-dialog.component';

describe('SwitchCompanyDialogComponent', () => {
  const companies: CompanyMembership[] = [
    { id: 1, codigo: 'ACME', nombre: 'Acme', actual: true, accesible: true, estado: 'ACTIVA' },
    { id: 2, codigo: 'BETA', nombre: 'Beta', accesible: true, estado: 'SUSPENDIDA', soloLectura: true, ultima: true },
    { id: 3, codigo: 'GAMA', nombre: 'Gama', accesible: false, estado: 'BAJA' },
    { id: 4, codigo: 'DELTA', nombre: 'Delta', accesible: true, estado: 'ACTIVA', requiereClave: true },
  ];
  let result: SwitchResult;
  let switched: number[];
  let router: jasmine.SpyObj<Router>;

  async function open() {
    result = 'done';
    switched = [];
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    TestBed.configureTestingModule({
      providers: [
        provideNoopAnimations(),
        { provide: Router, useValue: router },
        { provide: SessionService, useValue: {
          companies: () => Promise.resolve(companies), companyId: signal(1), username: signal('ana'),
          mfaPending: signal(false), notice: signal('Esa empresa está suspendida.'), cancelMfa: () => undefined,
          switchCompany: (id: number) => {
            switched.push(id);
            return Promise.resolve(result);
          },
        } },
      ],
    });
    const fixture = TestBed.createComponent(SwitchCompanyDialogComponent);
    fixture.autoDetectChanges();
    fixture.componentInstance.visible.set(true);
    await fixture.componentInstance.load();
    await fixture.whenStable();
    return fixture;
  }

  const rows = () => Array.from(document.querySelectorAll<HTMLButtonElement>('.p-dialog .company'));
  const row = (name: string) => rows().find(button => button.textContent!.includes(name))!;

  it('should show the state of each company and block the ones that cannot be entered', async () => {
    const fixture = await open();

    expect(row('Acme').textContent).toContain(SWITCHER_UI.CURRENT);
    expect(row('Acme').disabled).toBeTrue();
    expect(row('Beta').textContent).toContain(SWITCHER_UI.READ_ONLY);
    expect(row('Beta').textContent).toContain(SWITCHER_UI.LAST);
    expect(row('Gama').disabled).toBeTrue();
    fixture.destroy();
  });

  it('should switch without asking for anything when the company allows it', async () => {
    const fixture = await open();

    row('Beta').click();
    await fixture.whenStable();

    expect(switched).toEqual([2]);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/inicio', { replaceUrl: true });
    fixture.destroy();
  });

  it('should ask only for the password when the company requires it', async () => {
    const fixture = await open();

    row('Delta').click();
    await fixture.whenStable();

    expect(switched).toEqual([]);
    expect(document.querySelector('#switch-password')).not.toBeNull();
    fixture.destroy();
  });

  it('should explain why a switch was rejected', async () => {
    const fixture = await open();
    result = 'failed';

    row('Beta').click();
    await fixture.whenStable();

    expect(document.querySelector('.p-dialog')!.textContent).toContain('suspendida');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    fixture.destroy();
  });
});
