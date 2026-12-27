/** Idempotency key of a form: the same body keeps it, a changed body is a new command. */
export class CommandKey {
  private body = '';
  private key = '';

  for(body: unknown): string {
    const next = JSON.stringify(body);
    if (next !== this.body) {
      this.body = next;
      this.key = crypto.randomUUID();
    }
    return this.key;
  }
}
