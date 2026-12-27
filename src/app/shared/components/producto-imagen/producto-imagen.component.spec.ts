import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants';
import { ProductoImagenComponent } from './producto-imagen.component';

describe('ProductoImagenComponent', () => {
  const image = { miniatura: '/api/v1/medios/s.jpg', mediana: '/api/v1/medios/m.jpg', grande: '/api/v1/medios/l.jpg' };

  function render(value: typeof image | null) {
    const fixture = TestBed.createComponent(ProductoImagenComponent);
    fixture.componentRef.setInput('image', value);
    fixture.componentRef.setInput('alt', 'CLAV-2 · Clavos');
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('should show the requested variant with lazy loading and fixed size', () => {
    const { fixture, host } = render(image);
    fixture.componentRef.setInput('variant', 'mediana');
    fixture.detectChanges();

    const img = host.querySelector('img')!;
    expect(img.getAttribute('src')).toBe(`${API.BASE_URL}/api/v1/medios/m.jpg`);
    expect(img.getAttribute('alt')).toBe('CLAV-2 · Clavos');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('width')).toBe('40');
    expect(img.getAttribute('height')).toBe('40');
  });

  it('should show a labelled placeholder without image', () => {
    const { host } = render(null);

    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('CLAV-2 · Clavos (sin imagen)');
  });

  it('should fall back on load error and recover when the image changes', () => {
    const { fixture, host } = render(image);
    host.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(host.querySelector('img')).toBeNull();

    fixture.componentRef.setInput('image', { ...image, miniatura: '/api/v1/medios/new.jpg' });
    fixture.detectChanges();
    expect(host.querySelector('img')!.getAttribute('src')).toBe(`${API.BASE_URL}/api/v1/medios/new.jpg`);
  });
});
