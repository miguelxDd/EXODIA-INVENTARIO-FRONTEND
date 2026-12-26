// Uso: <input pInputText scanInput (scanned)="onScan($event)" /> (también sobre un componente que envuelva un input).
import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Directive, ElementRef, PLATFORM_ID, inject, output } from '@angular/core';
import { BarcodeScannerService } from '@core/services/barcode-scanner.service';

type TextField = HTMLInputElement | HTMLTextAreaElement;

const isTextField = (target: EventTarget | null): target is TextField =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

@Directive({ selector: '[scanInput]' })
export class ScanInputDirective {
  readonly scanned = output<string>();

  private readonly detector = inject(BarcodeScannerService).createDetector();
  private valueBeforeBurst = '';

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // Capture phase: a confirmed burst is stopped before the wrapped component reacts to it.
    const onKeydown = (event: KeyboardEvent): void => this.onKeydown(event);
    host.addEventListener('keydown', onKeydown, true);
    inject(DestroyRef).onDestroy(() => host.removeEventListener('keydown', onKeydown, true));
  }

  private onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) {
      this.detector.reset();
      return;
    }
    const field = isTextField(event.target) ? event.target : null;
    if (this.detector.pending === 0 && field) this.valueBeforeBurst = field.value;
    const step = this.detector.push(event.key, event.timeStamp);
    if (step.consume) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (!step.code) return;
    if (field && field.value !== this.valueBeforeBurst) {
      field.value = this.valueBeforeBurst;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    this.scanned.emit(step.code);
  }
}
