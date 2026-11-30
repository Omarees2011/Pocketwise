import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState, createEmptyState } from '../demoData';
import {
  addIntervalToDateString,
  daysInMonth,
  formatMoney,
  isLeapYear,
  parseAmountInput,
  parseNonNegativeAmountInput,
  shiftMonthKey,
} from '../money';
import {
  buildTransactionsCsv,
  computeBalances,
  computeMonthlySummary,
  computeWeeklyComparison,
  estimateGoalCompletion,
  processDueRecurringRules,
  runMonthlyRollover,
} from '../calculations';
import { parseAndMigrateLegacyWebJson } from '../../db/legacyImport';
import { runSqliteMigrations, SQLITE_MIGRATIONS, SqliteExecutor } from '../../db/migrations';

test('integer halala parsing avoids floating-point drift', () => {
  assert.equal(parseAmountInput('19.99'), 1999);
  assert.equal(parseAmountInput('0.01'), 1);
  assert.equal(parseAmountInput('300'), 30000);
  assert.equal(parseAmountInput('1,250.50'), 125050);
  assert.equal(parseAmountInput('0'), null);
  assert.equal(parseAmountInput('-5'), null);
  assert.equal(parseAmountInput('12.345'), null);
  assert.equal(parseNonNegativeAmountInput('0'), 0);
  assert.equal(formatMoney(1999 + 1, 'SAR'), '20.00 SAR');
  assert.equal(formatMoney(-2450, 'SAR'), '-24.50 SAR');
  assert.equal(formatMoney(30000, 'SAR', { hidden: true }), '••••• SAR');
});

test('demo 300 SAR dataset reconciles mathematically', () => {
  const demo = createDemoState(new Date('2026-11-15T12:00:00Z'));
  const balances = computeBalances(demo);
  const summary = computeMonthlySummary(demo, '2026-11');

  assert.equal(summary.incomeHalalas, 30000);
  assert.equal(summary.netExpenseHalalas, 14750);
  assert.equal(summary.savingsContributionHalalas, 9000);
  // Available = 300.00 - 90.00 (savings) - 147.50 (expenses) = 62.50 SAR
  assert.equal(balances.availableBalanceHalalas, 6250);
  // Savings = 90.00 (prev month) + 90.00 (curr month) = 180.00 SAR
  assert.equal(balances.savingsBalanceHalalas, 18000);
  // Remaining budget = 210.00 - 147.50 = 62.50 SAR (savings NOT counted as expense!)
  assert.equal(summary.remainingBudgetHalalas, 6250);
  assert.equal(summary.budgetPercentUsed, 70);
});

test('savings contributions and withdrawals never double-count as expenses', () => {
  const state = createEmptyState({ onboardingCompleted: true });
  state.settings.activeMonth = '2026-05';
  state.budget.monthlyOverallLimitHalalas = 20000;
  state.transactions = [
    {
      id: 'tx-1',
      type: 'income',
      amountHalalas: 30000,
      description: 'Allowance',
      categoryId: 'cat-other',
      date: '2026-05-01',
      merchant: 'Family',
      accountId: 'acc-wallet',
      createdAt: '2026-05-01',
      updatedAt: '2026-05-01',
    },
    {
      id: 'tx-2',
      type: 'savings_contribution',
      amountHalalas: 10000,
      description: 'Save to goal',
      categoryId: 'cat-other',
      date: '2026-05-02',
      merchant: 'Savings Vault',
      accountId: 'acc-wallet',
      createdAt: '2026-05-02',
      updatedAt: '2026-05-02',
    },
    {
      id: 'tx-3',
      type: 'expense',
      amountHalalas: 5000,
      description: 'Lunch',
      categoryId: 'cat-food',
      date: '2026-05-03',
      merchant: 'Cafe',
      accountId: 'acc-wallet',
      createdAt: '2026-05-03',
      updatedAt: '2026-05-03',
    },
    {
      id: 'tx-4',
      type: 'refund',
      amountHalalas: 1000,
      description: 'Overcharge refund',
      categoryId: 'cat-food',
      date: '2026-05-04',
      merchant: 'Cafe',
      accountId: 'acc-wallet',
      createdAt: '2026-05-04',
      updatedAt: '2026-05-04',
    },
  ];

  const balances = computeBalances(state);
  const summary = computeMonthlySummary(state, '2026-05');

  assert.equal(summary.netExpenseHalalas, 4000); // 50.00 - 10.00 refund = 40.00 SAR
  assert.equal(summary.remainingBudgetHalalas, 16000); // 200.00 - 40.00 = 160.00 SAR
  assert.equal(balances.savingsBalanceHalalas, 10000); // 100.00 SAR
  assert.equal(balances.availableBalanceHalalas, 16000); // 300 - 100 - 50 + 10 = 160.00 SAR
});

test('leap years and month boundaries clamp accurately for recurring dates', () => {
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(2025), false);
  assert.equal(isLeapYear(2000), true);
  assert.equal(isLeapYear(1900), false);
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2025, 2), 28);

  // Jan 31 -> Feb 29 (leap year) -> Mar 31 (preserving anchor day 31)
  const feb = addIntervalToDateString('2024-01-31', 'monthly', undefined, 31);
  assert.equal(feb, '2024-02-29');
  const mar = addIntervalToDateString(feb, 'monthly', undefined, 31);
  assert.equal(mar, '2024-03-31');

  // Feb 29 2024 + yearly -> Feb 28 2025
  assert.equal(addIntervalToDateString('2024-02-29', 'yearly', undefined, 29), '2025-02-28');
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
});

test('recurring rule processor generates occurrences without duplicates', () => {
  const state = createEmptyState({ onboardingCompleted: true });
  state.recurringRules = [
    {
      id: 'rec-sub',
      title: 'Music Plan',
      type: 'expense',
      amountHalalas: 2000,
      categoryId: 'cat-subscriptions',
      accountId: 'acc-wallet',
      merchant: 'Apple Music',
      interval: 'monthly',
      nextDueDate: '2026-01-31',
      paused: false,
      createdAt: '2026-01-01',
    },
  ];

  const firstRun = processDueRecurringRules(state, '2026-03-31');
  assert.equal(firstRun.createdCount, 3); // Jan 31, Feb 28, Mar 31
  assert.deepEqual(
    firstRun.state.transactions.map((t) => t.date).sort(),
    ['2026-01-31', '2026-02-28', '2026-03-31']
  );

  // Re-running on same date must produce 0 duplicates
  const secondRun = processDueRecurringRules(firstRun.state, '2026-03-31');
  assert.equal(secondRun.createdCount, 0);
  assert.equal(secondRun.state.transactions.length, 3);
});

test('monthly rollover preserves history and separates budget rollover from balance', () => {
  const state = createEmptyState({ onboardingCompleted: true });
  state.settings.activeMonth = '2026-03';
  state.settings.lastRolloverMonth = '2026-03';
  state.budget.monthlyOverallLimitHalalas = 20000;
  state.budget.rolloverEnabled = true;
  state.transactions = [
    {
      id: 'tx-m1',
      type: 'income',
      amountHalalas: 30000,
      description: 'Allowance',
      categoryId: 'cat-other',
      date: '2026-03-01',
      merchant: 'Family',
      accountId: 'acc-wallet',
      createdAt: '2026-03-01',
      updatedAt: '2026-03-01',
    },
    {
      id: 'tx-m2',
      type: 'expense',
      amountHalalas: 15000,
      description: 'Food',
      categoryId: 'cat-food',
      date: '2026-03-10',
      merchant: 'Market',
      accountId: 'acc-wallet',
      createdAt: '2026-03-10',
      updatedAt: '2026-03-10',
    },
  ];

  const rolled = runMonthlyRollover(state, '2026-04', '2026-04-01');
  assert.equal(rolled.rolledMonths, 1);
  assert.equal(rolled.state.transactions.length, 2); // History preserved
  assert.equal(rolled.state.monthlySnapshots.length, 1);
  assert.equal(rolled.state.monthlySnapshots[0].budgetRolloverCarriedHalalas, 5000); // 200 - 150
  assert.equal(rolled.state.monthlySnapshots[0].endingAvailableBalanceHalalas, 15000); // 300 - 150
  const aprilSummary = computeMonthlySummary(rolled.state, '2026-04');
  assert.equal(aprilSummary.effectiveBudgetLimitHalalas, 25000); // 200 + 50 rollover
  assert.equal(computeBalances(rolled.state).availableBalanceHalalas, 15000);
});

test('weekly comparison, goal estimation, and CSV export work on verified data', () => {
  const demo = createDemoState(new Date('2026-11-20T12:00:00Z'));
  const weekly = computeWeeklyComparison(demo, '2026-11-20');
  assert.equal(weekly.dailyPoints.length, 7);
  assert.ok(weekly.thisWeekTotalHalalas > 0);

  const ipadGoal = demo.goals[0];
  const est = estimateGoalCompletion(ipadGoal, demo, '2026-11-20');
  assert.equal(est.progressPercent, 12); // 180 / 1500
  assert.equal(est.monthlyPaceHalalas, 9000);
  assert.equal(est.estimatedMonths, 15);

  const csv = buildTransactionsCsv(demo, demo.transactions.slice(0, 2));
  assert.ok(csv.startsWith('Date,Type,Merchant,Description,Category,Account,Amount,Currency,Note'));
  assert.ok(csv.includes('300.00'));
});

test('legacy web localStorage JSON import migrates without losing records', () => {
  const webDemo = createDemoState(new Date('2026-11-15T12:00:00Z'));
  const rawJson = JSON.stringify(webDemo);
  const target = createEmptyState({ onboardingCompleted: false });
  const result = parseAndMigrateLegacyWebJson(rawJson, target, 'replace');
  assert.equal(result.importedTransactions, webDemo.transactions.length);
  assert.equal(result.importedGoals, webDemo.goals.length);
  assert.equal(result.importedRules, webDemo.recurringRules.length);
  assert.equal(computeBalances(result.state).availableBalanceHalalas, 6250);
});

test('SQLite migration runner executes versioned migrations idempotently', async () => {
  const executedSql: string[] = [];
  const appliedVersions = new Set<number>();

  const mockDb: SqliteExecutor = {
    async execAsync(sql: string) {
      executedSql.push(sql);
    },
    async getAllAsync<T>(sql: string): Promise<T[]> {
      if (sql.includes('FROM schema_migrations')) {
        return Array.from(appliedVersions).map((version) => ({ version })) as T[];
      }
      return [];
    },
    async runAsync(sql: string, params?: unknown[]) {
      if (sql.includes('INSERT OR IGNORE INTO schema_migrations') && params) {
        appliedVersions.add(Number(params[0]));
      }
    },
    async withTransactionAsync(task: () => Promise<void>) {
      await task();
    },
  };

  const first = await runSqliteMigrations(mockDb);
  assert.deepEqual(
    first,
    SQLITE_MIGRATIONS.map((m) => m.version)
  );
  const second = await runSqliteMigrations(mockDb);
  assert.deepEqual(second, []);
  assert.ok(executedSql.some((s) => s.includes('PRAGMA foreign_keys = ON')));
  assert.ok(executedSql.some((s) => s.includes('CREATE INDEX IF NOT EXISTS idx_tx_date')));
});
