import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SCAN_BURST } from '@core/constants';
import { ScanBurstDetector, burstKey } from './scan/scan-burst-detector';
import { isEditableTarget } from './scan/editable-target';

// HID laser scanners type the code as a burst of fast keys ended by Enter or Tab.
@Injectable({ providedIn: 'root' })
export class BarcodeScannerService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  // Reads made outside any editable field. The listener lives only while someone is subscribed.
  readonly reads$ = new Observable<string>(subscriber => {
    if (!this.browser) return undefined;
    const detector = this.createDetector();
    const onKeydown = (event: KeyboardEvent): void => {
      const key = burstKey(event);
      if (key === null || isEditableTarget(event.target)) {
        detector.reset();
        return;
      }
      const step = detector.push(key, event.timeStamp);
      if (step.consume) event.preventDefault();
      if (step.code) subscriber.next(step.code);
    };
    this.document.addEventListener('keydown', onKeydown, true);
    return () => this.document.removeEventListener('keydown', onKeydown, true);
  });

  createDetector(): ScanBurstDetector {
    return new ScanBurstDetector({
      maxIntervalMs: SCAN_BURST.MAX_INTERVAL_MS,
      minLength: SCAN_BURST.MIN_LENGTH,
      confirmAfter: SCAN_BURST.CONFIRM_AFTER,
    });
  }
}
