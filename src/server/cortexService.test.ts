import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeminiContents,
  extractUrlsFromText,
  formatGeminiErrorMessage,
  mapThinkingLevel,
  parseCortexModel,
  SlidingWindowRateLimiter,
  validateCortexPayload,
  withExponentialBackoff,
} from './cortexService';
import { ThinkingLevel } from '@google/genai';

test('validateCortexPayload validates messages, attachments, history, and free model selection', () => {
  const valid = validateCortexPayload({
    message: 'Explain quantum tunneling in Bengali',
    history: [
      { role: 'user', text: 'Hi' },
      { role: 'assistant', text: 'Hello!' },
    ],
    searchEnabled: true,
    reasoningMode: 'deep',
    model: 'gemini-3.5-flash-lite',
  });

  assert.equal(valid.message, 'Explain quantum tunneling in Bengali');
  assert.equal(valid.history.length, 2);
  assert.equal(valid.searchEnabled, true);
  assert.equal(valid.reasoningMode, 'deep');
  assert.equal(valid.model, 'gemini-3.5-flash-lite');

  assert.equal(parseCortexModel(undefined), 'gemini-4-hydrogen');
  assert.throws(() => parseCortexModel('paid-only-model'), /Unsupported Cortex AI model/i);

  assert.throws(() => validateCortexPayload({ message: '   ', history: [] }), /required/i);
  assert.throws(
    () =>
      validateCortexPayload({
        message: 'Check file',
        attachments: [{ name: 'bad.exe', mimeType: 'application/x-msdownload', dataBase64: 'AA==' }],
      }),
    /Unsupported file type/i
  );
});

test('buildGeminiContents maps history and text/binary attachments', () => {
  const contents = buildGeminiContents({
    message: 'Summarize this code and image',
    history: [{ role: 'assistant', text: 'Sure, share them.' }],
    attachments: [
      {
        name: 'app.ts',
        mimeType: 'text/plain',
        dataBase64: Buffer.from('const x = 42;', 'utf8').toString('base64'),
      },
      {
        name: 'shot.png',
        mimeType: 'image/png',
        dataBase64: 'iVBORw0KGgo=',
      },
    ],
  });

  assert.equal(contents.length, 2);
  assert.equal(contents[0].role, 'model');
  assert.equal(contents[1].role, 'user');
  assert.equal(contents[1].parts?.length, 3);
  assert.match(contents[1].parts?.[0].text ?? '', /const x = 42;/);
  assert.equal(contents[1].parts?.[1].inlineData?.mimeType, 'image/png');
});

test('mapThinkingLevel, extractUrlsFromText, and rate limiter work deterministically', () => {
  assert.equal(mapThinkingLevel('fast'), ThinkingLevel.LOW);
  assert.equal(mapThinkingLevel('balanced'), ThinkingLevel.HIGH);
  assert.equal(mapThinkingLevel('deep'), ThinkingLevel.XHIGH);

  const urls = extractUrlsFromText('Compare https://example.com/a and https://example.com/b.');
  assert.deepEqual(urls, ['https://example.com/a', 'https://example.com/b']);

  const limiter = new SlidingWindowRateLimiter(2, 10_000);
  assert.equal(limiter.check('u1').allowed, true);
  assert.equal(limiter.check('u1').allowed, true);
  assert.equal(limiter.check('u1').allowed, false);
  assert.equal(limiter.check('u2').allowed, true);
});

test('withExponentialBackoff retries transient 429s and fails fast on daily or zero-limit quotas', async () => {
  const recordedDelays: number[] = [];
  let transientCalls = 0;

  const ok = await withExponentialBackoff(
    async () => {
      transientCalls += 1;
      if (transientCalls < 3) {
        throw new Error('429 RESOURCE_EXHAUSTED temporary RPM limit');
      }
      return 'recovered';
    },
    {
      maxRetries: 3,
      baseDelayMs: 100,
      jitterMs: 0,
      sleep: async (ms) => {
        recordedDelays.push(ms);
      },
    }
  );
  assert.equal(ok, 'recovered');
  assert.equal(transientCalls, 3);
  assert.deepEqual(recordedDelays, [100, 200]);

  let dailyCalls = 0;
  await assert.rejects(
    () =>
      withExponentialBackoff(
        async () => {
          dailyCalls += 1;
          throw new Error(
            '429 RESOURCE_EXHAUSTED {"error":{"details":[{"@type":"type.googleapis.com/google.rpc.QuotaFailure","violations":[{"quotaMetric":"generativelanguage.googleapis.com/generate_requests_per_day"}]},{"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"7200s"}]}}'
          );
        },
        { maxRetries: 3, sleep: async () => {} }
      ),
    /RESOURCE_EXHAUSTED/
  );
  assert.equal(dailyCalls, 1);
});

test('formatGeminiErrorMessage builds structured quota details without fake timestamps or billing demands', () => {
  const nowMs = Date.UTC(2026, 11, 15, 10, 0, 0);
  const dailyErr = formatGeminiErrorMessage(
    new Error(
      '429 RESOURCE_EXHAUSTED {"error":{"details":[{"@type":"type.googleapis.com/google.rpc.QuotaFailure","violations":[{"quotaMetric":"generativelanguage.googleapis.com/generate_requests_per_day"}]},{"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"9000s"}]}}'
    ),
    { model: 'gemini-4-hydrogen', searchEnabled: false, nowMs }
  );
  assert.equal(dailyErr.status, 429);
  assert.match(dailyErr.message, /Daily limit reached\. Resets in 02 hours and 30 minutes\./);
  assert.match(dailyErr.message, /BST \(UTC\+6\)/);
  assert.match(dailyErr.message, /no payment required/i);
  assert.equal(dailyErr.quota?.alternativeModel, 'gemini-3.5-flash-lite');

  const unknownErr = formatGeminiErrorMessage(new Error('RESOURCE_EXHAUSTED 429'), {
    model: 'gemini-4-hydrogen',
    searchEnabled: false,
    nowMs,
  });
  assert.equal(unknownErr.status, 429);
  assert.equal(unknownErr.quota?.resetAtMs, null);
  assert.match(unknownErr.message, /Reset time unknown/i);

  const searchErr = formatGeminiErrorMessage(new Error('RESOURCE_EXHAUSTED 429'), {
    model: 'gemini-4-hydrogen',
    searchEnabled: true,
    nowMs,
  });
  assert.equal(searchErr.quota?.kind, 'search_quota');
  assert.match(searchErr.message, /Turn off Web Search/i);
});

