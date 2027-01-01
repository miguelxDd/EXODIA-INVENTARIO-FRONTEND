import { toIsoDay } from './iso-day';
import { businessNow, registerCompanyZone } from './business-date';

describe('businessNow', () => {
  // 31-12-2026 23:30 in El Salvador; already January 1st in UTC.
  const lateNight = new Date('2027-01-01T05:30:00Z');
  let release = () => {};

  beforeEach(() => jasmine.clock().install().mockDate(lateNight));
  afterEach(() => {
    release();
    jasmine.clock().uninstall();
  });

  it('is the company day, not the UTC one', () => {
    release = registerCompanyZone(() => 'America/El_Salvador');
    const now = businessNow();

    expect(toIsoDay(now)).toBe('2026-12-31');
    expect([now.getHours(), now.getMinutes()]).toEqual([23, 30]);
  });

  it('follows a company east of the browser', () => {
    release = registerCompanyZone(() => 'Europe/Madrid');

    expect(toIsoDay(businessNow())).toBe('2027-01-01');
  });

  it('uses the browser clock when the company defines no zone or an unknown one', () => {
    expect(businessNow().getTime()).toBe(lateNight.getTime());
    release = registerCompanyZone(() => 'Marte/Olimpo');

    expect(businessNow().getTime()).toBe(lateNight.getTime());
  });
});
