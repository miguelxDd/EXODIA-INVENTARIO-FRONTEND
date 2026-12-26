import { ScanBurstDetector } from './scan-burst-detector';

describe('ScanBurstDetector', () => {
  const config = { maxIntervalMs: 50, minLength: 4, confirmAfter: 2 };
  let detector: ScanBurstDetector;

  // Feeds characters spaced by `gap` ms starting at `start`; returns the time of the last key.
  const type = (text: string, start: number, gap: number) => {
    let at = start;
    const steps = [...text].map((char, index) => detector.push(char, (at = start + index * gap)));
    return { steps, end: at };
  };

  beforeEach(() => { detector = new ScanBurstDetector(config); });

  it('emits the code when a fast burst ends with Enter', () => {
    const { end } = type('MART-16', 1000, 10);
    expect(detector.push('Enter', end + 10)).toEqual({ code: 'MART-16', consume: true });
  });

  it('accepts Tab as terminator', () => {
    const { end } = type('7501234', 0, 5);
    expect(detector.push('Tab', end + 5).code).toBe('7501234');
  });

  it('ignores human typing', () => {
    const { end } = type('MART-16', 0, 120);
    expect(detector.push('Enter', end + 120)).toEqual({ consume: false });
  });

  it('rejects bursts shorter than the minimum length', () => {
    const { end } = type('AB1', 0, 5);
    expect(detector.push('Enter', end + 5)).toEqual({ consume: false });
  });

  it('rejects a burst whose Enter arrives late', () => {
    const { end } = type('MART-16', 0, 5);
    expect(detector.push('Enter', end + 400)).toEqual({ consume: false });
  });

  it('consumes keys only once the burst is confirmed', () => {
    const { steps } = type('ABCDE', 0, 5);
    expect(steps.map(step => step.consume)).toEqual([false, false, true, true, true]);
  });

  it('restarts the buffer after a pause so typed prefixes do not leak into the code', () => {
    type('xx', 0, 10);
    const { end } = type('MART-16', 2000, 10);
    expect(detector.push('Enter', end + 10).code).toBe('MART-16');
  });

  it('keeps the burst alive across Shift key presses', () => {
    detector.push('M', 0);
    detector.push('Shift', 5);
    detector.push('A', 10);
    detector.push('R', 15);
    detector.push('T', 20);
    expect(detector.push('Enter', 25).code).toBe('MART');
  });

  it('drops the burst on other control keys', () => {
    type('MART', 0, 5);
    detector.push('Backspace', 25);
    expect(detector.pending).toBe(0);
    expect(detector.push('Enter', 30)).toEqual({ consume: false });
  });
});
