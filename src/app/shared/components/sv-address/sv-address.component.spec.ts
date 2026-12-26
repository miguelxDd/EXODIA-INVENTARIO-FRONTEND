import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { FormGroup } from '@angular/forms';
import { providePrimeNG } from 'primeng/config';
import ExodiaPreset from '../../../theme/exodia-preset';
import { svAddressControls } from '../../forms/sv-address';
import { SvAddressComponent } from './sv-address.component';

const CATALOG = {
  departamentos: [{ codigo: '05', nombre: 'La Libertad' }, { codigo: '06', nombre: 'San Salvador' }],
  municipios: [
    { departamento: '05', codigo: '25', nombre: 'La Libertad Sur' },
    { departamento: '06', codigo: '23', nombre: 'San Salvador Centro' },
  ],
  distritos: [{ departamento: '06', codigo: '14', nombre: 'San Salvador' }],
};

describe('SvAddressComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        providePrimeNG({ theme: { preset: ExodiaPreset } }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function render(values: Partial<Record<string, string>> = {}) {
    const form = new FormGroup(svAddressControls());
    form.patchValue(values);
    const fixture = TestBed.createComponent(SvAddressComponent);
    fixture.componentRef.setInput('form', form);
    fixture.componentRef.setInput('idPrefix', 't');
    fixture.autoDetectChanges();
    return { form, fixture };
  }

  const flush = () => http.expectOne(r => r.url.endsWith('/api/v1/ubicaciones-mh')).flush({ datos: CATALOG });

  it('requires municipality and district only when there is a department', () => {
    const { form } = render();
    flush();
    expect(form.valid).toBeTrue();

    form.controls.departamento.setValue('06');

    expect(form.controls.municipio.hasError('required')).toBeTrue();
    expect(form.controls.distrito.hasError('required')).toBeTrue();
  });

  it('clears municipality and district when the department changes', () => {
    const { form } = render({ departamento: '06', municipio: '23', distrito: '14' });
    flush();

    form.controls.departamento.setValue('05');

    expect(form.getRawValue().municipio).toBe('');
    expect(form.getRawValue().distrito).toBe('');
  });

  it('drops a municipality from the previous division and explains it', () => {
    const { form, fixture } = render({ departamento: '06', municipio: '14', distrito: '14' });
    flush();
    fixture.detectChanges();

    expect(form.getRawValue()).toEqual(jasmine.objectContaining({ municipio: '', distrito: '14' }));
    expect(fixture.nativeElement.textContent).toContain('El código guardado (14)');
  });

  it('keeps the saved codes when the catalog cannot be loaded', () => {
    const { form, fixture } = render({ departamento: '06', municipio: '14' });
    http.expectOne(r => r.url.endsWith('/api/v1/ubicaciones-mh')).flush({}, { status: 503, statusText: 'x' });
    fixture.detectChanges();

    expect(form.getRawValue().municipio).toBe('14');
    expect(fixture.nativeElement.textContent).toContain('No se pudo cargar la división territorial');
  });
});
