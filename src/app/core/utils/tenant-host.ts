import { environment } from '@env/environment';

// Same rules as the server: 3 to 40 letters, digits or hyphens, not at the ends.
export const SUBDOMAIN_PATTERN = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
export const RESERVED_SUBDOMAINS: readonly string[] = ['www', 'api', 'admin', 'app', 'localhost', 'exodia'];

const LOCAL_DOMAIN = 'localhost';

/** The company named by the host: `acme.localhost` or `acme.<appDomain>`; null on the bare address. */
export function tenantSubdomain(hostname: string, domain: string = environment.appDomain): string | null {
  const host = hostname.toLowerCase();
  for (const base of [LOCAL_DOMAIN, domain.toLowerCase()]) {
    if (!host.endsWith(`.${base}`)) continue;
    const label = host.slice(0, -(base.length + 1));
    return SUBDOMAIN_PATTERN.test(label) && !RESERVED_SUBDOMAINS.includes(label) ? label : null;
  }
  return null;
}

/** Address of a company's sign-in, as seen from the page in `location`. */
export function tenantUrl(
  subdomain: string,
  location: Pick<Location, 'protocol' | 'hostname' | 'port'>,
  domain: string = environment.appDomain,
): string {
  const local = location.hostname === LOCAL_DOMAIN || location.hostname.endsWith(`.${LOCAL_DOMAIN}`)
    || location.hostname === '127.0.0.1';
  const port = location.port ? `:${location.port}` : '';
  return `${location.protocol}//${subdomain}.${local ? LOCAL_DOMAIN : domain}${port}`;
}
