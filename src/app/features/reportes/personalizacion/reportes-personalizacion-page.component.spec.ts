import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { BehaviorSubject, of, throwError } from 'rxjs';
import ExodiaPreset from '../../../theme/exodia-preset';
import { REPORTES_UI } from '@core/constants';
import type { PlantillaReporteResuelta, ReporteDefinicion } from '@core/models';
import { BrandingService, ReporteService, SessionService } from '@core/services';
import { COLUMNS, SYSTEM, emptyTemplate, resolved } from './plantilla-reporte.fixtures';
import { PREVIEW_DEBOUNCE_MS } from './plantilla-vista-previa.component';
import { ReportesPersonalizacionPageComponent } from './reportes-personalizacion-page.component';

const ui = REPORTES_UI.TEMPLATES;

const report = (codigo: string, nombre: string, personalizable: boolean): ReporteDefinicion => ({
  codigo, nombre, descripcion: '', formatos: ['PDF', 'XLSX'], parametros: [], modulos: ['inventario'], permitido: true,
  personalizable, columnas: personalizable ? COLUMNS : [],
});

const REPORTS = [
  report('kardex', 'Kardex', true),
  report('registro-control-inventarios', 'Registro de control de inventarios', true),
  report('f983-inventario-fisico', 'Inventario físico (F-983)', false),
];

const COMPANY = resolved({
  propia: emptyTemplate({ mensajePie: 'Pie de la empresa' }),
  efectiva: { ...SYSTEM, mensajePie: 'Pie de la empresa' },
  heredada: SYSTEM,
  origen: { mensajePie: 'PROPIA' },
  version: 2,
});

const scopeOf = (reporte: string, titulo: string, version = 4): PlantillaReporteResuelta => resolved({
  reporte,
  columnasDisponibles: COLUMNS,
  propia: emptyTemplate({ titulo: `${titulo} de bodega` }),
  efectiva: { ...SYSTEM, titulo: `${titulo} de bodega`, mensajePie: 'Pie de la empresa' },
  heredada: { ...SYSTEM, titulo, mensajePie: 'Pie de la empresa' },
  origen: { titulo: 'PROPIA', mensajePie: 'EMPRESA' },
  version,
});

const kardex = (version = 4) => scopeOf('kardex', 'Kardex', version);

describe('ReportesPersonalizacionPageComponent', () => {
  let service: jasmine.SpyObj<ReporteService>;
  let params: BehaviorSubject<ParamMap>;
  const sessionKey = signal<string | null>('token');
  let fixture: ComponentFixture<ReportesPersonalizacionPageComponent>;
  let page: ReportesPersonalizacionPageComponent;

  const host = () => fixture.nativeElement as HTMLElement;
  const text = () => host().textContent ?? '';
  const settle = () => { fixture.detectChanges(); tick(PREVIEW_DEBOUNCE_MS); fixture.detectChanges(); };
  const confirmWith = (accepted: boolean) => {
    const confirmation = fixture.debugElement.injector.get(ConfirmationService);
    spyOn(confirmation, 'confirm').and.callFake(options => {
      if (accepted) options.accept?.();
      else options.reject?.();
      return confirmation;
    });
    return confirmation;
  };
  const radio = (name: string, value: string) =>
    host().querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!;
  const button = (label: string) => Array.from(host().querySelectorAll('button:not(.sr-only)'))
    .find((b): b is HTMLButtonElement => !!b.textContent?.includes(label));
  const create = (code: string | null = 'kardex') => {
    params.next(convertToParamMap(code ? { reporte: code } : {}));
    fixture = TestBed.createComponent(ReportesPersonalizacionPageComponent);
    page = fixture.componentInstance;
    settle();
  };
  const form = () => page['form'];

  beforeEach(() => {
    params = new BehaviorSubject(convertToParamMap({}));
    service = jasmine.createSpyObj<ReporteService>('ReporteService',
      ['catalogo', 'plantilla', 'guardarPlantilla', 'restablecerPlantilla', 'vistaPrevia']);
    service.catalogo.and.returnValue(of(REPORTS));
    service.plantilla.and.callFake(code => of(code === 'registro-control-inventarios'
      ? scopeOf(code, 'Registro de control') : code ? kardex() : COMPANY));
    service.vistaPrevia.and.callFake(() => of(new Blob(['%PDF-1.4'])));
    sessionKey.set('token');
    spyOnProperty(Navigator.prototype, 'pdfViewerEnabled').and.returnValue(true);
    TestBed.configureTestingModule({
      imports: [ReportesPersonalizacionPageComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG({ theme: { preset: ExodiaPreset } }),
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
        { provide: ReporteService, useValue: service },
        { provide: BrandingService, useValue: { current: () => of({ colorPrimario: '#B03A2E' }) } },
        { provide: SessionService, useValue: { companyName: signal('Ferretería El Pañuelo'), sessionKey } },
      ],
    });
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    spyOn(URL, 'createObjectURL').and.returnValue('about:blank');
    spyOn(URL, 'revokeObjectURL');
  });

  it('should show the inherited value as a placeholder and where it comes from', fakeAsync(() => {
    create();

    const footer = host().querySelector<HTMLTextAreaElement>('#tpl-footer');
    expect(footer?.value).toBe('');
    expect(footer?.placeholder).toBe('Pie de la empresa');
    expect(host().querySelector<HTMLInputElement>('#tpl-title')?.value).toBe('Kardex de bodega');
    expect(text()).toContain(ui.ORIGIN.EMPRESA);
    expect(text()).toContain(ui.ORIGIN.PROPIA);
  }));

  it('should restore a field to the inherited value', fakeAsync(() => {
    create();

    page['resetField']('titulo');
    settle();

    expect(form().controls.titulo.value).toBe('');
    expect(host().querySelector<HTMLInputElement>('#tpl-title')?.placeholder).toBe('Kardex');
  }));

  it('should save only the scope values with the loaded version', fakeAsync(() => {
    service.guardarPlantilla.and.returnValue(of(kardex(5)));
    create();
    form().controls.mensajeEncabezado.setValue('Inventario al cierre');
    settle();

    button(ui.SAVE)!.click();
    settle();

    expect(service.guardarPlantilla).toHaveBeenCalledOnceWith(emptyTemplate({
      reporte: 'kardex', titulo: 'Kardex de bodega', mensajeEncabezado: 'Inventario al cierre', version: 4,
    }));
    expect(page['scope']()?.version).toBe(5);
    expect(service.plantilla).toHaveBeenCalledTimes(2);
    expect(page['dirty']()).toBeFalse();
    expect(text()).toContain(ui.CLEAN);
  }));

  it('should keep what was typed and take the rest from the current version after a conflict', fakeAsync(() => {
    service.guardarPlantilla.and.returnValues(throwError(() => ({ status: 409 })), of(kardex(6)));
    create();
    form().controls.mensajeEncabezado.setValue('Texto nuevo');
    page['save']();
    settle();

    expect(text()).toContain(ui.CONFLICT);
    expect(button(ui.SAVE)?.disabled).toBeTrue();
    page['save']();
    expect(service.guardarPlantilla).toHaveBeenCalledTimes(1);

    const current = kardex(5);
    service.plantilla.and.returnValue(of({
      ...current, propia: emptyTemplate({ titulo: 'Kardex de bodega', mensajePie: 'Pie de otra persona' }),
    }));
    button(ui.CONFLICT_RELOAD)!.click();
    settle();

    expect(form().controls.mensajeEncabezado.value).toBe('Texto nuevo');
    expect(form().controls.mensajePie.value).toBe('Pie de otra persona');
    expect(page['dirty']()).toBeTrue();

    page['save']();
    settle();

    expect(service.guardarPlantilla.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
      mensajeEncabezado: 'Texto nuevo', mensajePie: 'Pie de otra persona', version: 5,
    }));
  }));

  it('should show why the API rejected the template', fakeAsync(() => {
    service.guardarPlantilla.and.returnValue(throwError(() => ({ status: 422, userMessage: 'Falta la columna obligatoria Fecha.' })));
    create();
    form().controls.mensajePie.setValue('Otro');

    page['save']();
    settle();

    expect(text()).toContain('Falta la columna obligatoria Fecha.');
  }));

  it('should draw the preview on load and again after a pause in the changes, once', fakeAsync(() => {
    create();
    expect(service.vistaPrevia).toHaveBeenCalledTimes(1);
    expect(host().querySelector('iframe')).not.toBeNull();

    form().controls.mensajePie.setValue('P');
    fixture.detectChanges();
    tick(PREVIEW_DEBOUNCE_MS / 2);
    form().controls.mensajePie.setValue('Pie');
    settle();

    expect(service.vistaPrevia).toHaveBeenCalledTimes(2);
    expect(service.vistaPrevia.calls.mostRecent().args)
      .toEqual([jasmine.objectContaining({ reporte: 'kardex', mensajePie: 'Pie' }), 'PDF']);
  }));

  it('should open the company scope when the report has a fixed format', fakeAsync(() => {
    create('f983-inventario-fisico');

    expect(text()).toContain('Formato fijo de Hacienda');
    expect(service.plantilla).not.toHaveBeenCalledWith('f983-inventario-fisico');
    expect(host().querySelector('#tpl-title')).toBeNull();
  }));

  it('should lock the mandatory columns', fakeAsync(() => {
    create();

    const mandatory = host().querySelector<HTMLInputElement>('#tpl-column-fecha');
    const optional = host().querySelector<HTMLInputElement>('#tpl-column-costo');

    expect(mandatory?.disabled).toBeTrue();
    expect(optional?.disabled).toBeFalse();
    expect(text()).toContain(ui.COLUMN_REQUIRED_DEFAULT);
  }));

  it('should restore the whole scope after confirming', fakeAsync(() => {
    service.restablecerPlantilla.and.returnValue(of(undefined));
    create();
    const confirmation = fixture.debugElement.injector.get(ConfirmationService);
    spyOn(confirmation, 'confirm').and.callFake(options => {
      options.accept?.();
      return confirmation;
    });

    button(ui.RESET_ALL)!.click();
    settle();

    expect(service.restablecerPlantilla).toHaveBeenCalledOnceWith('kardex', 4);
    expect(service.plantilla.calls.mostRecent().args).toEqual(['kardex']);
  }));

  it('should offer a conflict reload when restoring a scope that changed', fakeAsync(() => {
    service.restablecerPlantilla.and.returnValue(throwError(() => ({ status: 409 })));
    create();
    const confirmation = fixture.debugElement.injector.get(ConfirmationService);
    spyOn(confirmation, 'confirm').and.callFake(options => {
      options.accept?.();
      return confirmation;
    });

    button(ui.RESET_ALL)!.click();
    settle();

    expect(text()).toContain(ui.CONFLICT);
    expect(button(ui.CONFLICT_RELOAD)).toBeDefined();
  }));

  it('should keep the company data on the control register and say why', fakeAsync(() => {
    create('registro-control-inventarios');

    const companyData = host().querySelector<HTMLInputElement>('#tpl-company');

    expect(companyData?.disabled).toBeTrue();
    expect(companyData?.checked).toBeTrue();
    expect(text()).toContain('art. 142-A');
    expect(host().querySelector<HTMLInputElement>('#tpl-logo')?.disabled).toBeFalse();
  }));

  it('should show the empty inherited message as a placeholder', fakeAsync(() => {
    create();

    expect(host().querySelector<HTMLTextAreaElement>('#tpl-header')?.placeholder).toBe(ui.NO_MESSAGE);
  }));

  it('should send the style choices to the preview and count them as changes', fakeAsync(() => {
    create();

    radio('tpl-header-style', 'CLASICO').click();
    radio('tpl-watermark', 'BORRADOR').click();
    host().querySelector<HTMLButtonElement>('.swatch[aria-label="Azul"]')!.click();
    settle();

    expect(service.vistaPrevia.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
      estiloEncabezado: 'CLASICO', marcaAgua: 'BORRADOR', colorAcento: '#1D4ED8',
    }));
    expect(text()).toContain(ui.DIRTY(3));
    expect(text()).toContain(ui.OWN_COUNT(3));
  }));

  it('should restore a style field to what it inherits', fakeAsync(() => {
    create();
    radio('tpl-header-style', 'COMPACTO').click();
    settle();

    page['resetField']('estiloEncabezado');
    settle();

    expect(radio('tpl-header-style', 'MODERNO').checked).toBeTrue();
    expect(page['dirty']()).toBeFalse();
  }));

  it('should not ask for a preview or save while the color is invalid', fakeAsync(() => {
    create();
    const hex = host().querySelector<HTMLInputElement>('#tpl-accent-hex')!;

    hex.value = '#12';
    hex.dispatchEvent(new Event('input'));
    hex.dispatchEvent(new Event('blur'));
    settle();
    page['save']();

    expect(text()).toContain(ui.STYLE.ACCENT_INVALID);
    expect(text()).toContain(ui.PREVIEW_INVALID);
    expect(service.vistaPrevia).toHaveBeenCalledTimes(1);
    expect(service.guardarPlantilla).not.toHaveBeenCalled();
  }));

  it('should show a rejected field under its control', fakeAsync(() => {
    service.guardarPlantilla.and.returnValue(throwError(() => ({
      status: 400, error: { errores: [{ campo: 'colorAcento', mensaje: 'Usa MARCA o un color como #1F3A5F' }] },
    })));
    create();
    radio('tpl-watermark', 'COPIA').click();

    page['save']();
    settle();

    expect(text()).toContain('Usa MARCA o un color como #1F3A5F');
  }));

  it('should discard the changes', fakeAsync(() => {
    create();
    form().controls.mensajePie.setValue('Algo');
    settle();

    button(ui.DISCARD)!.click();
    settle();

    expect(form().controls.mensajePie.value).toBe('');
    expect(page['dirty']()).toBeFalse();
    expect(button(ui.SAVE)!.disabled).toBeTrue();
  }));

  it('should ask before leaving with unsaved changes', fakeAsync(() => {
    create();
    expect(page.canLeave()).toBeTrue();
    form().controls.mensajePie.setValue('Algo');
    confirmWith(false);
    let left: boolean | undefined;

    void Promise.resolve(page.canLeave()).then(value => left = value);
    tick();

    expect(left).toBeFalse();
  }));

  it('should let an expired session leave', fakeAsync(() => {
    create();
    form().controls.mensajePie.setValue('Algo');
    sessionKey.set(null);

    expect(page.canLeave()).toBeTrue();
  }));
});
