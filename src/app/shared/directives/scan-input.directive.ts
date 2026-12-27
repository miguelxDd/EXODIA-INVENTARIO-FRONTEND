// Uso: <input pInputText scanInput (scanned)="onScan($event)" /> (también sobre un componente que envuelva un input).
// Sobre un contenedor (un formulario) añade scanEditableOnly: solo captura lo escrito en sus campos; fuera de ellos lo lee el lector global.
import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Directive, ElementRef, PLATFORM_ID, inject, input, output } from '@angular/core';
import { BarcodeScannerService } from '@core/services/barcode-scanner.service';
import { burstKey } from '@core/services/scan/scan-burst-detector';

type TextField = HTMLInputElement | HTMLTextAreaElement;

const isTextField = (target: EventTarget | null): target is TextField =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

@Directive({ selector: '[scanInput]' })
export class ScanInputDirective {
  readonly scanned = output<string>();
  readonly editableOnly = input(false, { alias: 'scanEditableOnly', transform: (value: unknown) => value !== false });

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
    const key = burstKey(event);
    if (key === null) {
      this.detector.reset();
      return;
    }
    const field = isTextField(event.target) ? event.target : null;
    if (this.editableOnly() && !field) {
      this.detector.reset();
      return;
    }
    if (this.detector.pending === 0 && field) this.valueBeforeBurst = field.value;
    const step = this.detector.push(key, event.timeStamp);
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
