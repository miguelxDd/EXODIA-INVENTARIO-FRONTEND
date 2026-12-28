import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DocumentReferenceService } from '@core/services';
import { DocumentRefComponent } from './document-ref.component';

describe('DocumentRefComponent', () => {
  function render(type: string, linked: boolean): string {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: DocumentReferenceService,
          useValue: {
            hasDocument: () => linked,
            state: signal({ status: 'unavailable' }),
            ensure: () => undefined,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(DocumentRefComponent);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('id', 4);
    fixture.componentRef.setInput('number', 'CU-000001');
    fixture.detectChanges();
    return fixture.nativeElement.textContent;
  }

  it('should name a document without a screen with the number of the API', () => {
    expect(render('CAMBIO_UNIDAD', false)).toContain('Cambio de unidad CU-000001');
  });

  it('should keep the number when the session cannot open the document', () => {
    expect(render('VENTA', true)).toContain('Venta CU-000001');
  });
});
