import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, output,
  signal, viewChild,
} from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { MAP_UI } from '@core/constants/map.constants';
import { GeoPoint, toGeoPoint } from '@core/utils/geo';
import { MapEngine, MapHandle } from './map-engine';

@Component({
  selector: 'app-location-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, SkeletonModule],
  template: `
    <div class="frame" [class.frame--hidden]="status() === 'failed'">
      <div #canvas class="location-map" role="region" [attr.aria-label]="label()"></div>
      @if (status() === 'loading') {
        <p-skeleton width="100%" height="100%" [attr.aria-label]="ui.LOADING" />
      }
    </div>
    @if (status() === 'failed') {
      <div class="notice">
        <p-message severity="warn" [text]="ui.ENGINE_FAILED" />
        <p-button type="button" [label]="ui.RETRY" icon="pi pi-refresh" [text]="true" (onClick)="load()" />
      </div>
    } @else if (tilesFailed()) {
      <p-message severity="warn" [text]="ui.TILES_FAILED" />
    }
  `,
  styles: [`
    :host { display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; }
    .frame { position: relative; isolation: isolate; height: var(--map-height, 18rem); }
    .frame--hidden { display: none; }
    .location-map { height: 100%; border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); }
    p-skeleton { position: absolute; inset: 0; }
    .notice { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  `],
})
export class LocationMapComponent {
  readonly ui = MAP_UI;
  private readonly engine = inject(MapEngine);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');

  readonly latitude = input<number | null>(null);
  readonly longitude = input<number | null>(null);
  readonly editable = input(false);
  readonly label = input.required<string>();
  readonly picked = output<GeoPoint>();

  readonly status = signal<'loading' | 'ready' | 'failed'>('loading');
  readonly tilesFailed = signal(false);
  private readonly handle = signal<MapHandle | null>(null);
  private readonly point = computed(() => toGeoPoint(this.latitude(), this.longitude()));

  constructor() {
    let observer: ResizeObserver | undefined;
    afterNextRender(() => {
      // Inside a dialog the container gets its size after the opening animation.
      observer = new ResizeObserver(() => this.handle()?.resize());
      observer.observe(this.canvas().nativeElement);
      void this.load();
    });
    effect(() => this.handle()?.show(this.point()));
    this.destroyRef.onDestroy(() => {
      observer?.disconnect();
      this.handle()?.destroy();
    });
  }

  center(): GeoPoint | null {
    return this.handle()?.center() ?? null;
  }

  async load(): Promise<void> {
    this.status.set('loading');
    try {
      const handle = await this.engine.create(this.canvas().nativeElement, {
        editable: this.editable(),
        onPick: point => this.picked.emit(point),
        onTiles: ok => this.tilesFailed.set(!ok),
      });
      if (this.destroyRef.destroyed) return handle.destroy();
      this.handle.set(handle);
      this.status.set('ready');
    } catch {
      this.status.set('failed');
    }
  }
}
