import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ADMINISTRACION_UI } from '@core/constants';
import type { LogoSubidoResponse, MarcaResponse } from '@core/models';
import { AppearanceService, BrandingService } from '@core/services';
import { MarcaPageComponent } from './marca-page.component';

const UI = ADMINISTRACION_UI.BRAND;
const BRAND: MarcaResponse = {
  id: 1, empresaId: 1, eslogan: 'Hola', colorPrimario: '#0f766e', colorSecundario: '#64748b', web: null, telefono: null,
  correoSoporte: null, piePaginaDocumentos: null, terminosCondiciones: null, tieneLogo: true, tieneLogoReducido: false,
  logoUrl: null, logoReducidoUrl: null, logosPendientes: [],
};
const PNG = new File(['x'], 'logo.png', { type: 'image/png' });
const select = (file: File) => ({ target: { files: [file], value: '' } }) as unknown as Event;
const failure = (status: number, codigo: string, mensaje: string) =>
  throwError(() => ({ status, error: { codigo, mensaje } }));

describe('MarcaPageComponent', () => {
  let service: jasmine.SpyObj<BrandingService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<BrandingService>('BrandingService', ['current', 'documentProfile', 'update', 'uploadLogo', 'logo']);
    service.current.and.returnValue(of(BRAND));
    service.documentProfile.and.returnValue(throwError(() => ({ status: 500 })));
    service.logo.and.returnValue(of(new Blob(['x'], { type: 'image/png' })));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: BrandingService, useValue: service },
        { provide: AppearanceService, useValue: jasmine.createSpyObj('AppearanceService', ['previewBrandColors', 'restore']) },
      ],
    });
  });

  const create = () => {
    const fixture = TestBed.createComponent(MarcaPageComponent);
    fixture.detectChanges();
    return fixture;
  };
  const text = (fixture: ReturnType<typeof create>) => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('should show the pending logo next to its card with an action to replace it', () => {
    service.current.and.returnValue(of({
      ...BRAND,
      logosPendientes: [{ tipo: 'reducido', motivo: 'TIPO_NO_PERMITIDO', mensaje: 'El logo es WebP: sube otro' }],
    }));
    const fixture = create();
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('.logo-card');

    expect(cards[0].querySelector('.logo-pending')).toBeNull();
    expect(cards[1].querySelector('.logo-pending')?.textContent).toContain('El logo es WebP: sube otro');
    expect(cards[1].querySelector('.logo-pending button')?.textContent).toContain(UI.LOGO_PENDING_REPLACE);
  });

  it('should show the warnings verbatim and request the stored logo with a version after uploading', () => {
    const advertencias = ['Los documentos PDF no muestran SVG: sube un PNG', 'Contraste bajo sobre fondo blanco'];
    service.uploadLogo.and.returnValue(of({ ...BRAND, advertencias, tipoContenido: 'image/png', tamano: 1 } as LogoSubidoResponse));
    const fixture = create();
    service.logo.calls.reset();

    fixture.componentInstance.onFileSelected('principal', select(PNG));
    fixture.detectChanges();

    expect(service.logo).toHaveBeenCalledOnceWith('principal', jasmine.any(Number));
    for (const warning of advertencias) expect(text(fixture)).toContain(warning);
  });

  it('should not send a file the client rejects', () => {
    const fixture = create();

    fixture.componentInstance.onFileSelected('principal', select(new File(['x'], 'a.webp', { type: 'image/webp' })));

    expect(service.uploadLogo).not.toHaveBeenCalled();
    expect(fixture.componentInstance.logos().principal.error).toBe(UI.LOGO_BAD_TYPE);
  });

  it('should reload the brand when an upload collides with another change', () => {
    service.uploadLogo.and.returnValue(failure(409, 'CFG-008', 'La marca cambió'));
    const fixture = create();
    service.current.calls.reset();

    fixture.componentInstance.onFileSelected('principal', select(PNG));

    expect(service.current).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.logos().principal.error).toBe(`La marca cambió ${UI.LOGO_CONFLICT}`);
  });

  it('should keep the edited fields when saving collides with another change', () => {
    service.update.and.returnValue(failure(409, 'CFG-008', 'La marca cambió'));
    const fixture = create();
    const page = fixture.componentInstance;
    page.form.controls.eslogan.setValue('Mío');
    page.form.controls.eslogan.markAsDirty();
    service.current.and.returnValue(of({ ...BRAND, eslogan: 'Ajeno', web: 'https://otra.sv' }));

    page.save();

    expect(page.form.getRawValue()).toEqual(jasmine.objectContaining({ eslogan: 'Mío', web: 'https://otra.sv' }));
    expect(page.form.controls.eslogan.dirty).toBeTrue();
    expect(page.saveError()).toBe(`La marca cambió ${UI.SAVE_CONFLICT}`);
  });

  it('should offer to retry when the storage is unavailable and stay quiet when there is no logo', () => {
    service.logo.and.returnValue(failure(503, 'CFG-023', 'Almacén no disponible'));
    const fixture = create();

    expect(fixture.componentInstance.logos().principal).toEqual(jasmine.objectContaining({ error: 'Almacén no disponible', retry: true }));

    service.logo.and.returnValue(failure(404, 'CFG-010', 'No hay logo'));
    fixture.componentInstance.retryLogo('principal');

    expect(fixture.componentInstance.logos().principal).toEqual(jasmine.objectContaining({ error: '', retry: false, url: null }));
  });
});
