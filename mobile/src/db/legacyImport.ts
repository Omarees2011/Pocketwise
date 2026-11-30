import { DEFAULT_CATEGORIES } from '../engine/demoData';
import { getCurrentMonthKey, getTodayDateString, isValidDateString } from '../engine/money';
import {
  Account,
  Category,
  CurrencyCode,
  PocketwiseState,
  ReceiptRecord,
  RecurringInterval,
  RecurringRule,
  SavingsGoal,
  ThemePreference,
  Transaction,
  TransactionType,
} from '../types/finance';

export interface LegacyImportResult {
  state: PocketwiseState;
  importedTransactions: number;
  importedCategories: number;
  importedGoals: number;
  importedRules: number;
}

const MAX_SAFE_HALALAS = 1_000_000_000;
const ALLOWED_CURRENCIES = new Set<CurrencyCode>(['SAR', 'AED', 'USD', 'EUR', 'GBP']);
const ALLOWED_THEMES = new Set<ThemePreference>(['system', 'light', 'dark']);
const ALLOWED_TX_TYPES = new Set<TransactionType>([
  'income',
  'expense',
  'refund',
  'savings_contribution',
  'savings_withdrawal',
]);
const ALLOWED_INTERVALS = new Set<RecurringInterval>([
  'daily',
  'weekly',
  'monthly',
  'yearly',
  'custom',
]);

function isValidMonthKey(month: string): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return false;
  const mon = Number(m[2]);
  return mon >= 1 && mon <= 12;
}

function sanitizeHalalas(val: unknown, fallback = 0, allowNegative = false): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  const rounded = Math.round(val);
  if (Math.abs(rounded) > MAX_SAFE_HALALAS) return fallback;
  if (!allowNegative && rounded < 0) return fallback;
  return rounded;
}

function sanitizeThresholds(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [50, 75, 90, 100];
  const valid = raw
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= 100)
    .map((n) => Math.round(n));
  return valid.length > 0 ? Array.from(new Set(valid)).sort((a, b) => a - b) : [50, 75, 90, 100];
}

/**
 * Migrates and validates exported Pocketwise web localStorage JSON (`pocketwise_db_v1`)
 * into the native SQLite domain model without silently discarding user data or introducing
 * invalid foreign keys / SQLite CHECK constraint violations.
 */
export function parseAndMigrateLegacyWebJson(
  rawJson: string,
  currentState: PocketwiseState,
  mode: 'replace' | 'merge' = 'merge'
): LegacyImportResult {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON file or clipboard payload.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Unrecognized Pocketwise backup structure.');
  }

  const today = getTodayDateString();
  const currentMonth = getCurrentMonthKey();

  const rawSettings = (
    parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}
  ) as Record<string, unknown>;
  const rawAccounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
  const rawCategories = Array.isArray(parsed.categories) ? parsed.categories : [];
  const rawTransactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];
  const rawGoals = Array.isArray(parsed.goals) ? parsed.goals : [];
  const rawGoalContributions = Array.isArray(parsed.goalContributions)
    ? parsed.goalContributions
    : [];
  const rawRules = Array.isArray(parsed.recurringRules) ? parsed.recurringRules : [];
  const rawReceipts = Array.isArray(parsed.receipts) ? parsed.receipts : [];
  const rawSnapshots = Array.isArray(parsed.monthlySnapshots) ? parsed.monthlySnapshots : [];
  const rawBudget = (
    parsed.budget && typeof parsed.budget === 'object' ? parsed.budget : {}
  ) as Record<string, unknown>;

  if (rawCategories.length === 0 && rawTransactions.length === 0 && rawAccounts.length === 0) {
    throw new Error('Backup contains no Pocketwise accounts, categories, or transactions.');
  }

  const importedCurrency =
    typeof rawSettings.currency === 'string' &&
    ALLOWED_CURRENCIES.has(rawSettings.currency as CurrencyCode)
      ? (rawSettings.currency as CurrencyCode)
      : currentState.settings.currency;

  const importedTheme =
    typeof rawSettings.theme === 'string' &&
    ALLOWED_THEMES.has(rawSettings.theme as ThemePreference)
      ? (rawSettings.theme as ThemePreference)
      : currentState.settings.theme;

  const importedActiveMonth =
    typeof rawSettings.activeMonth === 'string' && isValidMonthKey(rawSettings.activeMonth)
      ? rawSettings.activeMonth
      : currentMonth;

  const importedRolloverMonth =
    typeof rawSettings.lastRolloverMonth === 'string' &&
    isValidMonthKey(rawSettings.lastRolloverMonth)
      ? rawSettings.lastRolloverMonth
      : currentMonth;

  const baseState: PocketwiseState =
    mode === 'replace'
      ? {
          ...currentState,
          settings: {
            ...currentState.settings,
            currency: importedCurrency,
            theme: importedTheme,
            hideBalances: Boolean(rawSettings.hideBalances),
            onboardingCompleted: true,
            isDemoMode: Boolean(rawSettings.isDemoMode),
            activeMonth: importedActiveMonth,
            lastRolloverMonth: importedRolloverMonth,
          },
          accounts: [],
          incomeSources: [],
          categories: [],
          transactions: [],
          budget: {
            monthlyOverallLimitHalalas: sanitizeHalalas(rawBudget.monthlyOverallLimitHalalas, 0),
            rolloverEnabled: Boolean(rawBudget.rolloverEnabled),
            thresholds: sanitizeThresholds(rawBudget.thresholds),
            categoryBudgets: {},
            monthlyRolloverAdjustments: {},
          },
          goals: [],
          goalContributions: [],
          recurringRules: [],
          receipts: [],
          notifications: currentState.notifications,
          monthlySnapshots: [],
          assistantHistory: currentState.assistantHistory,
        }
      : {
          ...currentState,
          accounts: [...currentState.accounts],
          categories: [...currentState.categories],
          transactions: [...currentState.transactions],
          budget: {
            ...currentState.budget,
            categoryBudgets: { ...currentState.budget.categoryBudgets },
            monthlyRolloverAdjustments: { ...currentState.budget.monthlyRolloverAdjustments },
          },
          goals: [...currentState.goals],
          goalContributions: [...currentState.goalContributions],
          recurringRules: [...currentState.recurringRules],
          receipts: [...currentState.receipts],
          monthlySnapshots: [...currentState.monthlySnapshots],
        };

  // Merge accounts
  const accIds = new Set(baseState.accounts.map((a) => a.id));
  for (const item of rawAccounts) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const id = typeof a.id === 'string' && a.id.trim() ? a.id.trim() : `acc-mig-${accIds.size + 1}`;
    if (accIds.has(id)) continue;
    accIds.add(id);
    baseState.accounts.push({
      id,
      name: typeof a.name === 'string' && a.name.trim() ? a.name.trim().slice(0, 60) : 'Pocket Wallet',
      type: a.type === 'savings' || a.type === 'checking' ? a.type : 'cash',
      initialBalanceHalalas: sanitizeHalalas(a.initialBalanceHalalas, 0, true),
      createdAt:
        typeof a.createdAt === 'string' && isValidDateString(a.createdAt) ? a.createdAt : today,
    } satisfies Account);
  }

  if (baseState.accounts.length === 0) {
    baseState.accounts.push({
      id: 'acc-wallet',
      name: 'Pocket Wallet',
      type: 'cash',
      initialBalanceHalalas: 0,
      createdAt: today,
    });
  }
  const fallbackAccountId =
    baseState.accounts.find((a) => a.type !== 'savings')?.id ?? baseState.accounts[0].id;

  // Merge categories
  let importedCategories = 0;
  const catIds = new Set(baseState.categories.map((c) => c.id));
  for (const item of rawCategories) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const id = typeof c.id === 'string' ? c.id.trim() : '';
    if (!id || catIds.has(id)) continue;
    catIds.add(id);
    baseState.categories.push({
      id,
      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 50) : 'Category',
      icon: (typeof c.icon === 'string' ? c.icon : 'layers') as Category['icon'],
      color: typeof c.color === 'string' ? c.color : '#64748B',
      archived: Boolean(c.archived),
      isDefault: Boolean(c.isDefault),
      sortOrder:
        typeof c.sortOrder === 'number' && Number.isFinite(c.sortOrder)
          ? Math.round(c.sortOrder)
          : baseState.categories.length + 1,
    });
    importedCategories += 1;
  }
  if (baseState.categories.length === 0) {
    baseState.categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    for (const c of baseState.categories) catIds.add(c.id);
  }
  const fallbackCategoryId =
    baseState.categories.find((c) => c.id === 'cat-other')?.id ?? baseState.categories[0].id;

  // Sanitize category budgets & rollover adjustments strictly after category IDs are finalized
  if (rawBudget.categoryBudgets && typeof rawBudget.categoryBudgets === 'object' && !Array.isArray(rawBudget.categoryBudgets)) {
    for (const [catId, val] of Object.entries(rawBudget.categoryBudgets as Record<string, unknown>)) {
      if (!catIds.has(catId)) continue;
      if (mode === 'merge' && Object.prototype.hasOwnProperty.call(baseState.budget.categoryBudgets, catId)) {
        continue;
      }
      const clean = sanitizeHalalas(val, -1);
      if (clean > 0) {
        baseState.budget.categoryBudgets[catId] = clean;
      }
    }
  }

  if (
    rawBudget.monthlyRolloverAdjustments &&
    typeof rawBudget.monthlyRolloverAdjustments === 'object' &&
    !Array.isArray(rawBudget.monthlyRolloverAdjustments)
  ) {
    for (const [month, val] of Object.entries(
      rawBudget.monthlyRolloverAdjustments as Record<string, unknown>
    )) {
      if (!isValidMonthKey(month)) continue;
      if (
        mode === 'merge' &&
        Object.prototype.hasOwnProperty.call(baseState.budget.monthlyRolloverAdjustments, month)
      ) {
        continue;
      }
      const clean = sanitizeHalalas(val, -1);
      if (clean >= 0) {
        baseState.budget.monthlyRolloverAdjustments[month] = clean;
      }
    }
  }

  // Merge goals
  let importedGoals = 0;
  const goalIds = new Set(baseState.goals.map((g) => g.id));
  for (const item of rawGoals) {
    if (!item || typeof item !== 'object') continue;
    const g = item as Record<string, unknown>;
    const id = typeof g.id === 'string' ? g.id.trim() : '';
    const target = sanitizeHalalas(g.targetAmountHalalas, 0);
    if (!id || goalIds.has(id) || target <= 0) continue;
    goalIds.add(id);
    baseState.goals.push({
      id,
      name: typeof g.name === 'string' && g.name.trim() ? g.name.trim().slice(0, 80) : 'Savings Goal',
      targetAmountHalalas: target,
      savedAmountHalalas: sanitizeHalalas(g.savedAmountHalalas, 0),
      deadline:
        typeof g.deadline === 'string' && isValidDateString(g.deadline) ? g.deadline : undefined,
      icon: (typeof g.icon === 'string' ? g.icon : 'sparkles') as SavingsGoal['icon'],
      color: typeof g.color === 'string' ? g.color : '#16A34A',
      completed: Boolean(g.completed),
      createdAt:
        typeof g.createdAt === 'string' && isValidDateString(g.createdAt) ? g.createdAt : today,
      completedAt:
        typeof g.completedAt === 'string' && isValidDateString(g.completedAt)
          ? g.completedAt
          : undefined,
    });
    importedGoals += 1;
  }

  // Merge receipts
  const receiptIds = new Set(baseState.receipts.map((r) => r.id));
  for (const item of rawReceipts) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id.trim() : '';
    if (!id || receiptIds.has(id)) continue;
    receiptIds.add(id);
    const catId =
      typeof r.suggestedCategoryId === 'string' && catIds.has(r.suggestedCategoryId)
        ? r.suggestedCategoryId
        : fallbackCategoryId;
    const confidence =
      typeof r.confidence === 'number' && Number.isFinite(r.confidence)
        ? Math.max(0, Math.min(1, r.confidence))
        : 0.85;
    baseState.receipts.push({
      id,
      imageUri:
        typeof r.imageUri === 'string'
          ? r.imageUri
          : typeof r.imageDataUrl === 'string'
            ? r.imageDataUrl
            : undefined,
      merchant: typeof r.merchant === 'string' && r.merchant.trim() ? r.merchant.trim().slice(0, 80) : 'Receipt',
      date: typeof r.date === 'string' && isValidDateString(r.date) ? r.date : today,
      totalHalalas: sanitizeHalalas(r.totalHalalas, 0),
      suggestedCategoryId: catId,
      note: typeof r.note === 'string' ? r.note.slice(0, 240) : undefined,
      confidence,
      createdAt:
        typeof r.createdAt === 'string' && isValidDateString(r.createdAt) ? r.createdAt : today,
    } satisfies ReceiptRecord);
  }

  // Merge recurring rules
  let importedRules = 0;
  const ruleIds = new Set(baseState.recurringRules.map((r) => r.id));
  for (const item of rawRules) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id.trim() : '';
    const amt = sanitizeHalalas(r.amountHalalas, 0);
    if (!id || ruleIds.has(id) || amt <= 0) continue;
    ruleIds.add(id);
    const interval: RecurringInterval =
      typeof r.interval === 'string' && ALLOWED_INTERVALS.has(r.interval as RecurringInterval)
        ? (r.interval as RecurringInterval)
        : 'monthly';
    baseState.recurringRules.push({
      id,
      title: typeof r.title === 'string' && r.title.trim() ? r.title.trim().slice(0, 80) : 'Recurring Rule',
      type: r.type === 'income' || r.type === 'savings_contribution' ? r.type : 'expense',
      amountHalalas: amt,
      categoryId:
        typeof r.categoryId === 'string' && catIds.has(r.categoryId)
          ? r.categoryId
          : fallbackCategoryId,
      accountId:
        typeof r.accountId === 'string' && accIds.has(r.accountId)
          ? r.accountId
          : fallbackAccountId,
      goalId: typeof r.goalId === 'string' && goalIds.has(r.goalId) ? r.goalId : undefined,
      merchant: typeof r.merchant === 'string' && r.merchant.trim() ? r.merchant.trim().slice(0, 80) : 'Recurring',
      interval,
      customIntervalDays:
        interval === 'custom' &&
        typeof r.customIntervalDays === 'number' &&
        Number.isFinite(r.customIntervalDays)
          ? Math.max(1, Math.min(365, Math.round(r.customIntervalDays)))
          : undefined,
      nextDueDate:
        typeof r.nextDueDate === 'string' && isValidDateString(r.nextDueDate)
          ? r.nextDueDate
          : today,
      paused: Boolean(r.paused),
      lastProcessedKey:
        typeof r.lastProcessedKey === 'string' ? r.lastProcessedKey : undefined,
      createdAt:
        typeof r.createdAt === 'string' && isValidDateString(r.createdAt) ? r.createdAt : today,
    });
    importedRules += 1;
  }

  // Merge transactions
  let importedTransactions = 0;
  const txIds = new Set(baseState.transactions.map((t) => t.id));
  const occKeys = new Set(
    baseState.transactions.map((t) => t.recurringOccurrenceKey).filter(Boolean)
  );
  for (const item of rawTransactions) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    const id = typeof t.id === 'string' ? t.id.trim() : '';
    const amt = sanitizeHalalas(t.amountHalalas, 0);
    const date = typeof t.date === 'string' && isValidDateString(t.date) ? t.date : null;
    if (!id || txIds.has(id) || amt <= 0 || !date) continue;
    if (typeof t.type !== 'string' || !ALLOWED_TX_TYPES.has(t.type as TransactionType)) continue;

    const occKey =
      typeof t.recurringOccurrenceKey === 'string' ? t.recurringOccurrenceKey : undefined;
    if (occKey && occKeys.has(occKey)) continue;
    if (occKey) occKeys.add(occKey);
    txIds.add(id);

    baseState.transactions.push({
      id,
      type: t.type as TransactionType,
      amountHalalas: amt,
      description:
        typeof t.description === 'string' && t.description.trim()
          ? t.description.trim().slice(0, 120)
          : 'Imported transaction',
      categoryId:
        typeof t.categoryId === 'string' && catIds.has(t.categoryId)
          ? t.categoryId
          : fallbackCategoryId,
      date,
      merchant:
        typeof t.merchant === 'string' && t.merchant.trim()
          ? t.merchant.trim().slice(0, 80)
          : 'Imported',
      note: typeof t.note === 'string' ? t.note.slice(0, 300) : undefined,
      receiptId:
        typeof t.receiptId === 'string' && receiptIds.has(t.receiptId)
          ? t.receiptId
          : undefined,
      accountId:
        typeof t.accountId === 'string' && accIds.has(t.accountId)
          ? t.accountId
          : fallbackAccountId,
      goalId: typeof t.goalId === 'string' && goalIds.has(t.goalId) ? t.goalId : undefined,
      recurringRuleId:
        typeof t.recurringRuleId === 'string' && ruleIds.has(t.recurringRuleId)
          ? t.recurringRuleId
          : undefined,
      recurringOccurrenceKey: occKey,
      createdAt:
        typeof t.createdAt === 'string' && isValidDateString(t.createdAt) ? t.createdAt : date,
      updatedAt:
        typeof t.updatedAt === 'string' && isValidDateString(t.updatedAt) ? t.updatedAt : date,
    });
    importedTransactions += 1;
  }

  // Merge goal contributions
  const gcIds = new Set(baseState.goalContributions.map((c) => c.id));
  for (const item of rawGoalContributions) {
    if (!item || typeof item !== 'object') continue;
    const gc = item as Record<string, unknown>;
    const id = typeof gc.id === 'string' ? gc.id.trim() : '';
    const gId = typeof gc.goalId === 'string' ? gc.goalId : '';
    const txId = typeof gc.transactionId === 'string' ? gc.transactionId : '';
    const amt = sanitizeHalalas(gc.amountHalalas, 0);
    if (!id || gcIds.has(id) || !goalIds.has(gId) || !txIds.has(txId) || amt <= 0) continue;
    gcIds.add(id);
    baseState.goalContributions.push({
      id,
      goalId: gId,
      type: gc.type === 'withdrawal' ? 'withdrawal' : 'contribution',
      amountHalalas: amt,
      date: typeof gc.date === 'string' && isValidDateString(gc.date) ? gc.date : today,
      note: typeof gc.note === 'string' ? gc.note.slice(0, 240) : undefined,
      transactionId: txId,
      createdAt:
        typeof gc.createdAt === 'string' && isValidDateString(gc.createdAt) ? gc.createdAt : today,
    });
  }

  // Merge snapshots
  const snapMonths = new Set(baseState.monthlySnapshots.map((s) => s.month));
  for (const item of rawSnapshots) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const month = typeof s.month === 'string' ? s.month : '';
    if (!isValidMonthKey(month) || snapMonths.has(month)) continue;
    snapMonths.add(month);
    baseState.monthlySnapshots.push({
      month,
      incomeHalalas: sanitizeHalalas(s.incomeHalalas, 0),
      expenseHalalas: sanitizeHalalas(s.expenseHalalas, 0),
      refundHalalas: sanitizeHalalas(s.refundHalalas, 0),
      netSavingsTransferHalalas: sanitizeHalalas(s.netSavingsTransferHalalas, 0, true),
      endingAvailableBalanceHalalas: sanitizeHalalas(s.endingAvailableBalanceHalalas, 0, true),
      endingSavingsBalanceHalalas: sanitizeHalalas(s.endingSavingsBalanceHalalas, 0),
      budgetLimitHalalas: sanitizeHalalas(s.budgetLimitHalalas, 0),
      budgetRolloverCarriedHalalas: sanitizeHalalas(s.budgetRolloverCarriedHalalas, 0),
      generatedAt:
        typeof s.generatedAt === 'string' && isValidDateString(s.generatedAt)
          ? s.generatedAt
          : today,
    });
  }

  baseState.transactions.sort((a, b) => b.date.localeCompare(a.date));

  return {
    state: baseState,
    importedTransactions,
    importedCategories,
    importedGoals,
    importedRules,
  };
}
