import { tenantSubdomain, tenantUrl } from './tenant-host';

describe('tenant host', () => {
  it('should read the subdomain of the company from local and production hosts', () => {
    expect(tenantSubdomain('empresa1.localhost', 'exodia.test')).toBe('empresa1');
    expect(tenantSubdomain('Acme-SV.exodia.test', 'exodia.test')).toBe('acme-sv');
  });

  it('should ignore bare, reserved, nested and foreign hosts', () => {
    for (const host of ['localhost', '127.0.0.1', 'exodia.test', 'www.exodia.test', 'a.b.localhost', 'acme.other.com', '-x.localhost']) {
      expect(tenantSubdomain(host, 'exodia.test')).withContext(host).toBeNull();
    }
  });

  it('should build the address of a company next to the current one', () => {
    expect(tenantUrl('acme', { protocol: 'http:', hostname: 'localhost', port: '4200' }, 'exodia.test'))
      .toBe('http://acme.localhost:4200');
    expect(tenantUrl('acme', { protocol: 'https:', hostname: 'erp.exodia.test', port: '' }, 'exodia.test'))
      .toBe('https://acme.exodia.test');
  });
});
