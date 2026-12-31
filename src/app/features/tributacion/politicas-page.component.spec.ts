import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { TributacionService } from '@core/services';
import { PoliticasPageComponent } from './politicas-page.component';

describe('PoliticasPageComponent', () => {
  it('sends the percentage as a fraction', () => {
    const api = { politicas: () => of([]), crearPolitica: jasmine.createSpy('crearPolitica').and.returnValue(of([])) };
    TestBed.configureTestingModule({ providers: [{ provide: TributacionService, useValue: api }] });
    TestBed.overrideComponent(PoliticasPageComponent, {
      set: { template: '', providers: [{ provide: MessageService, useValue: { add: () => undefined } }] },
    });
    const component = TestBed.createComponent(PoliticasPageComponent).componentInstance;
    component.form.patchValue({ codigo: 'IVA', tasa: 13, vigenteDesde: '2027-01-01' });
    component.save();
    expect(api.crearPolitica.calls.mostRecent().args[0].tasa).toBe(0.13);
  });
});
