import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { SUPPORT_UI } from '@core/constants';
import { SupportNoticeService } from '@core/services/support-notice.service';
import { readApiError } from '@core/utils/api-error';
import { SupportNoticeComponent } from './support-notice.component';

@Component({ template: '' })
class BlankComponent {}

describe('SupportNoticeComponent', () => {
  const code = '7f3c9a1e-1111-2222-3333-444455556666';
  let fixture: ComponentFixture<SupportNoticeComponent>;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [SupportNoticeComponent], providers: [
      provideNoopAnimations(), provideRouter([{ path: 'otra', component: BlankComponent }]),
    ] });
    fixture = TestBed.createComponent(SupportNoticeComponent);
    fixture.autoDetectChanges();
    TestBed.inject(SupportNoticeService).report(readApiError({ status: 500, error: { correlacion: code } }));
    await fixture.whenStable();
  });

  const host = () => fixture.nativeElement as HTMLElement;
  const copyButton = () => host().querySelector<HTMLButtonElement>('p-button button')!;

  it('should show the short tracking code and copy the full one', async () => {
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();

    copyButton().click();
    await fixture.whenStable();

    expect(host().textContent).toContain(SUPPORT_UI.CODE('7f3c9a1e'));
    expect(host().textContent).not.toContain(code);
    expect(write).toHaveBeenCalledOnceWith(code);
    expect(host().textContent).toContain(SUPPORT_UI.COPIED);
  });

  it('should show the full code when the clipboard is not available', async () => {
    spyOn(navigator.clipboard, 'writeText').and.rejectWith(new Error('denied'));

    copyButton().click();
    await fixture.whenStable();

    expect(host().textContent).toContain(code);
  });

  it('should close the notice when the person moves to another screen', async () => {
    expect(host().textContent).toContain(SUPPORT_UI.TITLE);

    await TestBed.inject(Router).navigateByUrl('/otra');
    await new Promise(resolve => setTimeout(resolve, 500));
    await fixture.whenStable();

    expect(host().textContent).not.toContain(SUPPORT_UI.TITLE);
  });
});
