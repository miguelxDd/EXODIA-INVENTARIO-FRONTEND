// Uso: <app-barcode-camera-dialog [(visible)]="open" (detected)="onCode($event)" />. Emite el texto leído y se cierra.
import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, output, model, signal, viewChild } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SCAN_UI } from '@core/constants';
import { CameraScanEngine, createCameraScanEngine } from './camera-scan-engine';

type CameraState = 'idle' | 'starting' | 'scanning' | 'denied' | 'no-camera' | 'insecure' | 'busy' | 'error';

const FAILURES: Readonly<Record<Exclude<CameraState, 'idle' | 'starting' | 'scanning'>, { title: string; body: string }>> = {
  denied: { title: SCAN_UI.DENIED_TITLE, body: SCAN_UI.DENIED_BODY },
  'no-camera': { title: SCAN_UI.NO_CAMERA_TITLE, body: SCAN_UI.NO_CAMERA_BODY },
  insecure: { title: SCAN_UI.INSECURE_TITLE, body: SCAN_UI.INSECURE_BODY },
  busy: { title: SCAN_UI.BUSY_TITLE, body: SCAN_UI.BUSY_BODY },
  error: { title: SCAN_UI.ERROR_TITLE, body: SCAN_UI.ERROR_BODY },
};

function failureState(error: unknown): CameraState {
  switch ((error as { name?: string } | null)?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'no-camera';
    case 'NotReadableError':
    case 'AbortError':
      return 'busy';
    default:
      return 'error';
  }
}

@Component({
  selector: 'app-barcode-camera-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, DialogModule, MessageModule, ProgressSpinnerModule],
  template: `
    <p-dialog
      [header]="ui.DIALOG_TITLE"
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      (onShow)="start()"
      (onHide)="release()"
      [modal]="true"
      [draggable]="false"
      [style]="{ width: 'min(32rem, 94vw)' }"
    >
      <div class="camera">
        <div class="camera-frame" [class.camera-frame--hidden]="state() !== 'scanning'">
          <video #video class="camera-video" muted playsinline [attr.aria-label]="ui.VIDEO_ARIA"></video>
        </div>

        @switch (state()) {
          @case ('starting') {
            <div class="loading-center" role="status">
              <p-progressSpinner strokeWidth="3" ariaLabel="{{ ui.STARTING }}" />
              <span>{{ ui.STARTING }}</span>
            </div>
          }
          @case ('scanning') {
            <p class="camera-hint" role="status">{{ ui.DIALOG_HINT }}</p>
          }
          @default {
            @if (failure(); as f) {
              <p-message severity="warn" role="alert">
                <div class="camera-failure">
                  <strong>{{ f.title }}</strong>
                  <span>{{ f.body }}</span>
                </div>
              </p-message>
            }
          }
        }

        <div class="camera-actions">
          @if (canSwitch()) {
            <p-button icon="pi pi-sync" [label]="ui.SWITCH_CAMERA" severity="secondary" [outlined]="true" (onClick)="switchCamera()" />
          }
          @if (failure()) {
            <p-button icon="pi pi-refresh" [label]="ui.RETRY" (onClick)="start()" />
          }
        </div>
      </div>
    </p-dialog>
  `,
  styles: [`
    .camera { display: flex; flex-direction: column; gap: 1rem; }
    .camera-frame { border-radius: var(--p-border-radius-md, 8px); overflow: hidden; background: var(--p-content-hover-background); aspect-ratio: 4 / 3; border: 2px dashed var(--p-primary-color); }
    .camera-frame--hidden { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
    .camera-video { width: 100%; height: 100%; object-fit: cover; display: block; }
    .camera-hint { margin: 0; text-align: center; color: var(--p-text-muted-color); }
    .camera-failure { display: flex; flex-direction: column; gap: 0.25rem; }
    .camera-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: flex-end; }
  `],
})
export class BarcodeCameraDialogComponent implements OnDestroy {
  readonly visible = model(false);
  readonly detected = output<string>();

  readonly ui = SCAN_UI;
  readonly state = signal<CameraState>('idle');
  private readonly devices = signal<readonly MediaDeviceInfo[]>([]);
  private readonly currentDeviceId = signal<string | null>(null);
  readonly canSwitch = computed(() => this.state() === 'scanning' && this.devices().length > 1);
  readonly failure = computed(() => {
    const state = this.state();
    return state in FAILURES ? FAILURES[state as keyof typeof FAILURES] : null;
  });

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private stream: MediaStream | null = null;
  private engine: CameraScanEngine | null = null;
  private attempt = 0;

  async start(deviceId: string | null = null): Promise<void> {
    this.release();
    const attempt = ++this.attempt;
    this.state.set('starting');
    const media = globalThis.navigator?.mediaDevices;
    if (!media?.getUserMedia) {
      this.state.set('insecure');
      return;
    }
    try {
      const stream = await media.getUserMedia({
        video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } },
      });
      if (attempt !== this.attempt) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.stream = stream;
      this.currentDeviceId.set(stream.getVideoTracks()[0]?.getSettings().deviceId ?? deviceId);
      this.devices.set((await media.enumerateDevices()).filter(device => device.kind === 'videoinput'));
      const video = this.video()?.nativeElement;
      if (!video || attempt !== this.attempt) return;
      video.srcObject = stream;
      await video.play();
      const engine = createCameraScanEngine();
      this.engine = engine;
      await engine.start(stream, video, code => this.onCode(code));
      if (attempt === this.attempt) this.state.set('scanning');
    } catch (error) {
      if (attempt !== this.attempt) return;
      this.releaseResources();
      this.state.set(failureState(error));
    }
  }

  switchCamera(): void {
    const devices = this.devices();
    if (devices.length < 2) return;
    const index = devices.findIndex(device => device.deviceId === this.currentDeviceId());
    void this.start(devices[(index + 1) % devices.length].deviceId);
  }

  release(): void {
    this.attempt++;
    this.releaseResources();
    this.state.set('idle');
  }

  ngOnDestroy(): void {
    this.attempt++;
    this.releaseResources();
  }

  private onCode(code: string): void {
    this.releaseResources();
    this.detected.emit(code);
    this.visible.set(false);
  }

  private releaseResources(): void {
    this.engine?.stop();
    this.engine = null;
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    const video = this.video()?.nativeElement;
    if (video) video.srcObject = null;
  }
}
