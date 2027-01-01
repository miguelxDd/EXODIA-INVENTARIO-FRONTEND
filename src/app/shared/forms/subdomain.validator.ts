import type { ValidatorFn } from '@angular/forms';
import { RESERVED_SUBDOMAINS, SUBDOMAIN_PATTERN } from '@core/utils/tenant-host';

/** Same rule as the server; empty means the company has none. */
export const subdomainValidator: ValidatorFn = control => {
  const value = String(control.value ?? '').trim().toLowerCase();
  if (!value) return null;
  if (!SUBDOMAIN_PATTERN.test(value)) return { subdomain: true };
  return RESERVED_SUBDOMAINS.includes(value) ? { reserved: true } : null;
};
