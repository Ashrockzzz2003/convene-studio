/** Simulate network latency (~300–900ms unless overridden). */
export async function mockDelay(ms?: number): Promise<void> {
  const duration = ms ?? Math.floor(300 + Math.random() * 600);
  await new Promise((resolve) => setTimeout(resolve, duration));
}

export function ago(seconds: number): Date {
  return new Date(Date.now() - seconds * 1000);
}

export function fromNow(seconds: number): Date {
  return new Date(Date.now() + seconds * 1000);
}

export function toISO(date: Date): string {
  return date.toISOString();
}

export function fromISO(iso: string): Date | undefined {
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? undefined : new Date(parsed);
}

export function newId(): string {
  return crypto.randomUUID();
}

export function nilIfBlank(value: string | undefined | null): string | undefined {
  const trimmed = (value ?? '').trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

export function trim(value: string): string {
  return value.trim();
}
