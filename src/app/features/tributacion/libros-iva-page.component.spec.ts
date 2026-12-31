import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { SessionService, TributacionService } from '@core/services';
import { LibrosIvaPageComponent } from './libros-iva-page.component';

describe('LibrosIvaPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: TributacionService, useValue: api }, { provide: SessionService, useValue: { can: () => false } }, { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ periodo: '2026-11' }) } } }] });
    TestBed.overrideComponent(LibrosIvaPageComponent, { set: { template: '', providers: [{ provide: MessageService, useValue: { add: () => undefined } }] } });
    return TestBed.createComponent(LibrosIvaPageComponent).componentInstance;
  }

  it('reads the book of the address period and synchronizes it', () => {
    const libro = jasmine.createSpy('libro').and.returnValue(of({ periodo: '2026-11', filas: [] }));
    const sincronizar = jasmine.createSpy('sincronizar').and.returnValue(of(0));
    const component = create({ libro, sincronizar });
    component.sync();
    expect(libro.calls.mostRecent().args).toEqual(['ventas-contribuyentes', '2026-11', undefined]);
    expect(sincronizar).toHaveBeenCalledWith('2026-11');
  });
});
