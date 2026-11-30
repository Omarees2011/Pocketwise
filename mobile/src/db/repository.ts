import * as SQLite from 'expo-sqlite';
import { createEmptyState } from '../engine/demoData';
import {
  Account,
  AppNotification,
  AssistantMessage,
  Category,
  GoalContribution,
  IncomeSource,
  MonthlySnapshot,
  PocketwiseState,
  ReceiptRecord,
  RecurringRule,
  SavingsGoal,
  Transaction,
} from '../types/finance';
import { runSqliteMigrations, SqliteExecutor } from './migrations';
import {
  reassignAndDeleteCategoryWithDb,
  validatePocketwiseState,
} from './stateValidation';

export { validatePocketwiseState };

const DB_NAME = 'pocketwise.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await runSqliteMigrations(db as unknown as SqliteExecutor);
      return db;
    })();
  }
  return dbPromise;
}



export async function loadPocketwiseState(dbArg?: SqliteExecutor): Promise<PocketwiseState> {
  const db = dbArg ?? ((await getDatabase()) as unknown as SqliteExecutor);

  const settingsRows = await db.getAllAsync<{
    currency: string;
    theme: string;
    hide_balances: number;
    biometric_lock_enabled: number;
    has_pin_configured: number;
    ai_data_sharing_enabled: number;
    ai_consent_asked: number;
    onboarding_completed: number;
    is_demo_mode: number;
    active_month: string;
    last_rollover_month: string;
    notif_budget_thresholds: number;
    notif_recurring_reminders: number;
    notif_weekly_reports: number;
    notif_savings_milestones: number;
    notif_monthly_summaries: number;
  }>('SELECT * FROM app_settings WHERE id = 1;');

  if (settingsRows.length === 0) {
    const empty = createEmptyState({ onboardingCompleted: false });
    await persistFullState(empty, db);
    return empty;
  }

  const s = settingsRows[0];

  const accountsRows = await db.getAllAsync<{
    id: string;
    name: string;
    type: Account['type'];
    initial_balance_halalas: number;
    created_at: string;
  }>('SELECT * FROM accounts ORDER BY created_at ASC;');

  const incomeRows = await db.getAllAsync<{
    id: string;
    name: string;
    default_amount_halalas: number;
    frequency: IncomeSource['frequency'];
    account_id: string;
    is_active: number;
  }>('SELECT * FROM income_sources;');

  const categoryRows = await db.getAllAsync<{
    id: string;
    name: string;
    icon: Category['icon'];
    color: string;
    archived: number;
    is_default: number;
    sort_order: number;
  }>('SELECT * FROM categories ORDER BY sort_order ASC;');

  const goalRows = await db.getAllAsync<{
    id: string;
    name: string;
    target_amount_halalas: number;
    saved_amount_halalas: number;
    deadline: string | null;
    icon: SavingsGoal['icon'];
    color: string;
    completed: number;
    created_at: string;
    completed_at: string | null;
  }>('SELECT * FROM goals ORDER BY created_at DESC;');

  const receiptRows = await db.getAllAsync<{
    id: string;
    image_uri: string | null;
    merchant: string;
    date: string;
    total_halalas: number;
    suggested_category_id: string;
    note: string | null;
    confidence: number;
    created_at: string;
  }>('SELECT * FROM receipts ORDER BY created_at DESC;');

  const ruleRows = await db.getAllAsync<{
    id: string;
    title: string;
    type: RecurringRule['type'];
    amount_halalas: number;
    category_id: string;
    account_id: string;
    goal_id: string | null;
    merchant: string;
    interval: RecurringRule['interval'];
    custom_interval_days: number | null;
    next_due_date: string;
    paused: number;
    last_processed_key: string | null;
    created_at: string;
  }>('SELECT * FROM recurring_rules ORDER BY next_due_date ASC;');

  const txRows = await db.getAllAsync<{
    id: string;
    type: Transaction['type'];
    amount_halalas: number;
    description: string;
    category_id: string;
    date: string;
    merchant: string;
    note: string | null;
    receipt_id: string | null;
    account_id: string;
    goal_id: string | null;
    recurring_rule_id: string | null;
    recurring_occurrence_key: string | null;
    created_at: string;
    updated_at: string;
  }>('SELECT * FROM transactions ORDER BY date DESC, created_at DESC;');

  const gcRows = await db.getAllAsync<{
    id: string;
    goal_id: string;
    type: GoalContribution['type'];
    amount_halalas: number;
    date: string;
    note: string | null;
    transaction_id: string;
    created_at: string;
  }>('SELECT * FROM goal_contributions ORDER BY date DESC;');

  const budgetRows = await db.getAllAsync<{
    monthly_overall_limit_halalas: number;
    rollover_enabled: number;
    thresholds_json: string;
  }>('SELECT * FROM budget_config WHERE id = 1;');

  const catBudgetRows = await db.getAllAsync<{
    category_id: string;
    limit_halalas: number;
  }>('SELECT * FROM category_budgets;');

  const rolloverRows = await db.getAllAsync<{
    month: string;
    carry_halalas: number;
  }>('SELECT * FROM monthly_rollovers;');

  const notifRows = await db.getAllAsync<{
    id: string;
    kind: AppNotification['kind'];
    title: string;
    message: string;
    date: string;
    read: number;
    dedupe_key: string;
  }>('SELECT * FROM notifications ORDER BY date DESC;');

  const snapshotRows = await db.getAllAsync<{
    month: string;
    income_halalas: number;
    expense_halalas: number;
    refund_halalas: number;
    net_savings_transfer_halalas: number;
    ending_available_balance_halalas: number;
    ending_savings_balance_halalas: number;
    budget_limit_halalas: number;
    budget_rollover_carried_halalas: number;
    generated_at: string;
  }>('SELECT * FROM monthly_snapshots ORDER BY month DESC;');

  const msgRows = await db.getAllAsync<{
    id: string;
    role: AssistantMessage['role'];
    text: string;
    timestamp: string;
    source: AssistantMessage['source'] | null;
    cards_json: string | null;
  }>('SELECT * FROM assistant_messages;');

  const categoryBudgets: Record<string, number> = {};
  for (const row of catBudgetRows) {
    categoryBudgets[row.category_id] = row.limit_halalas;
  }

  const monthlyRolloverAdjustments: Record<string, number> = {};
  for (const row of rolloverRows) {
    monthlyRolloverAdjustments[row.month] = row.carry_halalas;
  }

  const budgetRow = budgetRows[0];
  let thresholds = [50, 75, 90, 100];
  if (budgetRow?.thresholds_json) {
    try {
      const parsed = JSON.parse(budgetRow.thresholds_json);
      if (Array.isArray(parsed)) thresholds = parsed;
    } catch {
      // default
    }
  }

  return {
    version: 1,
    settings: {
      currency: s.currency as PocketwiseState['settings']['currency'],
      theme: s.theme as PocketwiseState['settings']['theme'],
      hideBalances: Boolean(s.hide_balances),
      biometricLockEnabled: Boolean(s.biometric_lock_enabled),
      hasPinConfigured: Boolean(s.has_pin_configured),
      aiDataSharingEnabled: Boolean(s.ai_data_sharing_enabled),
      aiConsentAsked: Boolean(s.ai_consent_asked),
      onboardingCompleted: Boolean(s.onboarding_completed),
      isDemoMode: Boolean(s.is_demo_mode),
      activeMonth: s.active_month,
      lastRolloverMonth: s.last_rollover_month,
      notifications: {
        budgetThresholds: Boolean(s.notif_budget_thresholds),
        recurringReminders: Boolean(s.notif_recurring_reminders),
        weeklyReports: Boolean(s.notif_weekly_reports),
        savingsMilestones: Boolean(s.notif_savings_milestones),
        monthlySummaries: Boolean(s.notif_monthly_summaries),
      },
    },
    accounts: accountsRows.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      initialBalanceHalalas: a.initial_balance_halalas,
      createdAt: a.created_at,
    })),
    incomeSources: incomeRows.map((inc) => ({
      id: inc.id,
      name: inc.name,
      defaultAmountHalalas: inc.default_amount_halalas,
      frequency: inc.frequency,
      accountId: inc.account_id,
      isActive: Boolean(inc.is_active),
    })),
    categories: categoryRows.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      color: c.color,
      archived: Boolean(c.archived),
      isDefault: Boolean(c.is_default),
      sortOrder: c.sort_order,
    })),
    goals: goalRows.map((g) => ({
      id: g.id,
      name: g.name,
      targetAmountHalalas: g.target_amount_halalas,
      savedAmountHalalas: g.saved_amount_halalas,
      deadline: g.deadline ?? undefined,
      icon: g.icon,
      color: g.color,
      completed: Boolean(g.completed),
      createdAt: g.created_at,
      completedAt: g.completed_at ?? undefined,
    })),
    receipts: receiptRows.map((r) => ({
      id: r.id,
      imageUri: r.image_uri ?? undefined,
      merchant: r.merchant,
      date: r.date,
      totalHalalas: r.total_halalas,
      suggestedCategoryId: r.suggested_category_id,
      note: r.note ?? undefined,
      confidence: r.confidence,
      createdAt: r.created_at,
    })),
    recurringRules: ruleRows.map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      amountHalalas: r.amount_halalas,
      categoryId: r.category_id,
      accountId: r.account_id,
      goalId: r.goal_id ?? undefined,
      merchant: r.merchant,
      interval: r.interval,
      customIntervalDays: r.custom_interval_days ?? undefined,
      nextDueDate: r.next_due_date,
      paused: Boolean(r.paused),
      lastProcessedKey: r.last_processed_key ?? undefined,
      createdAt: r.created_at,
    })),
    transactions: txRows.map((t) => ({
      id: t.id,
      type: t.type,
      amountHalalas: t.amount_halalas,
      description: t.description,
      categoryId: t.category_id,
      date: t.date,
      merchant: t.merchant,
      note: t.note ?? undefined,
      receiptId: t.receipt_id ?? undefined,
      accountId: t.account_id,
      goalId: t.goal_id ?? undefined,
      recurringRuleId: t.recurring_rule_id ?? undefined,
      recurringOccurrenceKey: t.recurring_occurrence_key ?? undefined,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    })),
    goalContributions: gcRows.map((gc) => ({
      id: gc.id,
      goalId: gc.goal_id,
      type: gc.type,
      amountHalalas: gc.amount_halalas,
      date: gc.date,
      note: gc.note ?? undefined,
      transactionId: gc.transaction_id,
      createdAt: gc.created_at,
    })),
    budget: {
      monthlyOverallLimitHalalas: budgetRow?.monthly_overall_limit_halalas ?? 0,
      rolloverEnabled: Boolean(budgetRow?.rollover_enabled),
      thresholds,
      categoryBudgets,
      monthlyRolloverAdjustments,
    },
    notifications: notifRows.map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      message: n.message,
      date: n.date,
      read: Boolean(n.read),
      dedupeKey: n.dedupe_key,
    })),
    monthlySnapshots: snapshotRows.map((sn) => ({
      month: sn.month,
      incomeHalalas: sn.income_halalas,
      expenseHalalas: sn.expense_halalas,
      refundHalalas: sn.refund_halalas,
      netSavingsTransferHalalas: sn.net_savings_transfer_halalas,
      endingAvailableBalanceHalalas: sn.ending_available_balance_halalas,
      endingSavingsBalanceHalalas: sn.ending_savings_balance_halalas,
      budgetLimitHalalas: sn.budget_limit_halalas,
      budgetRolloverCarriedHalalas: sn.budget_rollover_carried_halalas,
      generatedAt: sn.generated_at,
    })),
    assistantHistory: msgRows.map((m) => {
      let cards: AssistantMessage['cards'];
      if (m.cards_json) {
        try {
          const parsed = JSON.parse(m.cards_json);
          if (Array.isArray(parsed)) cards = parsed;
        } catch {
          cards = undefined;
        }
      }
      return {
        id: m.id,
        role: m.role,
        text: m.text,
        timestamp: m.timestamp,
        source: m.source ?? undefined,
        cards,
      };
    }),
  };
}

/**
 * Atomically persists the validated state to SQLite inside a single transaction
 * with automatic rollback if any constraint or validation check fails.
 */
export async function persistFullState(
  state: PocketwiseState,
  dbArg?: SqliteExecutor
): Promise<void> {
  validatePocketwiseState(state);
  const db = dbArg ?? ((await getDatabase()) as unknown as SqliteExecutor);
  await db.execAsync('PRAGMA foreign_keys = ON;');

  await db.withTransactionAsync(async () => {
    await db.execAsync('DELETE FROM assistant_messages;');
    await db.execAsync('DELETE FROM monthly_snapshots;');
    await db.execAsync('DELETE FROM notifications;');
    await db.execAsync('DELETE FROM monthly_rollovers;');
    await db.execAsync('DELETE FROM category_budgets;');
    await db.execAsync('DELETE FROM budget_config;');
    await db.execAsync('DELETE FROM goal_contributions;');
    await db.execAsync('DELETE FROM transactions;');
    await db.execAsync('DELETE FROM recurring_rules;');
    await db.execAsync('DELETE FROM receipts;');
    await db.execAsync('DELETE FROM goals;');
    await db.execAsync('DELETE FROM income_sources;');
    await db.execAsync('DELETE FROM categories;');
    await db.execAsync('DELETE FROM accounts;');
    await db.execAsync('DELETE FROM app_settings;');

    const st = state.settings;
    await db.runAsync(
      `INSERT INTO app_settings (
        id, currency, theme, hide_balances, biometric_lock_enabled, has_pin_configured,
        ai_data_sharing_enabled, ai_consent_asked, onboarding_completed, is_demo_mode,
        active_month, last_rollover_month,
        notif_budget_thresholds, notif_recurring_reminders, notif_weekly_reports,
        notif_savings_milestones, notif_monthly_summaries
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        st.currency,
        st.theme,
        st.hideBalances ? 1 : 0,
        st.biometricLockEnabled ? 1 : 0,
        st.hasPinConfigured ? 1 : 0,
        st.aiDataSharingEnabled ? 1 : 0,
        st.aiConsentAsked ? 1 : 0,
        st.onboardingCompleted ? 1 : 0,
        st.isDemoMode ? 1 : 0,
        st.activeMonth,
        st.lastRolloverMonth,
        st.notifications.budgetThresholds ? 1 : 0,
        st.notifications.recurringReminders ? 1 : 0,
        st.notifications.weeklyReports ? 1 : 0,
        st.notifications.savingsMilestones ? 1 : 0,
        st.notifications.monthlySummaries ? 1 : 0,
      ]
    );

    for (const acc of state.accounts) {
      await db.runAsync(
        `INSERT INTO accounts (id, name, type, initial_balance_halalas, created_at) VALUES (?, ?, ?, ?, ?);`,
        [acc.id, acc.name, acc.type, Math.round(acc.initialBalanceHalalas), acc.createdAt]
      );
    }

    for (const src of state.incomeSources) {
      await db.runAsync(
        `INSERT INTO income_sources (id, name, default_amount_halalas, frequency, account_id, is_active) VALUES (?, ?, ?, ?, ?, ?);`,
        [
          src.id,
          src.name,
          Math.round(src.defaultAmountHalalas),
          src.frequency,
          src.accountId,
          src.isActive ? 1 : 0,
        ]
      );
    }

    for (const cat of state.categories) {
      await db.runAsync(
        `INSERT INTO categories (id, name, icon, color, archived, is_default, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [
          cat.id,
          cat.name,
          cat.icon,
          cat.color,
          cat.archived ? 1 : 0,
          cat.isDefault ? 1 : 0,
          cat.sortOrder,
        ]
      );
    }

    for (const g of state.goals) {
      await db.runAsync(
        `INSERT INTO goals (id, name, target_amount_halalas, saved_amount_halalas, deadline, icon, color, completed, created_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          g.id,
          g.name,
          Math.round(g.targetAmountHalalas),
          Math.round(g.savedAmountHalalas),
          g.deadline ?? null,
          g.icon,
          g.color,
          g.completed ? 1 : 0,
          g.createdAt,
          g.completedAt ?? null,
        ]
      );
    }

    for (const r of state.receipts) {
      await db.runAsync(
        `INSERT INTO receipts (id, image_uri, merchant, date, total_halalas, suggested_category_id, note, confidence, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          r.id,
          r.imageUri ?? null,
          r.merchant,
          r.date,
          Math.round(r.totalHalalas),
          r.suggestedCategoryId,
          r.note ?? null,
          r.confidence,
          r.createdAt,
        ]
      );
    }

    for (const rule of state.recurringRules) {
      await db.runAsync(
        `INSERT INTO recurring_rules (id, title, type, amount_halalas, category_id, account_id, goal_id, merchant, interval, custom_interval_days, next_due_date, paused, last_processed_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          rule.id,
          rule.title,
          rule.type,
          Math.round(rule.amountHalalas),
          rule.categoryId,
          rule.accountId,
          rule.goalId ?? null,
          rule.merchant,
          rule.interval,
          rule.customIntervalDays ?? null,
          rule.nextDueDate,
          rule.paused ? 1 : 0,
          rule.lastProcessedKey ?? null,
          rule.createdAt,
        ]
      );
    }

    for (const tx of state.transactions) {
      await db.runAsync(
        `INSERT INTO transactions (id, type, amount_halalas, description, category_id, date, merchant, note, receipt_id, account_id, goal_id, recurring_rule_id, recurring_occurrence_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          tx.id,
          tx.type,
          Math.round(tx.amountHalalas),
          tx.description,
          tx.categoryId,
          tx.date,
          tx.merchant,
          tx.note ?? null,
          tx.receiptId ?? null,
          tx.accountId,
          tx.goalId ?? null,
          tx.recurringRuleId ?? null,
          tx.recurringOccurrenceKey ?? null,
          tx.createdAt,
          tx.updatedAt,
        ]
      );
    }

    for (const gc of state.goalContributions) {
      await db.runAsync(
        `INSERT INTO goal_contributions (id, goal_id, type, amount_halalas, date, note, transaction_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          gc.id,
          gc.goalId,
          gc.type,
          Math.round(gc.amountHalalas),
          gc.date,
          gc.note ?? null,
          gc.transactionId,
          gc.createdAt,
        ]
      );
    }

    await db.runAsync(
      `INSERT INTO budget_config (id, monthly_overall_limit_halalas, rollover_enabled, thresholds_json) VALUES (1, ?, ?, ?);`,
      [
        Math.round(state.budget.monthlyOverallLimitHalalas),
        state.budget.rolloverEnabled ? 1 : 0,
        JSON.stringify(state.budget.thresholds),
      ]
    );

    for (const [catId, limit] of Object.entries(state.budget.categoryBudgets)) {
      await db.runAsync(
        `INSERT INTO category_budgets (category_id, limit_halalas) VALUES (?, ?);`,
        [catId, Math.round(limit)]
      );
    }

    for (const [month, carry] of Object.entries(state.budget.monthlyRolloverAdjustments)) {
      await db.runAsync(
        `INSERT INTO monthly_rollovers (month, carry_halalas) VALUES (?, ?);`,
        [month, Math.round(carry)]
      );
    }

    for (const n of state.notifications) {
      await db.runAsync(
        `INSERT OR IGNORE INTO notifications (id, kind, title, message, date, read, dedupe_key) VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [n.id, n.kind, n.title, n.message, n.date, n.read ? 1 : 0, n.dedupeKey]
      );
    }

    for (const sn of state.monthlySnapshots) {
      await db.runAsync(
        `INSERT INTO monthly_snapshots (month, income_halalas, expense_halalas, refund_halalas, net_savings_transfer_halalas, ending_available_balance_halalas, ending_savings_balance_halalas, budget_limit_halalas, budget_rollover_carried_halalas, generated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          sn.month,
          Math.round(sn.incomeHalalas),
          Math.round(sn.expenseHalalas),
          Math.round(sn.refundHalalas),
          Math.round(sn.netSavingsTransferHalalas),
          Math.round(sn.endingAvailableBalanceHalalas),
          Math.round(sn.endingSavingsBalanceHalalas),
          Math.round(sn.budgetLimitHalalas),
          Math.round(sn.budgetRolloverCarriedHalalas),
          sn.generatedAt,
        ]
      );
    }

    for (const msg of state.assistantHistory) {
      await db.runAsync(
        `INSERT INTO assistant_messages (id, role, text, timestamp, source, cards_json) VALUES (?, ?, ?, ?, ?, ?);`,
        [
          msg.id,
          msg.role,
          msg.text,
          msg.timestamp,
          msg.source ?? null,
          msg.cards ? JSON.stringify(msg.cards) : null,
        ]
      );
    }
  });
}

/**
 * Performs safe category reassignment + deletion atomically inside SQLite
 * so foreign keys are never violated and historical transactions remain valid.
 */
export async function reassignAndDeleteCategorySql(
  sourceCategoryId: string,
  targetCategoryId: string,
  dbArg?: SqliteExecutor
): Promise<void> {
  const db = dbArg ?? ((await getDatabase()) as unknown as SqliteExecutor);
  await reassignAndDeleteCategoryWithDb(sourceCategoryId, targetCategoryId, db);
}
