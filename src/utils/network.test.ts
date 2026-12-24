import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInFlightDeduplicator,
  isAbortError,
  isTransientNetworkError,
  RequestTimeoutError,
  retryWithBackoff,
  withTimeout,
} from './network';

test('withTimeout resolves fast promises and rejects slow promises with RequestTimeoutError', async () => {
  const fast = await withTimeout(Promise.resolve('ok'), 200);
  assert.equal(fast, 'ok');

  await assert.rejects(
    withTimeout(new Promise((resolve) => setTimeout(() => resolve('late'), 200)), 25, 'Too slow'),
    (err: unknown) => err instanceof RequestTimeoutError && err.message === 'Too slow'
  );
});

test('createInFlightDeduplicator coalesces concurrent identical calls and clears after settlement', async () => {
  const dedup = createInFlightDeduplicator<number>();
  let calls = 0;

  const [a, b] = await Promise.all([
    dedup.run('key1', async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return calls;
    }),
    dedup.run('key1', async () => {
      calls += 1;
      return calls;
    }),
  ]);

  assert.equal(a, 1);
  assert.equal(b, 1);
  assert.equal(calls, 1);
  assert.equal(dedup.size(), 0);

  const c = await dedup.run('key1', async () => {
    calls += 1;
    return calls;
  });
  assert.equal(c, 2);
});

test('retryWithBackoff retries transient errors and stops on non-transient errors', async () => {
  let attempts = 0;
  const result = await retryWithBackoff(
    async () => {
      attempts += 1;
      if (attempts < 2) {
        throw new Error('Failed to fetch');
      }
      return 'recovered';
    },
    { retries: 2, baseDelayMs: 5 }
  );
  assert.equal(result, 'recovered');
  assert.equal(attempts, 2);

  let badAttempts = 0;
  await assert.rejects(
    retryWithBackoff(
      async () => {
        badAttempts += 1;
        throw new Error('Invalid input (400)');
      },
      { retries: 2, baseDelayMs: 5 }
    )
  );
  assert.equal(badAttempts, 1);
});

test('isAbortError and isTransientNetworkError classify errors accurately', () => {
  const abortErr = new Error('The operation was aborted');
  abortErr.name = 'AbortError';
  assert.equal(isAbortError(abortErr), true);
  assert.equal(isTransientNetworkError(abortErr), false);
  assert.equal(isTransientNetworkError(new RequestTimeoutError('Timeout', 1000)), true);
  assert.equal(isTransientNetworkError(new Error('Failed to fetch')), true);
});
