import { ReaderPreferencesService } from './reader-preferences.service';

describe('ReaderPreferencesService', () => {
  it('reads the company substitute as the GS separator', () => {
    const reader = new ReaderPreferencesService();
    reader.useSubstitute('~');
    expect(reader.parse(']C10107501234567893' + '10A12~3712')?.batch).toBe('A12');
    expect(reader.productCode('0107501234567893')).toBe('07501234567893');
  });

  it('ignores a character the server would not admit', () => {
    const reader = new ReaderPreferencesService();
    reader.useSubstitute('A');
    expect(() => reader.parse('(01)07501234567893')).not.toThrow();
  });
});
