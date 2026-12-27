import { kardexRange } from './kardex-range';

describe('kardexRange', () => {
  it('should cover the whole days chosen', () => {
    const range = kardexRange(new Date(2026, 0, 2, 15), new Date(2026, 0, 2, 9));

    expect(new Date(range.fechaDesde!).getTime()).toBe(new Date(2026, 0, 2).getTime());
    expect(new Date(range.fechaHasta!).getTime()).toBe(new Date(2026, 0, 3).getTime() - 1);
  });

  it('should leave open the side without a date', () => {
    expect(kardexRange(null, null)).toEqual({});
  });
});
