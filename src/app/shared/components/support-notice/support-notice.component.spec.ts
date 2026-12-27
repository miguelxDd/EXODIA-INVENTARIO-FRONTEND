import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { SUPPORT_UI } from '@core/constants';
import { SupportNoticeService } from '@core/services/support-notice.service';
import { readApiError } from '@core/utils/api-error';
import { SupportNoticeComponent } from './support-notice.component';

describe('SupportNoticeComponent', () => {
  const code = '7f3c9a1e-1111-2222-3333-444455556666';
  let fixture: ComponentFixture<SupportNoticeComponent>;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [SupportNoticeComponent], providers: [provideNoopAnimations()] });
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
});
