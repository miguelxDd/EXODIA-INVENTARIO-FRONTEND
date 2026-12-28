import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal, viewChild,
} from '@angular/core';
import { PopoverModule } from 'primeng/popover';
import type { Popover } from 'primeng/popover';
import { SHELL_UI } from '@core/constants';
import { NavFlyoutComponent } from './nav-flyout.component';
import type { NavSectionView } from './navigation.models';

const MORE_RESERVE_PX = 96;

@Component({
  selector: 'app-top-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PopoverModule, NavFlyoutComponent],
  template: `
    <nav class="topnav" #bar [attr.aria-label]="ui.MAIN_NAV_ARIA">
      @for (section of visibleSections(); track section.id) {
        <button
          type="button"
          class="topnav-trigger"
          [class.topnav-trigger--active]="section.active"
          aria-haspopup="dialog"
          [attr.aria-expanded]="expandedKey() === section.id"
          [attr.aria-controls]="expandedKey() === section.id ? flyoutId : null"
          (click)="open(section.id, $event)"
        >
          <i [class]="section.icon" aria-hidden="true"></i>
          <span>{{ section.label }}</span>
          <i class="pi pi-chevron-down topnav-chevron" aria-hidden="true"></i>
        </button>
      }
      @if (overflowSections().length) {
        <button
          type="button"
          class="topnav-trigger"
          [class.topnav-trigger--active]="overflowActive()"
          aria-haspopup="dialog"
          [attr.aria-expanded]="expandedKey() === 'more'"
          [attr.aria-controls]="expandedKey() === 'more' ? flyoutId : null"
          [attr.aria-label]="ui.MORE_ARIA"
          (click)="open('more', $event)"
        >
          <i class="pi pi-ellipsis-h" aria-hidden="true"></i>
          <span>{{ ui.MORE_LABEL }}</span>
        </button>
      }
    </nav>

    <div class="topnav-measure" aria-hidden="true" #measure>
      @for (section of sections(); track section.id) {
        <span class="topnav-trigger" [attr.data-id]="section.id">
          <i [class]="section.icon"></i><span>{{ section.label }}</span><i class="pi pi-chevron-down topnav-chevron"></i>
        </span>
      }
    </div>

    <p-popover #flyout [ariaLabel]="ui.MAIN_NAV_ARIA" (onShow)="flyoutOpen.set(true)" (onHide)="flyoutOpen.set(false)">
      <app-nav-flyout [id]="flyoutId" [sections]="flyoutSections()" (navigated)="flyout.hide()" />
    </p-popover>
  `,
  styles: `
    :host { display: block; flex: 1 1 0; min-width: 0; position: relative; }
    .topnav { display: flex; flex-wrap: nowrap; align-items: center; gap: 0.15rem; overflow: hidden; }
    .topnav-trigger {
      display: inline-flex; align-items: center; gap: 0.45rem; padding: 0.45rem 0.75rem; border: 0;
      border-radius: var(--p-border-radius-md); background: transparent; color: var(--p-text-color);
      font-size: 0.85rem; font-weight: 600; white-space: nowrap; cursor: pointer; flex: none;
    }
    button.topnav-trigger:hover { background: var(--p-content-hover-background); }
    button.topnav-trigger:focus-visible { outline: 2px solid var(--p-primary-400); outline-offset: 1px; }
    .topnav-trigger--active { color: var(--p-primary-color); background: var(--p-highlight-background); }
    .topnav-chevron { font-size: 0.65rem; color: var(--p-text-muted-color); }
    .topnav-measure { position: absolute; visibility: hidden; pointer-events: none; height: 0; overflow: hidden; display: flex; gap: 0.15rem; white-space: nowrap; }
  `,
})
export class TopNavComponent {
  readonly sections = input.required<readonly NavSectionView[]>();
  readonly ui = SHELL_UI;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly measure = viewChild.required<ElementRef<HTMLElement>>('measure');
  private readonly flyout = viewChild.required<Popover>('flyout');
  private readonly width = signal(Number.POSITIVE_INFINITY);
  private readonly widths = signal<Readonly<Record<string, number>>>({});
  private readonly flyoutKey = signal<string | null>(null);
  readonly flyoutId = 'app-top-nav-flyout';
  readonly flyoutOpen = signal(false);
  readonly expandedKey = computed(() => (this.flyoutOpen() ? this.flyoutKey() : null));

  private readonly visibleCount = computed(() => {
    const sections = this.sections();
    const widths = this.widths();
    const total = sections.reduce((sum, s) => sum + (widths[s.id] ?? 0), 0);
    if (total <= this.width()) return sections.length;
    let used = MORE_RESERVE_PX;
    let count = 0;
    for (const section of sections) {
      used += widths[section.id] ?? 0;
      if (used > this.width()) break;
      count++;
    }
    return count;
  });
  readonly visibleSections = computed(() => this.sections().slice(0, this.visibleCount()));
  readonly overflowSections = computed(() => this.sections().slice(this.visibleCount()));
  readonly overflowActive = computed(() => this.overflowSections().some(s => s.active));
  readonly flyoutSections = computed(() => {
    const key = this.flyoutKey();
    return key === 'more' ? this.overflowSections() : this.sections().filter(s => s.id === key);
  });

  constructor() {
    afterNextRender(() => {
      this.readWidths();
      const observer = new ResizeObserver(() => {
        this.readWidths();
        this.width.set(this.host.nativeElement.clientWidth);
      });
      observer.observe(this.host.nativeElement);
      observer.observe(this.measure().nativeElement);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  open(key: string, event: Event): void {
    this.flyoutKey.set(key);
    this.flyout().toggle(event);
  }

  private readWidths(): void {
    const nodes = Array.from(this.measure().nativeElement.querySelectorAll<HTMLElement>('[data-id]'));
    this.widths.set(Object.fromEntries(nodes.map(node => [node.dataset['id'] ?? '', node.offsetWidth + 3])));
  }
}
