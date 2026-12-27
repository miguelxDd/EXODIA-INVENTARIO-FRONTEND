import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject, of } from 'rxjs';
import { ScanOutcome, ScanScopeVerdict } from '@core/models';
import { ScanHandlerService } from './scan-handler.service';
import { ScanResolutionService } from './scan-resolution.service';
import { ScanScopeService } from './scan/scan-scope.service';
import { SessionService } from './session.service';

describe('ScanHandlerService', () => {
  const resolved: ScanOutcome = {
    status: 'resolved', code: 'OC-000001',
    destination: { commands: ['/compras', 'ordenes'], queryParams: { numero: 'OC-000001' }, label: 'Orden' },
  };
  let router: jasmine.SpyObj<Router>;
  let resolution: jasmine.SpyObj<ScanResolutionService>;
  let scopes: ScanScopeService;
  let handler: ScanHandlerService;

  beforeEach(() => {
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    resolution = jasmine.createSpyObj<ScanResolutionService>('ScanResolutionService', ['resolve']);
    resolution.resolve.and.returnValue(of(resolved));
    TestBed.configureTestingModule({ providers: [
      { provide: Router, useValue: router },
      { provide: ScanResolutionService, useValue: resolution },
      { provide: SessionService, useValue: { isForeignCompany: (em: string | null) => em === 'OTRA', companyName: () => 'Demo' } },
    ] });
    scopes = TestBed.inject(ScanScopeService);
    handler = TestBed.inject(ScanHandlerService);
  });

  it('navigates as before when no scope is open', () => {
    handler.handle('OC-000001');
    expect(resolution.resolve).toHaveBeenCalledWith('OC-000001');
    expect(router.navigate).toHaveBeenCalledWith(['/compras', 'ordenes'], { queryParams: { numero: 'OC-000001' } });
  });

  it('reads the code inside a label link', () => {
    handler.handle('https://erp.ejemplo.test/e/UB-0001?em=DEMO');
    expect(resolution.resolve).toHaveBeenCalledWith('UB-0001');
  });

  it('sends the link of another company to its own page without resolving it', () => {
    handler.handle('https://erp.ejemplo.test/e/UB-0001?em=OTRA');
    expect(router.navigate).toHaveBeenCalledWith(['/e', 'UB-0001'], { queryParams: { em: 'OTRA' } });
    expect(resolution.resolve).not.toHaveBeenCalled();
  });

  it('keeps the reading inside the open document', () => {
    const received: string[] = [];
    scopes.claim({ handle: code => { received.push(code); return of('handled'); } });
    handler.handle('4006381333931');
    expect(received).toEqual(['4006381333931']);
    expect(resolution.resolve).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('falls back to the global resolution when the scope passes the code', () => {
    scopes.claim({ handle: () => of('pass') });
    handler.handle('OC-000001');
    expect(router.navigate).toHaveBeenCalled();
  });

  it('handles readings in order even when the first lookup is slow', () => {
    const slow = new Subject<ScanScopeVerdict>();
    const order: string[] = [];
    scopes.claim({ handle: code => { order.push(code); return code === 'A' ? slow : of('handled'); } });
    handler.handle('A');
    handler.handle('B');
    expect(order).toEqual(['A']);
    slow.next('handled');
    slow.complete();
    expect(order).toEqual(['A', 'B']);
  });

  it('reports resolving only while a reading is pending', () => {
    const slow = new Subject<ScanScopeVerdict>();
    scopes.claim({ handle: () => slow });
    handler.handle('A');
    expect(handler.resolving()).toBeTrue();
    slow.next('handled');
    slow.complete();
    expect(handler.resolving()).toBeFalse();
  });

  it('ignores blank readings', () => {
    handler.handle('   ');
    expect(resolution.resolve).not.toHaveBeenCalled();
  });
});
