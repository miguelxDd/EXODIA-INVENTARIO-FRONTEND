import { formatDay, formatDayTime } from './format-date';
import { formatAmount, formatUnitCost } from './format-money';

describe('money and date formats', () => {
  it('should keep between two and four decimals in a unit cost', () => {
    expect(formatUnitCost(8.5)).toBe('8.50');
    expect(formatUnitCost(8.123456)).toBe('8.1235');
    expect(formatUnitCost(8.125)).toBe('8.125');
  });

  it('should show prices and amounts with two decimals', () => {
    expect(formatAmount(8.5)).toBe('8.50');
    expect(formatAmount(1234.567)).toBe('1,234.57');
  });

  it('should show dates as day, month and year', () => {
    expect(formatDay('2027-06-30')).toBe('30/06/2027');
    expect(formatDayTime(new Date(2026, 11, 27, 17, 2))).toBe('27/12/2026 17:02');
  });
});
