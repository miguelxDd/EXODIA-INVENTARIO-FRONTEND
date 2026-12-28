import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { PrimeNG, providePrimeNG } from 'primeng/config';
import { DialogModule } from 'primeng/dialog';
import { PRIMENG_PASS_THROUGH, PRIMENG_TRANSLATION } from './primeng.constants';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogModule],
  template: '<p-dialog header="Prueba" [visible]="true" />',
})
class DialogHostComponent {}

describe('PrimeNG texts', () => {
  it('should translate every text PrimeNG ships in English', () => {
    const defaults = TestBed.inject(PrimeNG).translation;

    expect(Object.keys(PRIMENG_TRANSLATION)).toEqual(jasmine.arrayContaining(Object.keys(defaults)));
    expect(Object.keys(PRIMENG_TRANSLATION.aria!)).toEqual(jasmine.arrayContaining(Object.keys(defaults['aria']!)));
  });

  it('should write dates as day/month/year with weeks starting on Monday', () => {
    expect(PRIMENG_TRANSLATION.dateFormat).toBe('dd/mm/yy');
    expect(PRIMENG_TRANSLATION.firstDayOfWeek).toBe(1);
  });

  it('should name the close button of the dialogs', async () => {
    TestBed.configureTestingModule({ providers: [provideNoopAnimations(), providePrimeNG({ pt: PRIMENG_PASS_THROUGH })] });
    const fixture = TestBed.createComponent(DialogHostComponent);
    fixture.autoDetectChanges();
    await new Promise(resolve => setTimeout(resolve, 200));

    expect(document.querySelector('.p-dialog-close-button')?.getAttribute('aria-label')).toBe('Cerrar');
    fixture.destroy();
  });
});
