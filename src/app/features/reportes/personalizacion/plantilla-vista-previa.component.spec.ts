import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { Observable, of, throwError } from 'rxjs';
import ExodiaPreset from '../../../theme/exodia-preset';
import { REPORTES_UI } from '@core/constants';
import type { PlantillaReporte } from '@core/models';
import { previewErrorMessage } from '../reportes-utils';
import { emptyTemplate } from './plantilla-reporte.fixtures';
import { PREVIEW_DEBOUNCE_MS, PlantillaVistaPreviaComponent } from './plantilla-vista-previa.component';

const ui = REPORTES_UI.TEMPLATES;

describe('PlantillaVistaPreviaComponent', () => {
  let fixture: ComponentFixture<PlantillaVistaPreviaComponent>;
  let preview: PlantillaVistaPreviaComponent;
  let load: jasmine.Spy;

  const host = () => fixture.nativeElement as HTMLElement;
  const settle = (ms = PREVIEW_DEBOUNCE_MS) => { fixture.detectChanges(); tick(ms); fixture.detectChanges(); };
  const ask = (request: PlantillaReporte | null, ms?: number) => {
    fixture.componentRef.setInput('request', request);
    settle(ms);
  };
  const pie = (mensajePie: string) => emptyTemplate({ mensajePie });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), providePrimeNG({ theme: { preset: ExodiaPreset } })],
    });
    spyOnProperty(Navigator.prototype, 'pdfViewerEnabled').and.returnValue(true);
    spyOn(URL, 'createObjectURL').and.returnValues('about:blank#1', 'about:blank#2', 'about:blank#3');
    spyOn(URL, 'revokeObjectURL');
    load = jasmine.createSpy('load').and.returnValue(of(new Blob(['%PDF-1.4'])));
    fixture = TestBed.createComponent(PlantillaVistaPreviaComponent);
    fixture.componentRef.setInput('load', load);
    fixture.componentRef.setInput('request', null);
    fixture.componentRef.setInput('fileName', 'vista-previa-kardex');
    preview = fixture.componentInstance;
  });

  it('should ask for nothing until there is something to draw', fakeAsync(() => {
    settle();

    expect(load).not.toHaveBeenCalled();
    expect(host().querySelector('.skeleton')).not.toBeNull();
  }));

  it('should show the PDF from an object URL and release the previous one', fakeAsync(() => {
    ask(pie('a'));
    ask(pie('b'));

    expect(load.calls.mostRecent().args).toEqual([pie('b'), 'PDF']);
    expect(host().querySelector('iframe')?.getAttribute('src')).toContain('about:blank#2');
    expect(URL.revokeObjectURL).toHaveBeenCalledOnceWith('about:blank#1');
  }));

  it('should not repeat the request when nothing changed', fakeAsync(() => {
    ask(pie('a'));
    ask(pie('a'));

    expect(load).toHaveBeenCalledTimes(1);
  }));

  it('should cancel the request in flight when something changes', fakeAsync(() => {
    let cancelled = 0;
    load.and.returnValue(new Observable<Blob>(() => () => cancelled++));
    ask(pie('a'), 0);

    ask(pie('b'), 0);

    expect(cancelled).toBe(1);
    settle();
    expect(load).toHaveBeenCalledTimes(2);
    fixture.destroy();
  }));

  it('should release the object URL when it is destroyed', fakeAsync(() => {
    ask(pie('a'));

    fixture.destroy();

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('about:blank#1');
  }));

  it('should download the Excel of the current values', fakeAsync(() => {
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    ask(pie('a'));

    preview.downloadExcel();
    settle();

    expect(load.calls.mostRecent().args).toEqual([pie('a'), 'XLSX']);
    expect(click).toHaveBeenCalledTimes(1);
    expect(host().textContent).toContain(ui.PREVIEW_XLSX_DONE);
  }));

  it('should explain a failure and let it be retried', fakeAsync(() => {
    load.and.returnValue(throwError(() => ({ status: 500 })));
    ask(pie('a'));
    expect(preview.error()).toBe(ui.PREVIEW_ERROR);
    load.and.returnValue(of(new Blob(['%PDF-1.4'])));

    preview.refresh();
    settle();

    expect(preview.error()).toBe('');
    expect(preview.url()).toBe('about:blank#1');
  }));

  it('should prefer the API message of a failed preview', () => {
    const error = { status: 422, error: { detail: 'Falta la columna Fecha.' } };

    expect(previewErrorMessage(error, 'x')).toBe('Falta la columna Fecha.');
    expect(previewErrorMessage({ status: 503 }, 'x')).toBe(REPORTES_UI.COMMON.UNAVAILABLE);
  });
});
