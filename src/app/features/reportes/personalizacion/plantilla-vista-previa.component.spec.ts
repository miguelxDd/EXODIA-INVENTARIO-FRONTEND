import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';
import ExodiaPreset from '../../../theme/exodia-preset';
import { REPORTES_UI } from '@core/constants';
import { blobErrorMessage } from '../reportes-utils';
import { PlantillaVistaPreviaComponent } from './plantilla-vista-previa.component';

const ui = REPORTES_UI.TEMPLATES;

describe('PlantillaVistaPreviaComponent', () => {
  let fixture: ComponentFixture<PlantillaVistaPreviaComponent>;
  let preview: PlantillaVistaPreviaComponent;
  let source: jasmine.Spy;

  const host = () => fixture.nativeElement as HTMLElement;
  const settle = () => { fixture.detectChanges(); tick(); fixture.detectChanges(); };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), providePrimeNG({ theme: { preset: ExodiaPreset } })],
    });
    spyOn(URL, 'createObjectURL').and.returnValues('about:blank#1', 'about:blank#2', 'about:blank#3');
    spyOn(URL, 'revokeObjectURL');
    source = jasmine.createSpy('source').and.returnValue(of(new Blob(['%PDF-1.4'])));
    fixture = TestBed.createComponent(PlantillaVistaPreviaComponent);
    fixture.componentRef.setInput('source', source);
    fixture.componentRef.setInput('fileName', 'vista-previa-kardex');
    preview = fixture.componentInstance;
  });

  it('should wait for the button before asking for the file', fakeAsync(() => {
    settle();

    expect(source).not.toHaveBeenCalled();
    expect(host().textContent).toContain(ui.PREVIEW_EMPTY);
  }));

  it('should show the PDF from an object URL and release the previous one', fakeAsync(() => {
    settle();

    preview.refresh();
    settle();
    preview.refresh();
    settle();

    expect(source).toHaveBeenCalledWith('PDF');
    expect(host().querySelector('iframe')?.getAttribute('src')).toBe('about:blank#2');
    expect(URL.revokeObjectURL).toHaveBeenCalledOnceWith('about:blank#1');
  }));

  it('should release the object URL when it is destroyed', fakeAsync(() => {
    preview.refresh();
    settle();

    fixture.destroy();

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('about:blank#1');
  }));

  it('should download the Excel instead of showing it', fakeAsync(() => {
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    settle();

    preview.format.set('XLSX');
    preview.refresh();
    settle();

    expect(source).toHaveBeenCalledWith('XLSX');
    expect(click).toHaveBeenCalledTimes(1);
    expect(host().querySelector('iframe')).toBeNull();
    expect(host().textContent).toContain(ui.PREVIEW_XLSX_DONE);
  }));

  it('should explain that the form must be fixed first', fakeAsync(() => {
    source.and.returnValue(null);
    settle();

    preview.refresh();
    settle();

    expect(host().textContent).toContain(ui.PREVIEW_INVALID);
  }));

  it('should show a clear message when the preview fails', fakeAsync(() => {
    source.and.returnValue(throwError(() => ({ status: 500 })));
    settle();

    preview.refresh();
    settle();

    expect(preview.error()).toBe(ui.PREVIEW_ERROR);
    expect(preview.loading()).toBeFalse();
  }));

  it('should read the API message carried in a blob error', async () => {
    const error = { status: 422, error: new Blob([JSON.stringify({ mensaje: 'Falta la columna Fecha.' })]) };

    expect(await blobErrorMessage(error, 'x')).toBe('Falta la columna Fecha.');
    expect(await blobErrorMessage({ status: 503 }, 'x')).toBe(REPORTES_UI.COMMON.UNAVAILABLE);
  });
});
