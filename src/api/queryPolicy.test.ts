import { describe, expect, it } from 'vitest';
import { shouldRetryQuery } from './queryPolicy';

describe('query retry policy', () => {
  it('retries network and server errors at most twice', () => {
    expect(shouldRetryQuery(0, { code: 'NETWORK' })).toBe(true);
    expect(shouldRetryQuery(1, { status: 503 })).toBe(true);
    expect(shouldRetryQuery(2, { code: 'NETWORK' })).toBe(false);
  });

  it('does not retry client or unrelated errors', () => {
    expect(shouldRetryQuery(0, { status: 401 })).toBe(false);
    expect(shouldRetryQuery(0, new Error('failure'))).toBe(false);
  });
});
