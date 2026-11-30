import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  derivePinVerifierAsync,
  generateSecureSaltHex,
  getPinLockoutRemainingSeconds,
  parsePinThrottleState,
  PIN_DK_LEN,
  PIN_FREE_ATTEMPTS,
  PIN_KDF_ITERATIONS,
  recordFailedPinAttempt,
  resetPinThrottleState,
  timingSafeEqualBytes,
  validatePinFormat,
  verifyPinVerifierAsync,
} from '../../services/pinCrypto';
import { parseAndMigrateLegacyWebJson } from '../../db/legacyImport';
import {
  reassignAndDeleteCategoryWithDb,
  validatePocketwiseState,
} from '../../db/stateValidation';
import { SqliteExecutor } from '../../db/migrations';
import { createDemoState, createEmptyState } from '../demoData';

test('PIN format validation and CSPRNG salt generation forbid weak fallbacks', () => {
  assert.equal(validatePinFormat('1234'), true);
  assert.equal(validatePinFormat('045678'), true);
  assert.equal(validatePinFormat('123'), false);
  assert.equal(validatePinFormat('1234567'), false);
  assert.equal(validatePinFormat('12a4'), false);

  const deterministicMockRng = (count: number) => new Uint8Array(count).fill(0xab);
  const saltHex = generateSecureSaltHex(deterministicMockRng);
  assert.equal(saltHex, 'ab'.repeat(16));

  assert.throws(
    () => generateSecureSaltHex(() => new Uint8Array(4)),
    /Insufficient entropy/
  );

  // Confirm rejection when both injected RNG and global crypto are missing
  const originalCrypto = globalThis.crypto;
  Object.defineProperty(globalThis, 'crypto', {
    value: undefined,
    configurable: true,
  });
  try {
    assert.throws(() => generateSecureSaltHex(undefined), /unavailable/);
  } finally {
    Object.defineProperty(globalThis, 'crypto', {
      value: originalCrypto,
      configurable: true,
    });
  }
});

test('PBKDF2-HMAC-SHA256 matches Node crypto RFC 8018 derivation and verifies securely', async () => {
  const saltHex = '00112233445566778899aabbccddeeff';
  const pin = '2580';

  const verifier = await derivePinVerifierAsync(pin, saltHex, PIN_KDF_ITERATIONS);
  const expectedNodeDk = crypto
    .pbkdf2Sync(
      Buffer.from(pin, 'utf8'),
      Buffer.from(saltHex, 'hex'),
      PIN_KDF_ITERATIONS,
      PIN_DK_LEN,
      'sha256'
    )
    .toString('hex');

  assert.equal(verifier, `pbkdf2_sha256$${PIN_KDF_ITERATIONS}$${saltHex}$${expectedNodeDk}`);
  assert.equal(await verifyPinVerifierAsync(pin, verifier), true);
  assert.equal(await verifyPinVerifierAsync('2581', verifier), false);
  assert.equal(await verifyPinVerifierAsync('999999', verifier), false);
  // Reject legacy weak formats and tampered iteration counts
  assert.equal(await verifyPinVerifierAsync(pin, 'v2_deadbeef'), false);
  assert.equal(
    await verifyPinVerifierAsync(pin, `pbkdf2_sha256$500$${saltHex}$${expectedNodeDk}`),
    false
  );
  assert.equal(
    timingSafeEqualBytes(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3])),
    true
  );
  assert.equal(
    timingSafeEqualBytes(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])),
    false
  );
});

test('legacy web JSON import sanitizes invalid fields and blocks broken FK/amount inputs', () => {
  const maliciousBackup = JSON.stringify({
    settings: {
      currency: 'XYZ',
      theme: 'neon',
      activeMonth: '2026-99',
      lastRolloverMonth: 'invalid',
    },
    accounts: [{ id: 'acc-wallet', name: 'Wallet', type: 'cash', initialBalanceHalalas: 30000 }],
    categories: [{ id: 'cat-food', name: 'Food', icon: 'utensils', color: '#16A34A' }],
    budget: {
      monthlyOverallLimitHalalas: 50000,
      thresholds: [0, 75, 150, 75, 'bad'],
      categoryBudgets: {
        'cat-food': 12000,
        'cat-nonexistent': 99999,
        'cat-neg': -500,
      },
      monthlyRolloverAdjustments: {
        '2026-11': 2500,
        '2026-00': 9000,
      },
    },
    transactions: [
      {
        id: 'tx-good',
        type: 'expense',
        amountHalalas: 1500,
        description: 'Lunch',
        categoryId: 'cat-food',
        date: '2026-11-10',
        merchant: 'Al Baik',
        accountId: 'acc-wallet',
      },
      {
        id: 'tx-bad-type',
        type: 'crypto_hack',
        amountHalalas: 5000,
        description: 'Bad type',
        categoryId: 'cat-food',
        date: '2026-11-10',
      },
      {
        id: 'tx-bad-date',
        type: 'expense',
        amountHalalas: 5000,
        description: 'Feb 31',
        categoryId: 'cat-food',
        date: '2026-02-31',
      },
    ],
  });

  const base = createEmptyState({ onboardingCompleted: false });
  const result = parseAndMigrateLegacyWebJson(maliciousBackup, base, 'replace');

  assert.equal(result.state.settings.currency, 'SAR');
  assert.equal(result.state.settings.theme, 'system');
  assert.match(result.state.settings.activeMonth, /^\d{4}-\d{2}$/);
  assert.equal(result.importedTransactions, 1);
  assert.deepEqual(result.state.budget.thresholds, [75]);
  assert.deepEqual(result.state.budget.categoryBudgets, { 'cat-food': 12000 });
  assert.deepEqual(result.state.budget.monthlyRolloverAdjustments, { '2026-11': 2500 });
  assert.doesNotThrow(() => validatePocketwiseState(result.state));
});

test('SQLite repository validation catches orphaned references and invalid bounds', () => {
  const valid = createDemoState(new Date('2026-11-15T12:00:00Z'));
  assert.doesNotThrow(() => validatePocketwiseState(valid));

  const orphanedGoalTx = createDemoState(new Date('2026-11-15T12:00:00Z'));
  orphanedGoalTx.transactions[0].goalId = 'goal-deleted';
  assert.throws(() => validatePocketwiseState(orphanedGoalTx), /deleted goal/);

  const badBudgetCat = createDemoState(new Date('2026-11-15T12:00:00Z'));
  badBudgetCat.budget.categoryBudgets['cat-missing'] = 5000;
  assert.throws(() => validatePocketwiseState(badBudgetCat), /missing category/);
});

test('atomic category reassignment executes FK enforcement and verifies target category', async () => {
  const calls: { sql: string; params?: unknown[] }[] = [];
  const existingCategories = new Set(['cat-food', 'cat-other']);

  const mockDb: SqliteExecutor = {
    async execAsync(sql: string) {
      calls.push({ sql });
    },
    async getAllAsync<T>(sql: string, params?: unknown[]): Promise<T[]> {
      calls.push({ sql, params });
      if (sql.includes('FROM categories WHERE id = ?') && params) {
        return existingCategories.has(String(params[0])) ? ([{ id: String(params[0]) }] as T[]) : [];
      }
      return [];
    },
    async runAsync(sql: string, params?: unknown[]) {
      calls.push({ sql, params });
    },
    async withTransactionAsync(task: () => Promise<void>) {
      await task();
    },
  };

  await assert.rejects(
    () => reassignAndDeleteCategoryWithDb('cat-food', 'cat-food', mockDb),
    /must be different/
  );
  await assert.rejects(
    () => reassignAndDeleteCategoryWithDb('cat-food', 'cat-nonexistent', mockDb),
    /does not exist/
  );

  calls.length = 0;
  await reassignAndDeleteCategoryWithDb('cat-food', 'cat-other', mockDb);
  assert.equal(calls[0].sql, 'PRAGMA foreign_keys = ON;');
  assert.ok(calls.some((c) => c.sql.includes('UPDATE transactions SET category_id = ?')));
  assert.ok(calls.some((c) => c.sql.includes('UPDATE recurring_rules SET category_id = ?')));
  assert.ok(calls.some((c) => c.sql.includes('DELETE FROM categories WHERE id = ?')));
});

test('persistent PIN failed-attempt throttling enforces progressive cooldowns and resets cleanly', () => {
  let throttle = resetPinThrottleState();
  const baseTime = 1_700_000_000_000;

  // First 4 failures incur no cooldown
  for (let i = 1; i <= PIN_FREE_ATTEMPTS; i++) {
    throttle = recordFailedPinAttempt(throttle, baseTime + i * 1000);
    assert.equal(throttle.failedAttempts, i);
    assert.equal(getPinLockoutRemainingSeconds(throttle, baseTime + i * 1000), 0);
  }

  // 5th failure triggers 30s cooldown and persists across serialization
  const t5 = baseTime + 10_000;
  throttle = recordFailedPinAttempt(throttle, t5);
  const persisted = parsePinThrottleState(JSON.stringify(throttle));
  assert.equal(persisted.failedAttempts, 5);
  assert.equal(getPinLockoutRemainingSeconds(persisted, t5), 30);
  assert.equal(getPinLockoutRemainingSeconds(persisted, t5 + 31_000), 0);

  // Escalating failures cap at 15 minutes (900s)
  throttle = recordFailedPinAttempt(persisted, t5 + 35_000); // 6th -> 60s
  assert.equal(getPinLockoutRemainingSeconds(throttle, t5 + 35_000), 60);
  throttle = recordFailedPinAttempt(throttle, t5 + 100_000); // 7th -> 300s
  assert.equal(getPinLockoutRemainingSeconds(throttle, t5 + 100_000), 300);
  throttle = recordFailedPinAttempt(throttle, t5 + 500_000); // 8th -> 900s
  assert.equal(getPinLockoutRemainingSeconds(throttle, t5 + 500_000), 900);
  throttle = recordFailedPinAttempt(throttle, t5 + 1_500_000); // 9th -> still capped at 900s
  assert.equal(getPinLockoutRemainingSeconds(throttle, t5 + 1_500_000), 900);

  // Corrupted persisted data falls back safely
  assert.deepEqual(parsePinThrottleState('not-json'), { failedAttempts: 0, lockoutUntilMs: null });
});

