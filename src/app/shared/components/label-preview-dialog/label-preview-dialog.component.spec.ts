import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LabelSource } from '@core/models';
import { ProductoCacheService } from '@core/services/producto-cache.service';
import { LabelPreviewDialogComponent } from './label-preview-dialog.component';

describe('LabelPreviewDialogComponent', () => {
  let preview: jasmine.Spy;
  let source: LabelSource;

  beforeEach(() => {
    preview = jasmine.createSpy('preview').and.returnValue(of(new Blob(['<svg/>'], { type: 'image/svg+xml' })));
    source = {
      fileName: 'c', productId: 7, preview, png: preview,
      symbologies: ['CODE_128', 'QR', 'GS1_128'],
      templates: [{ value: 'logistica-gs1', symbologies: ['GS1_128'] }],
    };
    const products = { ensure: () => undefined, state: () => ({ status: 'ready', value: { sku: 'CLAV-2', nombre: 'Clavos' } }) };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ProductoCacheService, useValue: products }] });
  });

  function open() {
    const fixture = TestBed.createComponent(LabelPreviewDialogComponent);
    fixture.componentRef.setInput('title', 't');
    fixture.componentRef.setInput('source', source);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    return fixture;
  }

  it('switches to a symbology the template admits', () => {
    const fixture = open();
    expect(preview).toHaveBeenCalledWith('CODE_128', null);

    fixture.componentInstance.template.set('logistica-gs1');
    fixture.detectChanges();

    expect(fixture.componentInstance.symbologyOptions().map(o => o.value)).toEqual(['GS1_128']);
    expect(preview).toHaveBeenCalledWith('GS1_128', 'logistica-gs1');
  });

  it('starts over with the first symbology for another label', () => {
    const fixture = open();
    fixture.componentInstance.symbology.set('GS1_128');
    fixture.componentRef.setInput('source', { ...source });
    fixture.detectChanges();

    expect(fixture.componentInstance.symbology()).toBe('CODE_128');
  });

  it('leads to the product when it has no GTIN', () => {
    preview.and.returnValue(throwError(() => ({ codigoError: 'INV-038', userMessage: 'El producto no tiene GTIN; usa Code 128' })));
    const dialog = open().componentInstance;

    expect(dialog.error()).toBe('El producto no tiene GTIN; usa Code 128');
    expect(dialog.productSearch()).toBe('CLAV-2');
  });
});
