export interface ScanBurstConfig {
  readonly maxIntervalMs: number;
  readonly minLength: number;
  readonly confirmAfter: number;
}

export interface ScanBurstStep {
  readonly code?: string;
  // The key belongs to a confirmed scanner burst and must not reach the focused field.
  readonly consume: boolean;
}

const IGNORED_KEYS = new Set(['Shift', 'Control', 'CapsLock', 'AltGraph', 'Dead', 'Unidentified']);
const TERMINATORS = new Set(['Enter', 'Tab']);
const PASS: ScanBurstStep = { consume: false };
const GROUP_SEPARATOR = '\u001d';

type BurstEvent = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'metaKey'>;

// The key to feed the detector, or null for a shortcut. A keyboard-wedge reader types GS as Ctrl+].
export function burstKey(event: BurstEvent): string | null {
  if (event.key === 'Control') return event.key;
  if (event.altKey || event.metaKey) return null;
  if (!event.ctrlKey) return event.key;
  // By physical key too: other layouts print a different character there.
  const separator = event.key === ']' || event.key === GROUP_SEPARATOR || event.code === 'BracketRight';
  return separator ? GROUP_SEPARATOR : null;
}

export class ScanBurstDetector {
  private buffer = '';
  private lastAt = 0;
  private fastKeys = 0;

  constructor(private readonly config: ScanBurstConfig) {}

  get pending(): number {
    return this.buffer.length;
  }

  push(key: string, at: number): ScanBurstStep {
    if (IGNORED_KEYS.has(key)) return PASS;
    if (key.length === 1) return this.pushCharacter(key, at);
    if (TERMINATORS.has(key)) return this.finish(at);
    this.reset();
    return PASS;
  }

  reset(): void {
    this.buffer = '';
    this.fastKeys = 0;
  }

  private pushCharacter(char: string, at: number): ScanBurstStep {
    if (this.buffer && at - this.lastAt > this.config.maxIntervalMs) this.reset();
    if (this.buffer) this.fastKeys++;
    this.buffer += char;
    this.lastAt = at;
    return { consume: this.fastKeys >= this.config.confirmAfter };
  }

  private finish(at: number): ScanBurstStep {
    const complete = this.buffer.length >= this.config.minLength && at - this.lastAt <= this.config.maxIntervalMs;
    const code = this.buffer;
    this.reset();
    return complete ? { code, consume: true } : PASS;
  }
}
