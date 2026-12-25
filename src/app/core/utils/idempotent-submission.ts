// A retry of the same body reuses the key; an edited body is a new command.
export class IdempotentSubmission {
  private key = crypto.randomUUID();
  private lastBody = '';

  keyFor(body: unknown): string {
    const serialized = JSON.stringify(body);
    if (serialized !== this.lastBody) {
      this.key = crypto.randomUUID();
      this.lastBody = serialized;
    }
    return this.key;
  }

  reset(): void {
    this.key = crypto.randomUUID();
    this.lastBody = '';
  }
}
