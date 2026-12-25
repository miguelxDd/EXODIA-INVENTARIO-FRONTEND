import { IdempotentSubmission } from './idempotent-submission';

describe('IdempotentSubmission', () => {
  it('reuses the key for the same body and renews it when the body changes', () => {
    const submission = new IdempotentSubmission();
    const first = submission.keyFor({ a: 1 });
    expect(submission.keyFor({ a: 1 })).toBe(first);
    expect(submission.keyFor({ a: 2 })).not.toBe(first);
  });

  it('renews the key on reset', () => {
    const submission = new IdempotentSubmission();
    const first = submission.keyFor({ a: 1 });
    submission.reset();
    expect(submission.keyFor({ a: 1 })).not.toBe(first);
  });
});
