export type PasswordStrength = 'short' | 'fair' | 'good' | 'strong';

export interface PasswordMeter {
  level: PasswordStrength;
  percent: number;
  missing: number;
}

// Length decides, as the server does; variety only separates the longer levels.
export function measurePassword(password: string, min: number): PasswordMeter {
  const length = password.length;
  if (length < min) return { level: 'short', percent: Math.round(length / min * 40), missing: min - length };
  const variety = new Set(password).size;
  if (length >= min + 9 && variety >= 10) return { level: 'strong', percent: 100, missing: 0 };
  if (length >= min + 4 && variety >= 8) return { level: 'good', percent: 80, missing: 0 };
  return { level: 'fair', percent: 60, missing: 0 };
}
