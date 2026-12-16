import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractQuotaMetadataFromError,
  formatCountdownBreakdown,
  formatDhakaDateTime,
  parseRetryDelayToMs,
} from './quota';

test('formatDhakaDateTime formats DD/MM/YYYY and 12-hour time in Asia/Dhaka (UTC+6)', () => {
  // 2026-12-14T18:30:45Z -> 2026-12-15 00:30:45 AM BST (UTC+6)
  const utcMs = Date.UTC(2026, 11, 14, 18, 30, 45);
  const formatted = formatDhakaDateTime(utcMs);
  assert.equal(formatted.dateDDMMYYYY, '15/12/2026');
  assert.equal(formatted.time12h, '12:30:45 AM');
  assert.match(formatted.fullLabel, /^15\/12\/2026, 12:30:45 AM BST \(UTC\+6\)$/);
});

test('formatCountdownBreakdown computes days, hours, minutes, seconds and daily headline', () => {
  const twoHours15Min5Sec = (2 * 3600 + 15 * 60 + 5) * 1000;
  const shortCd = formatCountdownBreakdown(twoHours15Min5Sec);
  assert.equal(shortCd.days, 0);
  assert.equal(shortCd.hours, 2);
  assert.equal(shortCd.minutes, 15);
  assert.equal(shortCd.seconds, 5);
  assert.equal(shortCd.exactLabel, '0d 02h 15m 05s');
  assert.equal(shortCd.dailyHeadline, 'Daily limit reached. Resets in 02 hours and 15 minutes.');

  const multiDay = (1 * 86400 + 3 * 3600 + 4 * 60 + 9) * 1000;
  const dayCd = formatCountdownBreakdown(multiDay);
  assert.equal(dayCd.days, 1);
  assert.equal(dayCd.exactLabel, '1d 03h 04m 09s');
  assert.equal(dayCd.dailyHeadline, 'Daily limit reached. Resets in 27 hours and 04 minutes.');
});

test('parseRetryDelayToMs and extractQuotaMetadataFromError handle RetryInfo, headers, and unknown reset honestly', () => {
  assert.equal(parseRetryDelayToMs('42s'), 42_000);
  assert.equal(parseRetryDelayToMs('500ms'), 500);
  assert.equal(parseRetryDelayToMs('1h30m'), 5_400_000);

  const nowMs = 1_700_000_000_000;
  const withRetryInfo = extractQuotaMetadataFromError(
    new Error(
      JSON.stringify({
        error: {
          code: 429,
          status: 'RESOURCE_EXHAUSTED',
          details: [
            {
              '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
              violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }],
            },
            {
              '@type': 'type.googleapis.com/google.rpc.RetryInfo',
              retryDelay: '7200s',
            },
          ],
        },
      })
    ),
    { model: 'gemini-4-hydrogen', nowMs }
  );

  assert.equal(withRetryInfo.kind, 'daily');
  assert.equal(withRetryInfo.isDailyLimit, true);
  assert.equal(withRetryInfo.resetSource, 'api_retry_info');
  assert.equal(withRetryInfo.resetAtMs, nowMs + 7_200_000);
  assert.equal(withRetryInfo.alternativeModel, 'gemini-3.5-flash-lite');

  const withoutReset = extractQuotaMetadataFromError(
    new Error(
      JSON.stringify({
        error: {
          code: 429,
          message: 'You exceeded your current quota, please check your plan and billing details.',
          status: 'RESOURCE_EXHAUSTED',
        },
      })
    ),
    { model: 'gemini-4-hydrogen', nowMs }
  );
  assert.equal(withoutReset.resetAtMs, null);
  assert.equal(withoutReset.resetSource, 'unknown');
});
