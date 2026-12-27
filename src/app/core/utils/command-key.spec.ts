import { CommandKey } from './command-key';

describe('CommandKey', () => {
  it('should keep the key while the body does not change', () => {
    const keys = new CommandKey();

    expect(keys.for({ a: 1 })).toBe(keys.for({ a: 1 }));
  });

  it('should give another key to another body', () => {
    const keys = new CommandKey();

    expect(keys.for({ a: 1 })).not.toBe(keys.for({ a: 2 }));
  });
});
