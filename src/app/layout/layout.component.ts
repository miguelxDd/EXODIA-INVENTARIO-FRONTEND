import { ChangeDetectionStrategy, Component, afterNextRender, DestroyRef, ElementRef, HostListener, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { MessageService } from 'primeng/api';
import { AvatarModule } from 'primeng/avatar';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DividerModule } from 'primeng/divider';
import { DrawerModule } from 'primeng/drawer';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PopoverModule } from 'primeng/popover';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { ToastModule } from 'primeng/toast';
import { ToolbarModule } from 'primeng/toolbar';
import { TooltipModule } from 'primeng/tooltip';
import {
  ACCOUNT_UI,
  APP_CONSTANTS,
  APP_NAVIGATION_ITEMS,
  APP_NAVIGATION_SECTIONS,
  NOTIFICACIONES_UI,
  SCAN_UI,
  SHELL_UI,
  type AppNavigationItem,
  type AppNavigationSection,
} from '@core/constants';
import { AppearanceService, BarcodeScannerService, ScanHandlerService, SessionService, SidebarStateService, ThemeService } from '@core/services';
import { ScanOutcome } from '@core/models';
import { ACCOUNT_PATH, isAccountUrl } from '@core/services/session.service';
import { BrowserIdentityService } from '@core/services/browser-identity.service';
import { BarcodeCameraDialogComponent } from '@shared/components/barcode-camera-dialog/barcode-camera-dialog.component';
import { BranchSelectorComponent } from './branch/branch-selector.component';
import { SidebarNavComponent } from './navigation/sidebar-nav.component';
import { NotificacionesBellComponent } from './notificaciones/notificaciones-bell.component';
import { TopNavComponent } from './navigation/top-nav.component';
import { isActiveRoute, toSectionViews } from './navigation/navigation.models';
import { SwitchCompanyDialogComponent } from './company/switch-company-dialog.component';
import { READ_ONLY_UI } from '@core/constants/tenant.constants';

// ── View models ──

type NavigationItemViewModel = AppNavigationItem & { readonly active: boolean };
type NavigationSectionViewModel = AppNavigationSection & { readonly items: readonly NavigationItemViewModel[] };

interface SearchableRecord {
  readonly id: string;
  readonly icon: string;
  readonly title: string;
  readonly subtitle: string;
  readonly section: string;
  readonly path: string;
}

const OFF_MENU_PAGES: Readonly<Record<string, string>> = {
  '/cuenta': ACCOUNT_UI.PROFILE_TITLE,
  '/cuenta/seguridad': ACCOUNT_UI.SECURITY_TITLE,
  '/cuenta/sesiones': ACCOUNT_UI.SESSIONS_TITLE,
  '/notificaciones': NOTIFICACIONES_UI.INBOX.TITLE,
  '/notificaciones/preferencias': NOTIFICACIONES_UI.PREFERENCES.TITLE,
};

// Same breakpoint as `.nav-toggle--drawer` in styles.scss.
const DESKTOP_MEDIA_QUERY = '(min-width: 993px)';

function dialogOpenerPt(dialogId: string, open: boolean) {
  return { root: { 'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-controls': open ? dialogId : null } };
}

@Component({
  selector: 'app-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    ReactiveFormsModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    AvatarModule,
    ButtonModule,
    DialogModule,
    DividerModule,
    DrawerModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    MessageModule,
    PopoverModule,
    SwitchCompanyDialogComponent,
    ToggleSwitchModule,
    ToastModule,
    ToolbarModule,
    BarcodeCameraDialogComponent,
    SidebarNavComponent,
    TopNavComponent,
    NotificacionesBellComponent,
    BranchSelectorComponent,
    TooltipModule,
  ],
  template: `
    <div class="app-shell" [class.app-shell--lateral]="lateral()" [class.app-shell--top]="!lateral()">
      <!-- ═══ NAVBAR ═══ -->
      <p-toolbar styleClass="shell-navbar">
        <ng-template #start>
          <div class="navbar-start">
            @if (!accountOnly()) {
              <p-button
                styleClass="nav-toggle nav-toggle--drawer"
                icon="pi pi-bars"
                [text]="true"
                [rounded]="true"
                severity="secondary"
                (onClick)="openNavigation()"
                [ariaLabel]="shellUi.MENU_BUTTON_ARIA"
                [pt]="drawerButtonPt()"
              />
            }
            @if (lateral() && !accountOnly()) {
              <p-button
                styleClass="nav-toggle nav-toggle--sidebar"
                icon="pi pi-bars"
                [text]="true"
                [rounded]="true"
                severity="secondary"
                (onClick)="sidebar.toggle()"
                [ariaLabel]="collapsed() ? shellUi.SIDEBAR_EXPAND : shellUi.SIDEBAR_COLLAPSE"
                [pt]="sidebarButtonPt()"
                [pTooltip]="collapsed() ? shellUi.SIDEBAR_EXPAND : shellUi.SIDEBAR_COLLAPSE"
                tooltipPosition="bottom"
              />
            }

            <a routerLink="/" class="navbar-brand">
              @if (appearance.logoUrl(); as logo) {
                <img class="navbar-logo" [src]="logo" [alt]="shellUi.COMPANY_LOGO_ALT(companyLabel())" />
              } @else {
                <p-avatar
                  icon="pi pi-th-large"
                  [style]="{ 'background-color': 'var(--p-primary-color)', color: 'var(--p-primary-contrast-color)' }"
                  shape="circle"
                  size="normal"
                />
              }
              <span class="navbar-brand-text">{{ brandName() }}</span>
            </a>
          </div>
        </ng-template>

        <ng-template #center>
          @if (!lateral()) {
            <app-top-nav class="navbar-topnav" [sections]="navSections()" />
          }
        </ng-template>

        <ng-template #end>
          <div class="navbar-end">
            @if (!accountOnly()) {
              <app-branch-selector (changed)="reloadPage()" />

              <button
                type="button"
                class="navbar-search-trigger"
                (click)="openSearch()"
                [attr.aria-label]="shellUi.GLOBAL_SEARCH_LABEL"
                aria-haspopup="dialog"
                [attr.aria-expanded]="searchVisible()"
                [attr.aria-controls]="searchVisible() ? searchPanelId : null"
              >
                <i class="pi pi-search navbar-search-trigger-icon" aria-hidden="true"></i>
                <span class="navbar-search-trigger-text">{{ shellUi.GLOBAL_SEARCH_PLACEHOLDER }}</span>
                <kbd class="navbar-search-trigger-kbd">Ctrl+K</kbd>
              </button>

              <p-button
                icon="pi pi-search"
                [text]="true"
                [rounded]="true"
                severity="secondary"
                (onClick)="openSearch()"
                [ariaLabel]="shellUi.SEARCH_BUTTON"
                [pt]="searchButtonPt()"
                styleClass="navbar-search-mobile"
              />

              <p-button
                icon="pi pi-qrcode"
                [text]="true"
                [rounded]="true"
                severity="secondary"
                (onClick)="cameraVisible.set(true)"
                [loading]="scanHandler.resolving()"
                [pTooltip]="scanUi.OPEN_BUTTON"
                tooltipPosition="bottom"
                [ariaLabel]="scanHandler.resolving() ? scanUi.BUSY_BUTTON : scanUi.OPEN_BUTTON"
                [pt]="cameraButtonPt()"
              />

              <app-notificaciones-bell />

              <span class="navbar-divider navbar-divider--end"></span>
            }

            <p-button
              [icon]="isDark() ? 'pi pi-sun' : 'pi pi-moon'"
              [text]="true"
              [rounded]="true"
              severity="secondary"
              (onClick)="theme.toggle()"
              [pTooltip]="shellUi.THEME_ARIA_LABEL"
              tooltipPosition="bottom"
              [ariaLabel]="shellUi.THEME_ARIA_LABEL"
            />

            @if (companyCount() > 1 && !accountOnly()) {
              <p-button
                styleClass="navbar-switch-company"
                [outlined]="true"
                severity="secondary"
                size="small"
                (onClick)="switchVisible.set(true)"
                [pTooltip]="shellUi.SWITCH_COMPANY_ARIA"
                tooltipPosition="bottom"
                [ariaLabel]="shellUi.SWITCH_COMPANY_ARIA"
                [pt]="switchButtonPt()"
              >
                <i class="pi pi-building" aria-hidden="true"></i>
                <span class="navbar-company-name">{{ companyLabel() }}</span>
                <i class="pi pi-chevron-down navbar-company-chevron" aria-hidden="true"></i>
              </p-button>
            }

            <button
              type="button"
              class="navbar-account"
              aria-haspopup="dialog"
              [attr.aria-label]="shellUi.ACCOUNT_ARIA"
              [attr.aria-expanded]="accountOpen()"
              [attr.aria-controls]="accountOpen() ? accountPanelId : null"
              (click)="userPopover.toggle($event)"
              [pTooltip]="shellUi.ACCOUNT_ARIA"
              tooltipPosition="bottom"
            >
              <p-avatar
                [label]="auth.initials()"
                shape="circle"
                size="normal"
                aria-hidden="true"
                [style]="{ 'background-color': 'var(--p-primary-color)', color: 'var(--p-primary-contrast-color)', 'font-size': '0.75rem', 'font-weight': '700' }"
              />
            </button>
          </div>
        </ng-template>
      </p-toolbar>

      <!-- ═══ SEARCH DIALOG ═══ -->
      <p-dialog
        [id]="searchPanelId"
        [visible]="searchVisible()"
        (visibleChange)="searchVisible.set($event)"
        [modal]="true"
        [draggable]="false"
        [resizable]="false"
        [showHeader]="false"
        [dismissableMask]="true"
        position="top"
        [style]="{ width: 'min(40rem, 94vw)', 'margin-top': '6rem' }"
        styleClass="search-dialog"
        [pt]="searchDialogPt"
        (onShow)="onSearchDialogShow()"
        (onHide)="onSearchDialogHide()"
      >
        <div class="search-overlay">
          <div class="search-overlay-input">
            <i class="pi pi-search search-overlay-input-icon" aria-hidden="true"></i>
            <input
              #globalSearchInput
              type="text"
              class="search-overlay-field"
              [formControl]="globalSearchControl"
              [placeholder]="shellUi.GLOBAL_SEARCH_PLACEHOLDER"
              [attr.aria-label]="shellUi.GLOBAL_SEARCH_LABEL"
              autocomplete="off"
              (keydown.escape)="closeSearch()"
            />
            @if (globalSearchValue().length) {
              <p-button
                icon="pi pi-times"
                [text]="true"
                [rounded]="true"
                severity="secondary"
                size="small"
                (onClick)="globalSearchControl.reset()"
                [ariaLabel]="shellUi.SEARCH_CLEAR"
              />
            }
          </div>

          @if (globalSearchValue().length) {
            <div class="search-overlay-results">
              @if (globalSearchResults().length) {
                <small class="search-overlay-count">
                  {{ shellUi.SEARCH_COUNT(globalSearchResults().length) }}
                </small>

                @for (group of groupedSearchResults(); track group.type) {
                  <div class="search-results-group">
                    <span class="search-results-group-label">{{ group.label }}</span>
                    @for (result of group.items; track result.id) {
                      <a
                        class="search-result-item"
                        [routerLink]="result.path"
                        (click)="closeSearch()"
                      >
                        <span class="search-result-item-icon">
                          <i [class]="result.icon"></i>
                        </span>
                        <div class="search-result-item-text">
                          <span class="search-result-item-title">{{ result.title }}</span>
                          <small class="search-result-item-subtitle">{{ result.subtitle }}</small>
                        </div>
                        <small class="search-result-item-section">{{ result.section }}</small>
                      </a>
                    }
                  </div>
                }
              } @else {
                <div class="search-overlay-empty">
                  <i class="pi pi-search search-overlay-empty-icon"></i>
                  <p>{{ shellUi.GLOBAL_SEARCH_EMPTY(globalSearchValue()) }}</p>
                  <small>{{ shellUi.GLOBAL_SEARCH_EMPTY_HINT }}</small>
                </div>
              }
            </div>
          } @else {
            <div class="search-overlay-hints">
              <small class="search-overlay-hints-title">{{ shellUi.GLOBAL_SEARCH_HINTS }}</small>
              <div class="search-overlay-hint-chips">
                @for (item of quickLinks(); track item.id) {
                  <a class="search-hint-chip" [routerLink]="item.path" (click)="closeSearch()">{{ item.label }}</a>
                }
              </div>
            </div>
          }
        </div>
      </p-dialog>

      <!-- ═══ USER MENU POPOVER ═══ -->
      <p-popover #userPopover [ariaLabel]="shellUi.ACCOUNT_ARIA" [style]="{ width: 'min(18rem, 88vw)' }" (onShow)="accountOpen.set(true)" (onHide)="accountOpen.set(false)">
        <div class="user-panel" [id]="accountPanelId">
          <div class="user-panel-header">
            <p-avatar
              [label]="auth.initials()"
              shape="circle"
              size="large"
              [style]="{ 'background-color': 'var(--p-primary-color)', color: 'var(--p-primary-contrast-color)', 'font-size': '0.9rem', 'font-weight': '700' }"
            />
            <div class="user-panel-info">
              <strong>{{ auth.username() }}</strong>
              <small>{{ companyLabel() }}</small>
              <span class="user-panel-role">{{ auth.can('accesos.usuario.asignar_permisos') ? shellUi.ROLE_ADMIN : shellUi.ROLE_USER }}</span>
            </div>
          </div>

          <p-divider />

          <div class="user-panel-menu">
            @if (!accountOnly()) {
              @if (auth.can('configuracion.empresa.consultar')) {
                <a class="user-panel-item" routerLink="/administracion/empresa" (click)="userPopover.hide()">
                  <i class="pi pi-building" aria-hidden="true"></i>
                  <span>{{ shellUi.ACCOUNT_COMPANY }}</span>
                </a>
              }
              <a class="user-panel-item" routerLink="/notificaciones/preferencias" (click)="userPopover.hide()">
                <i class="pi pi-bell" aria-hidden="true"></i>
                <span>{{ shellUi.ACCOUNT_NOTICES }}</span>
              </a>
            }
            <a class="user-panel-item" routerLink="/cuenta" (click)="userPopover.hide()">
              <i class="pi pi-user" aria-hidden="true"></i>
              <span>{{ shellUi.ACCOUNT_PROFILE }}</span>
            </a>
            @if (companyCount() > 1) {
              <button class="user-panel-item" type="button" (click)="userPopover.hide(); switchVisible.set(true)">
                <i class="pi pi-sync" aria-hidden="true"></i>
                <span>{{ shellUi.ACCOUNT_SWITCH }}</span>
              </button>
            }
          </div>

          <p-divider />

          <div class="user-panel-menu">
            <button class="user-panel-item user-panel-item--danger" type="button" (click)="auth.logout()">
              <i class="pi pi-sign-out" aria-hidden="true"></i>
              <span>{{ shellUi.ACCOUNT_LOGOUT }}</span>
            </button>
          </div>
        </div>
      </p-popover>

      <app-barcode-camera-dialog [id]="cameraDialogId" [(visible)]="cameraVisible" (detected)="scanHandler.handle($event)" />
      <p-toast key="scan" position="bottom-right" />

      <app-switch-company-dialog [id]="switchDialogId" [(visible)]="switchVisible" />

      <!-- ═══ DRAWER / SIDEBAR ═══ -->
      <p-drawer
        [id]="navigationDrawerId"
        position="left"
        [visible]="drawerVisible()"
        (visibleChange)="drawerVisible.set($event)"
        [style]="{ width: 'min(26rem, 92vw)' }"
        [showCloseIcon]="false"
      >
        <ng-template #header>
          <div class="drawer-header">
            <div class="drawer-header-brand">
              <p-avatar
                icon="pi pi-th-large"
                [style]="{ 'background-color': 'var(--p-primary-color)', color: 'var(--p-primary-contrast-color)' }"
                shape="circle"
                size="large"
              />
              <div class="drawer-header-info">
                <span class="drawer-header-title">{{ appName }}</span>
                <small class="drawer-header-subtitle">{{ shellUi.MENU_HELPER }}</small>
              </div>
            </div>
            <p-button
              icon="pi pi-times"
              [text]="true"
              [rounded]="true"
              severity="secondary"
              (onClick)="closeNavigation()"
              [ariaLabel]="shellUi.MENU_CLOSE"
            />
          </div>
        </ng-template>

        <div class="drawer-body">
          <div class="drawer-search">
            <p-iconfield iconPosition="left" class="search-field">
              <p-inputicon class="pi pi-search" />
              <input
                pInputText
                [formControl]="drawerSearchControl"
                [placeholder]="shellUi.SEARCH_PLACEHOLDER"
                [attr.aria-label]="shellUi.SEARCH_ARIA_LABEL"
              />
            </p-iconfield>
            <small class="drawer-search-status">{{ drawerSearchStatusLabel() }}</small>
          </div>

          @if (filteredSections().length) {
            <nav class="drawer-nav" [attr.aria-label]="shellUi.MENU_TITLE">
              @for (section of filteredSections(); track section.id) {
                <div class="drawer-section" [attr.aria-label]="section.label">
                  <span class="drawer-section-title">{{ section.label }}</span>

                  @for (item of section.items; track item.path) {
                    <a
                      class="drawer-nav-item"
                      [class.active]="item.active"
                      [routerLink]="item.path"
                      routerLinkActive="active"
                      [attr.aria-current]="item.active ? 'page' : null"
                      (click)="closeNavigation()"
                    >
                      <span class="drawer-nav-item-icon">
                        <i [class]="item.icon"></i>
                      </span>
                      <div class="drawer-nav-item-text">
                        <span class="drawer-nav-item-label">{{ item.label }}</span>
                        <small class="drawer-nav-item-desc">{{ item.description }}</small>
                      </div>
                      @if (item.active) {
                        <i class="pi pi-chevron-right drawer-nav-item-arrow"></i>
                      }
                    </a>
                  }
                </div>
              }
            </nav>
          } @else {
            <p-message severity="info" [text]="shellUi.SEARCH_EMPTY" />
          }
        </div>

        <ng-template #footer>
          <div class="drawer-footer">
            <label class="drawer-theme-toggle" for="drawer-theme-mode">
              <i [class]="isDark() ? 'pi pi-moon' : 'pi pi-sun'" class="drawer-theme-icon"></i>
              <span>{{ themeLabel() }}</span>
              <p-toggleswitch
                inputId="drawer-theme-mode"
                [formControl]="themeControl"
                [ariaLabel]="shellUi.THEME_ARIA_LABEL"
              ></p-toggleswitch>
            </label>
          </div>
        </ng-template>
      </p-drawer>

      <div class="shell-body">
        @if (lateral() && !accountOnly()) {
          <aside class="shell-sidebar" [id]="sidebarId" [class.shell-sidebar--collapsed]="collapsed()">
            <app-sidebar-nav [sections]="navSections()" [collapsed]="collapsed()" />
          </aside>
        }
        <div class="shell-content">
          <!-- ═══ BREADCRUMB BAR ═══ -->
          <div class="shell-breadcrumb">
            <div class="breadcrumb-inner">
              @if (!accountOnly()) {
                <a routerLink="/inicio" class="breadcrumb-icon" [attr.aria-label]="shellUi.HOME_LABEL"><i class="pi pi-home" aria-hidden="true"></i></a>
              }
              @if (activeSectionLabel()) {
                <span class="breadcrumb-separator" aria-hidden="true">/</span>
                <span class="breadcrumb-section">{{ activeSectionLabel() }}</span>
              }
              @if (!accountOnly()) {
                <span class="breadcrumb-separator" aria-hidden="true">/</span>
              }
              <strong class="breadcrumb-current">{{ currentPageLabel() }}</strong>
            </div>
          </div>

          <!-- ═══ MAIN CONTENT ═══ -->
          <main class="shell-main">
            @if (readOnlyNotice(); as readOnly) {
              <p-message severity="warn" role="status" icon="pi pi-lock" styleClass="grace-banner">{{ readOnly }}</p-message>
            }
            @if (accountOnly()) {
              <p-message severity="info" role="status" styleClass="grace-banner">{{ shellUi.NO_PERMISSIONS }}</p-message>
            }
            @if (graceNotice(); as grace) {
              <p-message severity="warn" role="status" styleClass="grace-banner">
                {{ grace }} <a class="grace-link" routerLink="/cuenta/seguridad">{{ accountUi.GRACE_LINK }}</a>
              </p-message>
            }
            @if (pageAlive()) {
            <router-outlet />
          }
          </main>

          <!-- ═══ FOOTER ═══ -->
          <footer class="shell-footer">
            <div class="footer-inner">
              <div class="footer-brand">
                <i class="pi pi-th-large footer-brand-icon" aria-hidden="true"></i>
                <strong>{{ appName }}</strong>
              </div>
              <span class="footer-service">@if (activeSectionLabel()) {{{ activeSectionLabel() }} &mdash; }{{ currentPageLabel() }}</span>
              <small class="footer-copy">&copy; {{ currentYear }} Exodia. Todos los derechos reservados.</small>
            </div>
          </footer>
        </div>
      </div>
    </div>
  `,
})
export class LayoutComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly identity = inject(BrowserIdentityService);
  readonly theme = inject(ThemeService);
  readonly appearance = inject(AppearanceService);
  readonly sidebar = inject(SidebarStateService);
  readonly auth = inject(SessionService);
  readonly scanHandler = inject(ScanHandlerService);
  private readonly scanner = inject(BarcodeScannerService);
  private readonly messages = inject(MessageService);
  readonly scanUi = SCAN_UI;
  readonly cameraVisible = signal(false);

  private readonly globalSearchInput = viewChild<ElementRef<HTMLInputElement>>('globalSearchInput');

  readonly appName = APP_CONSTANTS.APP_NAME;
  readonly navigationDrawerId = 'app-navigation-drawer';
  readonly sidebarId = 'app-sidebar';
  readonly searchPanelId = 'app-search-dialog';
  readonly accountPanelId = 'app-account-panel';
  readonly cameraDialogId = 'app-camera-dialog';
  readonly switchDialogId = 'app-switch-company-dialog';
  readonly shellUi = SHELL_UI;
  readonly searchDialogPt = { root: { 'aria-label': SHELL_UI.GLOBAL_SEARCH_LABEL, 'aria-labelledby': null } };
  readonly currentYear = new Date().getFullYear();

  // ── Drawer state ──
  readonly pageAlive = signal(true);
  readonly drawerVisible = signal(false);
  readonly drawerSearchControl = new FormControl('', { nonNullable: true });

  // ── Search dialog state ──
  readonly searchVisible = signal(false);
  readonly globalSearchControl = new FormControl('', { nonNullable: true });

  readonly accountOpen = signal(false);

  // p-button does not forward ARIA attributes to its inner button, so they go through passthrough.
  readonly drawerButtonPt = computed(() =>
    ({ root: { 'aria-controls': this.navigationDrawerId, 'aria-expanded': this.drawerVisible() } }));
  readonly sidebarButtonPt = computed(() =>
    ({ root: { 'aria-controls': this.sidebarId, 'aria-expanded': !this.collapsed() } }));
  readonly searchButtonPt = computed(() => dialogOpenerPt(this.searchPanelId, this.searchVisible()));
  readonly cameraButtonPt = computed(() => dialogOpenerPt(this.cameraDialogId, this.cameraVisible()));
  readonly switchButtonPt = computed(() => dialogOpenerPt(this.switchDialogId, this.switchVisible()));

  // ── Theme ──
  readonly isDark = this.theme.isDark;
  readonly themeLabel = computed(() => (this.isDark() ? SHELL_UI.THEME_DARK : SHELL_UI.THEME_LIGHT));
  readonly themeControl = new FormControl(this.theme.isDark(), { nonNullable: true });

  // ── Current URL ──
  readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  // ── Drawer search (navigation only) ──
  private readonly drawerSearchValue = toSignal(
    this.drawerSearchControl.valueChanges.pipe(
      startWith(this.drawerSearchControl.value),
      map(v => v.trim()),
    ),
    { initialValue: '' },
  );
  private readonly drawerSearchQuery = computed(() => this.drawerSearchValue().toLowerCase());

  // ── Global search (content) ──
  readonly globalSearchValue = toSignal(
    this.globalSearchControl.valueChanges.pipe(
      startWith(this.globalSearchControl.value),
      map(v => v.trim()),
    ),
    { initialValue: '' },
  );
  private readonly globalQuery = computed(() => this.globalSearchValue().toLowerCase());

  readonly globalSearchResults = computed<readonly SearchableRecord[]>(() => {
    const query = this.globalQuery();
    if (!query) return [];
    return this.allowedSections().flatMap(section => section.items
      .filter(item => this.matchesSearch(item, query))
      .map(item => ({
        id: item.id,
        icon: item.icon,
        title: item.label,
        subtitle: item.description,
        section: section.label,
        path: item.path,
      })));
  });

  readonly groupedSearchResults = computed(() => {
    const results = this.globalSearchResults();
    return [...new Set(results.map(r => r.section))].map(section => ({
      type: section,
      label: section,
      items: results.filter(r => r.section === section),
    }));
  });

  readonly quickLinks = computed(() => this.allowedItems().slice(0, 6));
  readonly companyLabel = computed(() => this.auth.companyName() || this.shellUi.COMPANY_FALLBACK);
  readonly switchVisible = signal(false);
  readonly companyCount = signal(0);
  readonly accountUi = ACCOUNT_UI;
  readonly readOnlyNotice = computed(() => {
    if (!this.auth.readOnly()) return '';
    const state = this.auth.companyState();
    if (state === 'SUSPENDIDA') return READ_ONLY_UI.SUSPENDED;
    return state === 'BAJA' ? READ_ONLY_UI.CLOSED : READ_ONLY_UI.GENERIC;
  });
  readonly graceNotice = computed(() => {
    const until = this.auth.mfaRequirement()?.graciaHasta;
    if (!until) return '';
    return ACCOUNT_UI.GRACE_BANNER(new Date(until).toLocaleDateString('es-SV', { day: 'numeric', month: 'long' }));
  });

  // ── Active navigation ──
  private readonly allowedSections = computed(() =>
    APP_NAVIGATION_SECTIONS
      .map(section => ({ ...section, items: section.items.filter(item => this.auth.canOpen(item)) }))
      .filter(section => section.items.length > 0),
  );
  private readonly allowedItems = computed(() => this.allowedSections().flatMap(section => section.items));
  readonly totalModuleCount = computed(() => this.allowedItems().length);
  // The route says which option it belongs to; the path prefix covers routes that do not.
  readonly activeItem = computed(() => {
    const url = this.currentUrl();
    const navId = this.routeNavId();
    return this.allowedItems().find(item => item.id === navId)
      ?? this.allowedItems().find(item => isActiveRoute(item.path, url));
  });
  readonly currentPageLabel = computed(
    () => this.activeItem()?.label ?? OFF_MENU_PAGES[this.currentUrl().split('?')[0]] ?? this.shellUi.HOME_LABEL,
  );
  readonly activeSectionLabel = computed(() => {
    const activeId = this.activeItem()?.id;
    return this.allowedSections().find(s => s.items.some(i => i.id === activeId))?.label ?? '';
  });

  readonly navSections = computed(() => toSectionViews(this.allowedSections(), this.activeItem()?.path ?? this.currentUrl()));
  readonly accountOnly = this.auth.accountOnly;
  readonly lateral = computed(() => this.appearance.navigation() === 'LATERAL');
  readonly collapsed = this.sidebar.collapsed;
  readonly brandName = computed(() => this.auth.companyName() || this.appName);

  readonly filteredSections = computed<readonly NavigationSectionViewModel[]>(() => {
    const currentUrl = this.activeItem()?.path ?? this.currentUrl();
    const query = this.drawerSearchQuery();

    return this.allowedSections().map(section => ({
      ...section,
      items: section.items
        .filter(item => !query || this.matchesSearch(item, query))
        .map(item => ({
          ...item,
          active: isActiveRoute(item.path, currentUrl),
        })),
    })).filter(section => section.items.length > 0);
  });

  private readonly drawerFilteredCount = computed(() =>
    this.filteredSections().reduce((total, section) => total + section.items.length, 0),
  );
  readonly drawerSearchStatusLabel = computed(() =>
    this.drawerSearchValue().length > 0
      ? this.shellUi.SEARCH_RESULT_LABEL(this.drawerFilteredCount(), this.drawerSearchValue())
      : this.shellUi.MODULE_COUNT_LABEL(this.totalModuleCount()),
  );

  private countCompanies(): void {
    this.auth.companies().then(list => this.companyCount.set(list.length), () => this.companyCount.set(0));
  }

  constructor() {
    effect(() => {
      if (this.auth.permissionsRevision()) untracked(() => this.leaveForbiddenPage());
    });
    // Another company starts the page over, so nothing of the former one stays on screen.
    let shownCompany = this.auth.companyId();
    effect(() => {
      const company = this.auth.companyId();
      if (company === undefined || company === shownCompany) return;
      const former = shownCompany;
      shownCompany = company;
      untracked(() => {
        if (former === undefined) return;
        this.reloadPage();
        this.countCompanies();
      });
    });
    afterNextRender(() => {
      this.countCompanies();
      const desktop = window.matchMedia(DESKTOP_MEDIA_QUERY);
      const closeDrawerOnDesktop = (event: MediaQueryListEvent) => {
        if (event.matches) this.drawerVisible.set(false);
      };
      desktop.addEventListener('change', closeDrawerOnDesktop);
      this.destroyRef.onDestroy(() => desktop.removeEventListener('change', closeDrawerOnDesktop));
    });

    effect(() => {
      this.themeControl.setValue(this.theme.isDark(), { emitEvent: false });
    });

    effect(() => {
      this.currentUrl();
      this.drawerVisible.set(false);
      this.searchVisible.set(false);
    });

    effect(() => {
      const label = this.currentPageLabel();
      untracked(() => this.identity.page.set(label));
    });

    this.scanner.reads$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(code => {
      if (!this.accountOnly()) this.scanHandler.handle(code);
    });
    this.scanHandler.outcomes$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(outcome => this.notifyScan(outcome));

    this.themeControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(dark => this.theme.setMode(dark ? 'dark' : 'light'));
  }

  private routeNavId(): string | undefined {
    let route = this.router.routerState?.snapshot.root;
    let navId: string | undefined;
    for (; route; route = route.firstChild!) {
      navId = route.data?.['navId'] ?? navId;
    }
    return navId;
  }

  private leaveForbiddenPage(): void {
    const item = APP_NAVIGATION_ITEMS.find(candidate => isActiveRoute(candidate.path, this.router.url));
    const forbidden = this.accountOnly() ? !isAccountUrl(this.router.url) : !!item && !this.auth.canOpen(item);
    if (!forbidden) return;
    this.messages.add({ key: 'scan', severity: 'warn', summary: SHELL_UI.PERMISSIONS_CHANGED, life: 8000 });
    void this.router.navigateByUrl(this.accountOnly() ? ACCOUNT_PATH : '/inicio');
  }

  @HostListener('document:keydown.control.k', ['$event'])
  onSearchShortcut(event: Event): void {
    event.preventDefault();
    if (!this.accountOnly()) this.openSearch();
  }

  /** Rebuilds the current page so it reads its data with the new branch. */
  reloadPage(): void {
    this.pageAlive.set(false);
    setTimeout(() => this.pageAlive.set(true));
  }

  openNavigation(): void {
    this.drawerVisible.set(true);
  }

  closeNavigation(): void {
    this.drawerVisible.set(false);
  }

  openSearch(): void {
    this.searchVisible.set(true);
  }

  closeSearch(): void {
    this.searchVisible.set(false);
  }

  onSearchDialogShow(): void {
    this.globalSearchControl.reset();
    setTimeout(() => this.globalSearchInput()?.nativeElement.focus(), 100);
  }

  onSearchDialogHide(): void {
    this.globalSearchControl.reset();
  }

  private notifyScan(outcome: ScanOutcome): void {
    if (outcome.status === 'not-found') {
      this.messages.add({ key: 'scan', severity: 'info', summary: SCAN_UI.NOT_RECOGNIZED_SUMMARY, detail: SCAN_UI.NOT_RECOGNIZED(outcome.code), life: 5000 });
    } else if (outcome.status === 'failed') {
      this.messages.add({ key: 'scan', severity: 'warn', summary: SCAN_UI.FAILED_SUMMARY, detail: outcome.message ?? SCAN_UI.FAILED(outcome.code), life: 6000 });
    }
  }

  private matchesSearch(item: AppNavigationItem, query: string): boolean {
    const searchableContent = [item.label, item.description, item.featureKey, ...item.keywords].join(' ').toLowerCase();
    return searchableContent.includes(query);
  }
}
