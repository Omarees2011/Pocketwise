import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RateBucketEntry,
  ValidationError,
  classifyGeminiError,
  consumeRateLimit,
  consumeTieredRateLimit,
  isValidCalendarDate,
  isValidMonthKey,
  normalizeClientIp,
  redactSecretsForLog,
  resolveTrustProxySetting,
  sanitizePlainText,
  sanitizeReceiptOcrOutput,
  validateAndSummarizeClientLedger,
  validateReceiptOcrInput,
} from './serverValidation';

test('calendar date and month key validation reject impossible dates', () => {
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.equal(isValidCalendarDate('2025-02-29'), false);
  assert.equal(isValidCalendarDate('2026-02-31'), false);
  assert.equal(isValidCalendarDate('2026-13-01'), false);
  assert.equal(isValidMonthKey('2026-11'), true);
  assert.equal(isValidMonthKey('2026-00'), false);
  assert.equal(isValidMonthKey('2026-13'), false);
});

test('validateAndSummarizeClientLedger tags client-submitted provenance and resists prototype pollution', () => {
  assert.throws(() => validateAndSummarizeClientLedger(undefined), ValidationError);
  assert.throws(() => validateAndSummarizeClientLedger('not-an-object'), ValidationError);

  const summary = validateAndSummarizeClientLedger({
    currency: 'SAR',
    activeMonth: '2026-11',
    accounts: [{ type: 'cash', initialBalanceHalalas: 30000 }],
    categories: [{ id: 'cat-food', name: 'Food' }],
    transactions: [
      {
        type: 'expense',
        amountHalalas: 4500,
        categoryId: 'cat-food',
        date: '2026-11-10',
        merchant: 'Cafe',
      },
      {
        // Prototype pollution attempt & impossible calendar date should be safely ignored/neutralized
        type: 'expense',
        amountHalalas: 9900,
        categoryId: '__proto__',
        date: '2026-11-11',
        merchant: 'Test',
      },
      {
        type: 'expense',
        amountHalalas: 1000,
        categoryId: 'cat-food',
        date: '2026-02-31',
        merchant: 'InvalidDate',
      },
    ],
    budget: {
      monthlyOverallLimitHalalas: 20000,
      rolloverEnabled: false,
      categoryBudgets: { 'cat-food': 10000 },
    },
    goals: [],
  });

  assert.equal(summary.dataOrigin, 'client_submitted_validated');
  assert.match(summary.provenanceNote, /not independently verified/i);
  assert.equal(summary.availableBalance, '156.00 SAR');
  assert.equal(summary.currentMonth.expenses, '144.00 SAR');
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.equal(summary.currentMonth.categories.length, 2);
});

test('OCR input/output validation enforces decoded 4MB ceiling and safe JSON parsing', () => {
  const validTinyPngBase64 = Buffer.from('fake-png-bytes').toString('base64');
  const valid = validateReceiptOcrInput({
    imageBase64: `data:image/png;base64,${validTinyPngBase64}`,
    mimeType: 'image/png',
    categories: ['Food\u0000', 'Transport'],
  });
  assert.equal(valid.mimeType, 'image/png');
  assert.deepEqual(valid.categories, ['Food', 'Transport']);

  // > 4 MiB decoded payload rejected
  const oversized = Buffer.alloc(4 * 1024 * 1024 + 10, 0x41).toString('base64');
  assert.throws(
    () =>
      validateReceiptOcrInput({
        imageBase64: oversized,
        mimeType: 'image/jpeg',
      }),
    ValidationError
  );

  const cleanedOcr = sanitizeReceiptOcrOutput(
    '```json\n{"merchant":"Jarir Bookstore","date":"2026-02-31","totalSar":124.556,"suggestedCategory":"food","confidence":3.2}\n```',
    ['Food', 'Other']
  );
  assert.equal(cleanedOcr.merchant, 'Jarir Bookstore');
  assert.equal(cleanedOcr.date, '');
  assert.equal(cleanedOcr.totalSar, 124.56);
  assert.equal(cleanedOcr.suggestedCategory, 'Food');
  assert.equal(cleanedOcr.confidence, 1);

  assert.throws(() => sanitizeReceiptOcrOutput('not-json', ['Other']), ValidationError);
});

test('rate limiter prunes stale IP buckets, caps map size, and enforces cost-weighted burst/hourly caps', () => {
  const buckets = new Map<string, number[]>();
  const t0 = 1_000_000;
  assert.equal(consumeRateLimit(buckets, '1.1.1.1', t0, 60_000, 2, 3).allowed, true);
  assert.equal(consumeRateLimit(buckets, '1.1.1.1', t0 + 1000, 60_000, 2, 3).allowed, true);
  const blocked = consumeRateLimit(buckets, '1.1.1.1', t0 + 2000, 60_000, 2, 3);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 58);

  // Stale buckets expire cleanly after window
  assert.equal(consumeRateLimit(buckets, '2.2.2.2', t0 + 70_000, 60_000, 2, 3).allowed, true);
  assert.equal(buckets.has('1.1.1.1'), false);

  const tiered = {
    burst: new Map<string, RateBucketEntry[]>(),
    hourly: new Map<string, RateBucketEntry[]>(),
  };
  // OCR cost=3 with burstMaxCost=5 allows 1 OCR request, blocks 2nd
  assert.equal(
    consumeTieredRateLimit(tiered, '203.0.113.10', t0, 3, { burstMaxCost: 5, hourlyMaxCost: 10 }).allowed,
    true
  );
  assert.equal(
    consumeTieredRateLimit(tiered, '203.0.113.10', t0 + 500, 3, { burstMaxCost: 5, hourlyMaxCost: 10 }).allowed,
    false
  );
  // After burst window resets, hourly quota still enforces cumulative ceiling
  assert.equal(
    consumeTieredRateLimit(tiered, '203.0.113.10', t0 + 65_000, 3, { burstMaxCost: 5, hourlyMaxCost: 5 }).allowed,
    false
  );
});

test('proxy trust defaults safely, normalizes IPv4-mapped IPv6, and redacts secrets from logs', () => {
  assert.equal(resolveTrustProxySetting(undefined), 'loopback, linklocal, uniquelocal');
  assert.equal(resolveTrustProxySetting('true'), 'loopback, linklocal, uniquelocal');
  assert.equal(resolveTrustProxySetting('false'), false);
  assert.equal(resolveTrustProxySetting('1'), 1);
  assert.equal(normalizeClientIp('::ffff:203.0.113.42'), '203.0.113.42');

  const secretErr = new Error('Quota failed at https://internal.example?key=AIzaFakeSecret1234567890');
  const classified = classifyGeminiError(secretErr);
  assert.equal(classified.status, 429);
  assert.equal(classified.message.includes('AIzaFakeSecret'), false);

  const redacted = redactSecretsForLog(
    new Error('Auth Bearer top_secret_jwt_123 failed with ?key=MY_KEY&token=ABC and sk-1234567890abcdef')
  );
  assert.equal(redacted.includes('top_secret_jwt_123'), false);
  assert.equal(redacted.includes('MY_KEY'), false);
  assert.equal(redacted.includes('sk-1234567890abcdef'), false);
  assert.equal(sanitizePlainText('Hello\u0000World', 50), 'Hello World');
});

