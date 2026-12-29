import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { ScanDestination } from '@core/models';
import { ScanResolutionService } from './scan-resolution.service';
import { ScanResolver } from './scan/scan-resolver';
import { SCAN_RESOLVERS } from './scan/scan-resolvers.provider';
import { DteCodeResolver, extractGenerationCode } from './scan/document-code.resolvers';
import { SessionService } from './session.service';

const GENERATION_CODE = '3F2504E0-4F89-41D3-9A0C-0305E82C3301';

function resolver(available: boolean, result: () => Observable<ScanDestination | null>): jasmine.SpyObj<ScanResolver> {
  const spy = jasmine.createSpyObj<ScanResolver>('ScanResolver', ['isAvailable', 'resolve']);
  spy.isAvailable.and.returnValue(available);
  spy.resolve.and.callFake(result);
  return spy;
}

const destination = (label: string): ScanDestination => ({ commands: ['/x'], label });

describe('ScanResolutionService', () => {
  function service(...resolvers: ScanResolver[]): ScanResolutionService {
    TestBed.configureTestingModule({
      providers: resolvers.map(useValue => ({ provide: SCAN_RESOLVERS, useValue, multi: true })),
    });
    return TestBed.inject(ScanResolutionService);
  }

  it('returns the first strategy that recognises the code and stops there', done => {
    const first = resolver(true, () => of(null));
    const second = resolver(true, () => of(destination('second')));
    const third = resolver(true, () => of(destination('third')));
    service(first, second, third).resolve(' MART-16 ').subscribe(outcome => {
      expect(outcome).toEqual({ status: 'resolved', code: 'MART-16', destination: destination('second') });
      expect(third.resolve).not.toHaveBeenCalled();
      done();
    });
  });

  it('skips strategies whose module the session lacks', done => {
    const denied = resolver(false, () => of(destination('denied')));
    const open = resolver(true, () => of(null));
    service(denied, open).resolve('X-1').subscribe(outcome => {
      expect(denied.resolve).not.toHaveBeenCalled();
      expect(outcome.status).toBe('not-found');
      done();
    });
  });

  it('treats 404 as unknown and moves on to the next strategy', done => {
    const missing = resolver(true, () => throwError(() => ({ status: 404 })));
    const catalog = resolver(true, () => of(destination('product')));
    service(missing, catalog).resolve('MART-16').subscribe(outcome => {
      expect(outcome.status).toBe('resolved');
      done();
    });
  });

  it('reports not-found when every strategy answers 404 or null', done => {
    service(resolver(true, () => throwError(() => new HttpErrorResponse({ status: 404 }))), resolver(true, () => of(null)))
      .resolve('???').subscribe(outcome => {
        expect(outcome).toEqual({ status: 'not-found', code: '???' });
        done();
      });
  });

  it('reports failure when a lookup breaks and nobody else recognises the code', done => {
    service(resolver(true, () => throwError(() => ({ status: 503 }))), resolver(true, () => of(null)))
      .resolve('MART-16').subscribe(outcome => {
        expect(outcome).toEqual({ status: 'failed', code: 'MART-16' });
        done();
      });
  });

  it('still resolves when an earlier lookup failed but a later one succeeds', done => {
    service(resolver(true, () => throwError(() => ({ status: 503 }))), resolver(true, () => of(destination('ok'))))
      .resolve('MART-16').subscribe(outcome => {
        expect(outcome.status).toBe('resolved');
        done();
      });
  });
});

describe('extractGenerationCode', () => {
  it('accepts a bare UUID and normalises case', () => {
    expect(extractGenerationCode(GENERATION_CODE.toLowerCase())).toBe(GENERATION_CODE);
  });

  it('reads codGen from the MH query URL', () => {
    const url = `https://admin.factura.gob.sv/consultaPublica?ambiente=00&codGen=${GENERATION_CODE}&fechaEmi=2026-12-01`;
    expect(extractGenerationCode(url)).toBe(GENERATION_CODE);
  });

  it('rejects anything else', () => {
    expect(extractGenerationCode('MART-16')).toBeNull();
    expect(extractGenerationCode('https://example.com/?codGen=nope')).toBeNull();
  });
});

describe('DteCodeResolver', () => {
  it('opens the document detail only when the session can search documents', done => {
    const session = { can: (permission: string) => permission === 'facturacion.dte.listar' };
    TestBed.configureTestingModule({ providers: [{ provide: SessionService, useValue: session }] });
    const dte = TestBed.inject(DteCodeResolver);
    expect(dte.isAvailable()).toBeTrue();
    dte.resolve(`https://x.test/?codGen=${GENERATION_CODE}`).subscribe(result => {
      expect(result?.commands).toEqual(['/facturacion', 'documentos']);
      expect(result?.queryParams).toEqual({ codigo: GENERATION_CODE });
      done();
    });
  });
});
