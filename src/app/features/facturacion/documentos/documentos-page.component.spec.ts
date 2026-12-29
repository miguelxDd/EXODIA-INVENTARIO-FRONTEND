import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { DteService, ScopeOptionsService } from '@core/services';
import { DocumentosPageComponent } from './documentos-page.component';

describe('DocumentosPageComponent', () => {
  it('reads a document out of reach as not found and filters only the permitted branches', () => {
    const branches = jasmine.createSpy('branches').and.returnValue(of([{ id: 2, codigo: 'S002', nombre: 'Norte', activa: true }]));
    TestBed.configureTestingModule({
      providers: [
        { provide: DteService, useValue: { getByCode: () => throwError(() => ({ status: 404, error: { codigo: 'ACC-105' } })) } },
        { provide: ScopeOptionsService, useValue: { branches } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    });
    TestBed.overrideComponent(DocumentosPageComponent, {
      set: { template: '', imports: [], providers: [ConfirmationService, MessageService] },
    });
    const component = TestBed.createComponent(DocumentosPageComponent).componentInstance;

    component['open']({ codigoGeneracion: 'A-1' } as never);

    expect(component['detailError']()).toBe('Documento no encontrado.');
    expect(component['branchOptions']().map(option => option.value)).toEqual([null, 2]);
  });
});
