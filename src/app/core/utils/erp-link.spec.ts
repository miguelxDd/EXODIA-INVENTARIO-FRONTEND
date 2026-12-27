import { parseErpLink, safeReturnUrl } from './erp-link';

describe('parseErpLink', () => {
  it('takes the code and the company out of a label link', () => {
    expect(parseErpLink('https://erp.ejemplo.test/e/UB%2F1?em=ACME')).toEqual({ code: 'UB/1', companyCode: 'ACME' });
    expect(parseErpLink('http://localhost:4200/app/e/UB-0001')).toEqual({ code: 'UB-0001', companyCode: null });
  });

  it('leaves any other reading alone', () => {
    for (const text of ['UB-0001', '(01)07501234567893', 'https://erp.ejemplo.test/consulta?codGen=1', 'ftp://x/e/1']) {
      expect(parseErpLink(text)).withContext(text).toBeNull();
    }
  });
});

describe('safeReturnUrl', () => {
  it('accepts internal paths', () => {
    expect(safeReturnUrl('/e/UB-0001?em=ACME')).toBe('/e/UB-0001?em=ACME');
  });

  it('rejects anything that could leave the application or loop on the login', () => {
    for (const url of [null, '', 'https://evil.test', '//evil.test/e/1', '/\\evil.test', 'javascript:alert(1)', '/\t/evil', '/login?volver=/e/1']) {
      expect(safeReturnUrl(url)).withContext(String(url)).toBeNull();
    }
  });
});
