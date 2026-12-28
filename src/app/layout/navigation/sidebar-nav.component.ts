import { ChangeDetectionStrategy, Component, computed, effect, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PopoverModule } from 'primeng/popover';
import type { Popover } from 'primeng/popover';
import { TooltipModule } from 'primeng/tooltip';
import { SHELL_UI } from '@core/constants';
import { NavFlyoutComponent } from './nav-flyout.component';
import type { NavSectionView } from './navigation.models';

@Component({
  selector: 'app-sidebar-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, PopoverModule, TooltipModule, NavFlyoutComponent],
  host: { '(keydown)': 'onKeydown($event)' },
  template: `
    <nav class="sidebar" [class.sidebar--collapsed]="collapsed()" [attr.aria-label]="ui.SIDEBAR_ARIA">
      @for (section of sections(); track section.id) {
        <div class="sidebar-section">
          <button
            type="button"
            class="sidebar-trigger"
            data-nav-focus
            [class.sidebar-trigger--active]="section.active"
            [attr.aria-expanded]="collapsed() ? flyoutExpandedId() === section.id : isOpen(section.id)"
            [attr.aria-controls]="controlledId(section.id)"
            [attr.aria-haspopup]="collapsed() ? 'dialog' : null"
            [attr.aria-label]="collapsed() ? section.label : null"
            [pTooltip]="collapsed() ? section.label : ''"
            tooltipPosition="right"
            (click)="onTrigger(section, $event)"
          >
            <i [class]="section.icon" class="sidebar-icon" aria-hidden="true"></i>
            @if (!collapsed()) {
              <span class="sidebar-label">{{ section.label }}</span>
              <i class="pi pi-chevron-down sidebar-chevron" [class.sidebar-chevron--open]="isOpen(section.id)" aria-hidden="true"></i>
            }
          </button>

          @if (!collapsed() && isOpen(section.id)) {
            <ul class="sidebar-items" [id]="panelId(section.id)">
              @for (item of section.items; track item.path) {
                <li>
                  <a
                    class="sidebar-link"
                    data-nav-focus
                    [class.active]="item.active"
                    [routerLink]="item.path"
                    [attr.aria-current]="item.active ? 'page' : null"
                  >
                    <i [class]="item.icon" aria-hidden="true"></i>
                    <span class="truncate">{{ item.label }}</span>
                  </a>
                </li>
              }
            </ul>
          }
        </div>
      }
    </nav>

    <p-popover #flyout [ariaLabel]="ui.SIDEBAR_ARIA" (onShow)="flyoutOpen.set(true)" (onHide)="flyoutOpen.set(false)">
      <app-nav-flyout [id]="flyoutId" [sections]="flyoutSections()" (navigated)="flyout.hide()" />
    </p-popover>
  `,
  styles: `
    :host { display: block; }
    .sidebar { display: flex; flex-direction: column; gap: 0.25rem; padding: 0.75rem 0.5rem; }
    .sidebar-trigger {
      display: flex; align-items: center; gap: 0.7rem; width: 100%; padding: 0.6rem 0.75rem;
      border: 0; border-radius: var(--p-border-radius-md); background: transparent; cursor: pointer;
      color: var(--p-text-color); font-weight: 600; font-size: 0.875rem; text-align: left;
    }
    .sidebar-trigger:hover { background: var(--p-content-hover-background); }
    .sidebar-trigger:focus-visible, .sidebar-link:focus-visible { outline: 2px solid var(--p-primary-400); outline-offset: -2px; }
    .sidebar-trigger--active .sidebar-icon { color: var(--p-primary-color); }
    .sidebar-icon { width: 1.25rem; text-align: center; font-size: 1.05rem; flex: none; }
    .sidebar-label { flex: 1; min-width: 0; }
    .sidebar-chevron { font-size: 0.7rem; color: var(--p-text-muted-color); transition: transform 0.2s ease; }
    .sidebar-chevron--open { transform: rotate(180deg); }
    .sidebar-items { list-style: none; margin: 0.15rem 0 0.4rem 1.2rem; padding: 0 0 0 0.6rem; border-left: 1px solid var(--panel-border); display: flex; flex-direction: column; gap: 0.1rem; }
    .sidebar-link {
      display: flex; align-items: center; gap: 0.6rem; padding: 0.45rem 0.65rem; border-radius: var(--p-border-radius-md);
      color: var(--p-text-muted-color); text-decoration: none; font-size: 0.85rem;
    }
    .sidebar-link:hover { background: var(--p-content-hover-background); color: var(--p-text-color); }
    .sidebar-link.active { background: var(--p-highlight-background); color: var(--p-highlight-color); font-weight: 600; }
    .sidebar--collapsed { align-items: center; }
    .sidebar--collapsed .sidebar-section { width: 100%; }
    .sidebar--collapsed .sidebar-trigger { justify-content: center; padding: 0.65rem 0; }
    .sidebar--collapsed .sidebar-trigger--active { background: var(--p-highlight-background); }
    .truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class SidebarNavComponent {
  readonly sections = input.required<readonly NavSectionView[]>();
  readonly collapsed = input(false);
  readonly ui = SHELL_UI;

  private readonly opened = signal<ReadonlySet<string>>(new Set());
  private readonly flyout = viewChild.required<Popover>('flyout');
  private readonly flyoutSectionId = signal<string | null>(null);
  readonly flyoutSections = computed(() => this.sections().filter(s => s.id === this.flyoutSectionId()));
  readonly flyoutId = 'app-sidebar-flyout';
  readonly flyoutOpen = signal(false);
  readonly flyoutExpandedId = computed(() => (this.flyoutOpen() ? this.flyoutSectionId() : null));

  constructor() {
    effect(() => {
      const active = this.sections().find(section => section.active);
      if (active && !this.opened().has(active.id)) this.opened.update(set => new Set(set).add(active.id));
    });
  }

  isOpen(id: string): boolean {
    return this.opened().has(id);
  }

  panelId(id: string): string {
    return `sidebar-panel-${id}`;
  }

  controlledId(id: string): string | null {
    if (this.collapsed()) return this.flyoutExpandedId() === id ? this.flyoutId : null;
    return this.isOpen(id) ? this.panelId(id) : null;
  }

  onTrigger(section: NavSectionView, event: Event): void {
    if (this.collapsed()) {
      this.flyoutSectionId.set(section.id);
      this.flyout().toggle(event);
      return;
    }
    this.opened.update(set => {
      const next = new Set(set);
      if (!next.delete(section.id)) next.add(section.id);
      return next;
    });
  }

  onKeydown(event: KeyboardEvent): void {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const home = event.key === 'Home' ? 0 : event.key === 'End' ? -1 : null;
    if (!step && home === null) return;
    const nodes = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-nav-focus]'));
    const index = nodes.indexOf(event.target as HTMLElement);
    if (index < 0) return;
    event.preventDefault();
    const target = home === null ? index + step : home;
    nodes.at(target >= nodes.length ? 0 : target)?.focus();
  }
}
