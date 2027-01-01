let companyZone: () => string | null | undefined = () => null;

export function registerCompanyZone(read: () => string | null | undefined): () => void {
  companyZone = read;
  return () => {
    if (companyZone === read) companyZone = () => null;
  };
}

/**
 * Now, as a Date whose local calendar fields show the company's wall clock, so date pickers and `toIsoDay` agree
 * with the server. Without a company zone it is the browser's clock. Never compare it with server instants.
 */
export function businessNow(now = new Date()): Date {
  const timeZone = companyZone();
  if (!timeZone) return now;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(now);
    const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(p => p.type === type)?.value);
    return new Date(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second'),
      now.getMilliseconds());
  } catch {
    return now;
  }
}

// PrimeNG compares picker limits with values as instants, so a date-only limit has to cover its whole day.
export function dayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function dayEnd(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}
