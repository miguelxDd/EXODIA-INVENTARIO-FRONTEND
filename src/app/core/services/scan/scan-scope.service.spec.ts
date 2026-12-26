import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ScanScopeVerdict } from '@core/models';
import { ScanScope } from './scan-scope';
import { ScanScopeService } from './scan-scope.service';

const scopeReturning = (verdict: ScanScopeVerdict): ScanScope & { codes: string[] } => {
  const codes: string[] = [];
  return { codes, handle: code => { codes.push(code); return of(verdict); } };
};

describe('ScanScopeService', () => {
  let service: ScanScopeService;
  const verdictOf = (code: string): ScanScopeVerdict | undefined => {
    let verdict: ScanScopeVerdict | undefined;
    service.offer(code).subscribe(v => verdict = v);
    return verdict;
  };

  beforeEach(() => { service = TestBed.inject(ScanScopeService); });

  it('passes the reading through when no scope is open', () => {
    expect(verdictOf('A1')).toBe('pass');
  });

  it('gives the reading to the most recent scope only', () => {
    const first = scopeReturning('handled');
    const second = scopeReturning('handled');
    service.claim(first);
    service.claim(second);
    verdictOf('A1');
    expect(second.codes).toEqual(['A1']);
    expect(first.codes).toEqual([]);
  });

  it('returns to the previous scope when the latest one is released', () => {
    const first = scopeReturning('handled');
    service.claim(first);
    const releaseSecond = service.claim(scopeReturning('handled'));
    releaseSecond();
    verdictOf('A1');
    expect(first.codes).toEqual(['A1']);
  });

  it('lets the scope decide to pass a code it does not recognise', () => {
    service.claim(scopeReturning('pass'));
    expect(verdictOf('X')).toBe('pass');
  });

  it('treats a failing scope as handled so the user does not leave the document', () => {
    service.claim({ handle: () => throwError(() => new Error('boom')) });
    expect(verdictOf('X')).toBe('handled');
  });

  it('keeps a release idempotent', () => {
    const release = service.claim(scopeReturning('handled'));
    release();
    release();
    expect(service.active()).toBeFalse();
  });

  it('clears the previous feedback when a new reading arrives', () => {
    service.claim(scopeReturning('handled'));
    service.notify('warn', 'old');
    verdictOf('A1');
    expect(service.feedback()).toBeNull();
  });
});

describe('ScanScopeService.bind', () => {
  @Component({ selector: 'app-scoped', template: '' })
  class ScopedComponent {
    readonly open = signal(true);
    readonly codes: string[] = [];
    constructor() {
      TestBed.inject(ScanScopeService).bind({ handle: code => { this.codes.push(code); return of('handled'); } }, () => this.open());
    }
  }

  it('holds the scope while the owner is alive and active, and drops it afterwards', () => {
    const service = TestBed.inject(ScanScopeService);
    const fixture = TestBed.createComponent(ScopedComponent);
    fixture.detectChanges();
    expect(service.active()).toBeTrue();

    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    expect(service.active()).toBeFalse();

    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    expect(service.active()).toBeTrue();

    fixture.destroy();
    expect(service.active()).toBeFalse();
  });
});
