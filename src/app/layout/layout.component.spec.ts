import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { APP_NAVIGATION_ITEMS } from '@core/constants/navigation.constants';
import { of } from 'rxjs';
import { SHELL_UI } from '@core/constants';
import { READ_ONLY_UI } from '@core/constants/tenant.constants';
import { AvisosService, NotificacionService, SessionService } from '@core/services';
import { LayoutComponent } from './layout.component';

describe('LayoutComponent', () => {
  let fixture: ComponentFixture<LayoutComponent>;
  const permissionsRevision = signal(0);
  const allowed = signal(true);
  const accountOnly = signal(false);
  const readOnly = signal(false);
  let memberships = 2;

  const root = () => fixture.nativeElement as HTMLElement;
  const button = (label: string) => root().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 200));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    permissionsRevision.set(0);
    allowed.set(true);
    accountOnly.set(false);
    readOnly.set(false);
    memberships = 2;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'interna/:id', data: { navId: APP_NAVIGATION_ITEMS[0].id }, children: [] }]), provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(),
        { provide: NotificacionService, useValue: {} },
        { provide: AvisosService, useValue: {
          unread: signal(0), revision: signal(0), lastTitle: signal(''), markAll: () => of(undefined), connect: () => undefined, disconnect: () => undefined,
        } },
        { provide: SessionService, useValue: {
          username: signal('admin'), initials: signal('AD'), companyName: signal('Empresa de prueba'), companyId: signal(undefined), branchId: signal(null), scope: signal(null),
          restricted: signal(false), readOnly, companyState: signal('SUSPENDIDA'), mfaRequirement: signal(null), mfaPending: signal(false),
          sessionKey: signal(null), closing: signal(false),
          permissionsRevision, accountOnly,
          can: () => true, canOpen: () => allowed(), companies: () => Promise.resolve([{ id: 1 }, { id: 2 }].slice(0, memberships)), logout: () => undefined,
        } },
      ],
    });
    fixture = TestBed.createComponent(LayoutComponent);
    fixture.autoDetectChanges();
    await settle();
  });

  it('should keep a notice on screen while the company only allows reading', async () => {
    expect(root().textContent).not.toContain(READ_ONLY_UI.SUSPENDED);

    readOnly.set(true);
    await settle();

    expect(root().querySelector('.shell-main')!.textContent).toContain(READ_ONLY_UI.SUSPENDED);
  });

  it('should give every button of the navigation bar an accessible name', () => {
    const buttons = Array.from(root().querySelectorAll<HTMLButtonElement>('.shell-navbar button'));

    expect(buttons.length).toBeGreaterThan(5);
    for (const item of buttons) {
      expect((item.getAttribute('aria-label') || item.textContent || '').trim()).withContext(item.outerHTML).not.toBe('');
    }
  });

  it('should name the icon buttons on the button itself', () => {
    for (const label of [SHELL_UI.MENU_BUTTON_ARIA, SHELL_UI.SIDEBAR_COLLAPSE, SHELL_UI.THEME_ARIA_LABEL,
      SHELL_UI.SWITCH_COMPANY_ARIA, SHELL_UI.ACCOUNT_ARIA]) {
      expect(button(label)).withContext(label).not.toBeNull();
    }
  });

  it('should tell which regions the menu buttons control and whether they are open', () => {
    const drawer = button(SHELL_UI.MENU_BUTTON_ARIA);
    const sidebar = button(SHELL_UI.SIDEBAR_COLLAPSE);

    expect(drawer.getAttribute('aria-controls')).toBe('app-navigation-drawer');
    expect(drawer.getAttribute('aria-expanded')).toBe('false');
    expect(sidebar.getAttribute('aria-expanded')).toBe('true');
    expect(root().querySelector(`#${sidebar.getAttribute('aria-controls')}`)).not.toBeNull();
  });

  it('should mark the account menu as expanded only while it is open', async () => {
    const account = button(SHELL_UI.ACCOUNT_ARIA);
    expect(account.getAttribute('aria-expanded')).toBe('false');
    expect(account.getAttribute('aria-controls')).toBeNull();

    account.click();
    await settle();

    expect(account.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(account.getAttribute('aria-controls')!);
    expect(panel?.closest('[role="dialog"]')?.getAttribute('aria-label')).toBe(SHELL_UI.ACCOUNT_ARIA);
  });

  it('should offer only its own account options to an account without permissions', async () => {
    accountOnly.set(true);
    allowed.set(false);
    await settle();

    expect(root().querySelector('[role="status"]')?.textContent).toContain(SHELL_UI.NO_PERMISSIONS);
    for (const label of [SHELL_UI.MENU_BUTTON_ARIA, SHELL_UI.SEARCH_BUTTON, SHELL_UI.GLOBAL_SEARCH_LABEL, SHELL_UI.SWITCH_COMPANY_ARIA]) {
      expect(button(label)).withContext(label).toBeNull();
    }
    expect(root().querySelector('app-sidebar-nav, app-top-nav, app-notificaciones-bell, app-branch-selector')).toBeNull();

    button(SHELL_UI.ACCOUNT_ARIA).click();
    await settle();
    const entries = Array.from(document.querySelectorAll('.user-panel-item'), item => item.textContent!.trim());
    expect(entries).toEqual([SHELL_UI.ACCOUNT_PROFILE, SHELL_UI.ACCOUNT_SWITCH, SHELL_UI.ACCOUNT_LOGOUT]);
  });

  it('should not offer another company to an account without permissions that has only one', async () => {
    memberships = 1;
    accountOnly.set(true);
    fixture = TestBed.createComponent(LayoutComponent);
    fixture.autoDetectChanges();
    await settle();

    button(SHELL_UI.ACCOUNT_ARIA).click();
    await settle();
    const entries = Array.from(document.querySelectorAll('.user-panel-item'), item => item.textContent!.trim());
    expect(entries).toEqual([SHELL_UI.ACCOUNT_PROFILE, SHELL_UI.ACCOUNT_LOGOUT]);
  });

  it('should leave a page the changed permissions no longer open', async () => {
    const router = TestBed.inject(Router);
    spyOnProperty(router, 'url').and.returnValue('/inventario/stock');
    const leave = spyOn(router, 'navigateByUrl').and.resolveTo(true);

    permissionsRevision.set(1);
    await settle();
    expect(leave).not.toHaveBeenCalled();

    allowed.set(false);
    permissionsRevision.set(2);
    await settle();
    expect(leave).toHaveBeenCalledOnceWith('/inicio');
    expect(document.body.textContent).toContain(SHELL_UI.PERMISSIONS_CHANGED);
  });

  it('should name the option a screen outside its path belongs to', async () => {
    await TestBed.inject(Router).navigateByUrl('/interna/7');
    await settle();

    expect(fixture.componentInstance.currentPageLabel()).toBe(APP_NAVIGATION_ITEMS[0].label);
    expect(fixture.componentInstance.activeSectionLabel()).not.toBe('');
  });
});
