export interface CameraScanEngine {
  start(stream: MediaStream, video: HTMLVideoElement, onCode: (code: string) => void): Promise<void>;
  stop(): void;
}

interface DetectedBarcode { rawValue: string }
interface NativeBarcodeDetector { detect(source: CanvasImageSource): Promise<DetectedBarcode[]> }
type NativeBarcodeDetectorCtor = new () => NativeBarcodeDetector;

const POLL_MS = 200;

function nativeDetectorCtor(): NativeBarcodeDetectorCtor | null {
  return (globalThis as { BarcodeDetector?: NativeBarcodeDetectorCtor }).BarcodeDetector ?? null;
}

class NativeDetectorEngine implements CameraScanEngine {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private active = false;

  constructor(private readonly detector: NativeBarcodeDetector) {}

  async start(_stream: MediaStream, video: HTMLVideoElement, onCode: (code: string) => void): Promise<void> {
    this.active = true;
    const tick = async (): Promise<void> => {
      if (!this.active) return;
      try {
        const [first] = video.readyState >= 2 ? await this.detector.detect(video) : [];
        if (first?.rawValue && this.active) {
          onCode(first.rawValue);
          return;
        }
      } catch {
        // A failed frame is skipped; the next tick tries again.
      }
      if (this.active) this.timer = setTimeout(() => void tick(), POLL_MS);
    };
    void tick();
  }

  stop(): void {
    this.active = false;
    clearTimeout(this.timer);
  }
}

class ZxingEngine implements CameraScanEngine {
  private controls: { stop(): void } | null = null;
  private stopped = false;

  async start(stream: MediaStream, video: HTMLVideoElement, onCode: (code: string) => void): Promise<void> {
    this.stopped = false;
    const [{ BrowserMultiFormatReader }, { DecodeHintType }] = await Promise.all([
      import('@zxing/browser'), import('@zxing/library'),
    ]);
    // Keeps the FNC1 separators of GS1 codes, which zxing drops otherwise.
    const hints = new Map([[DecodeHintType.ASSUME_GS1, true]]);
    if (this.stopped) return;
    const controls = await new BrowserMultiFormatReader(hints).decodeFromStream(stream, video, result => {
      if (result && !this.stopped) onCode(result.getText());
    });
    if (this.stopped) controls.stop(); else this.controls = controls;
  }

  stop(): void {
    this.stopped = true;
    this.controls?.stop();
    this.controls = null;
  }
}

// Prefers the browser's BarcodeDetector; the zxing fallback is only downloaded when it is needed.
export function createCameraScanEngine(): CameraScanEngine {
  const Detector = nativeDetectorCtor();
  return Detector ? new NativeDetectorEngine(new Detector()) : new ZxingEngine();
}
