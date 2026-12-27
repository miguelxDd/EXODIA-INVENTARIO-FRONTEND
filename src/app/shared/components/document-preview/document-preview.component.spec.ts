import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { Observable, Subject, of, throwError } from 'rxjs';
import { PREVIEW_UI } from '@core/constants';
import ExodiaPreset from '../../../theme/exodia-preset';
import type { PrintFormat } from '@core/models';
import { DocumentPreviewComponent, PreviewSource } from './document-preview.component';

const pdf = () => new Blob(['%PDF-1.4'], { type: 'application/pdf' });

describe('DocumentPreviewComponent', () => {
  let fixture: ComponentFixture<DocumentPreviewComponent>;

  async function create(source: PreviewSource, format: PrintFormat = 'CARTA'): Promise<HTMLElement> {
    fixture = TestBed.createComponent(DocumentPreviewComponent);
    fixture.componentRef.setInput('source', source);
    fixture.componentRef.setInput('format', format);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const frame = (host: HTMLElement) => host.querySelector('iframe');

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideNoopAnimations(), providePrimeNG({ theme: { preset: ExodiaPreset } })],
    });
  });

  it('should show the PDF of the selected paper in a frame', async () => {
    const source = jasmine.createSpy('source').and.returnValue(of(pdf()));

    const host = await create(source, 'TICKET_58MM');

    expect(source).toHaveBeenCalledOnceWith('TICKET_58MM');
    expect(frame(host)?.getAttribute('src')).toMatch(/^blob:/);
  });

  it('should ask again when the paper changes', async () => {
    const source = jasmine.createSpy('source').and.returnValue(of(pdf()));
    await create(source);

    fixture.componentInstance.format.set('TICKET_80MM');
    await fixture.whenStable();

    expect(source.calls.mostRecent().args).toEqual(['TICKET_80MM']);
  });

  it('should let the server choose the paper until the user picks one', async () => {
    const source = jasmine.createSpy('source').and.returnValue(of(pdf()));
    const automatic = jasmine.createSpy('automatic').and.returnValue(of(pdf()));
    fixture = TestBed.createComponent(DocumentPreviewComponent);
    fixture.componentRef.setInput('source', source);
    fixture.componentRef.setInput('automaticSource', automatic);
    await fixture.whenStable();

    expect(automatic).toHaveBeenCalledTimes(1);
    expect(source).not.toHaveBeenCalled();

    fixture.componentInstance['select']('TICKET_58MM');
    await fixture.whenStable();

    expect(source).toHaveBeenCalledOnceWith('TICKET_58MM');
  });

  it('should keep only the latest request', async () => {
    const slow = new Subject<Blob>();
    const source = jasmine.createSpy('source').and.callFake(
      (format: PrintFormat): Observable<Blob> => (format === 'CARTA' ? slow : of(pdf())));
    const host = await create(source);

    fixture.componentInstance.format.set('TICKET_80MM');
    await fixture.whenStable();
    const shown = frame(host)?.getAttribute('src');
    slow.next(pdf());
    await fixture.whenStable();

    expect(frame(host)?.getAttribute('src')).toBe(shown!);
  });

  it('should show the message the server sends inside the error blob', async () => {
    const error = new Blob([JSON.stringify({ mensaje: 'El mensaje de pie es muy largo' })]);

    const host = await create(() => throwError(() => ({ error, userMessage: 'genérico' })));
    await error.text();
    await fixture.whenStable();

    expect(host.textContent).toContain('El mensaje de pie es muy largo');
    expect(frame(host)).toBeNull();
  });

  it('should not allow printing before there is a document', async () => {
    const host = await create(() => new Subject<Blob>());

    const button = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.includes(PREVIEW_UI.PRINT));

    expect(button?.disabled).toBeTrue();
  });

  it('should print the frame with the browser dialog', async () => {
    const host = await create(() => of(pdf()));
    const target = frame(host)!.contentWindow!;
    const print = spyOn(target, 'print');
    const printed = jasmine.createSpy('printed');
    fixture.componentInstance.printed.subscribe(printed);

    fixture.componentInstance.print();

    expect(print).toHaveBeenCalled();
    expect(printed).toHaveBeenCalled();
  });
});
