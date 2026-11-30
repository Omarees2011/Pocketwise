import {
  AppNotification,
  Category,
  MonthlySnapshot,
  PocketwiseState,
  RecurringRule,
  SavingsGoal,
  Transaction,
} from '../types/finance';
import {
  addDaysToDateString,
  addIntervalToDateString,
  daysBetweenDateStrings,
  formatMoney,
  getMonthKey,
  getTodayDateString,
  shiftMonthKey,
} from '../utils/money';

export interface AccountBalances {
  availableBalanceHalalas: number;
  savingsBalanceHalalas: number;
  totalNetWorthHalalas: number;
  byAccountId: Record<string, number>;
}

export function computeBalances(state: PocketwiseState): AccountBalances {
  const byAccountId: Record<string, number> = {};
  let availableInitial = 0;
  let savingsInitial = 0;

  for (const acc of state.accounts) {
    byAccountId[acc.id] = acc.initialBalanceHalalas;
    if (acc.type === 'savings') {
      savingsInitial += acc.initialBalanceHalalas;
    } else {
      availableInitial += acc.initialBalanceHalalas;
    }
  }

  let availableDelta = 0;
  let savingsDelta = 0;
  const savingsAccountId = state.accounts.find((a) => a.type === 'savings')?.id;

  for (const tx of state.transactions) {
    const amt = Math.round(tx.amountHalalas);
    if (tx.type === 'income') {
      availableDelta += amt;
      byAccountId[tx.accountId] = (byAccountId[tx.accountId] ?? 0) + amt;
    } else if (tx.type === 'expense') {
      availableDelta -= amt;
      byAccountId[tx.accountId] = (byAccountId[tx.accountId] ?? 0) - amt;
    } else if (tx.type === 'refund') {
      availableDelta += amt;
      byAccountId[tx.accountId] = (byAccountId[tx.accountId] ?? 0) + amt;
    } else if (tx.type === 'savings_contribution') {
      availableDelta -= amt;
      savingsDelta += amt;
      byAccountId[tx.accountId] = (byAccountId[tx.accountId] ?? 0) - amt;
      if (savingsAccountId) {
        byAccountId[savingsAccountId] = (byAccountId[savingsAccountId] ?? 0) + amt;
      }
    } else if (tx.type === 'savings_withdrawal') {
      availableDelta += amt;
      savingsDelta -= amt;
      byAccountId[tx.accountId] = (byAccountId[tx.accountId] ?? 0) + amt;
      if (savingsAccountId) {
        byAccountId[savingsAccountId] = (byAccountId[savingsAccountId] ?? 0) - amt;
      }
    }
  }

  const availableBalanceHalalas = availableInitial + availableDelta;
  const savingsBalanceHalalas = Math.max(0, savingsInitial + savingsDelta);
  return {
    availableBalanceHalalas,
    savingsBalanceHalalas,
    totalNetWorthHalalas: availableBalanceHalalas + savingsBalanceHalalas,
    byAccountId,
  };
}

export interface CategorySpendItem {
  category: Category;
  spentHalalas: number;
  budgetHalalas: number;
  remainingHalalas: number;
  percentUsed: number;
  transactionCount: number;
}

export interface MonthlySummary {
  month: string;
  incomeHalalas: number;
  grossExpenseHalalas: number;
  refundHalalas: number;
  netExpenseHalalas: number;
  savingsContributionHalalas: number;
  savingsWithdrawalHalalas: number;
  netSavingsTransferHalalas: number;
  baseBudgetLimitHalalas: number;
  rolloverBonusHalalas: number;
  effectiveBudgetLimitHalalas: number;
  remainingBudgetHalalas: number;
  budgetPercentUsed: number;
  categoryBreakdown: CategorySpendItem[];
  transactionCount: number;
}

export function computeMonthlySummary(state: PocketwiseState, month: string): MonthlySummary {
  const monthTxs = state.transactions.filter((tx) => getMonthKey(tx.date) === month);

  let incomeHalalas = 0;
  let grossExpenseHalalas = 0;
  let refundHalalas = 0;
  let savingsContributionHalalas = 0;
  let savingsWithdrawalHalalas = 0;

  const spentByCategory: Record<string, number> = {};
  const countByCategory: Record<string, number> = {};

  for (const tx of monthTxs) {
    const amt = Math.round(tx.amountHalalas);
    if (tx.type === 'income') {
      incomeHalalas += amt;
    } else if (tx.type === 'expense') {
      grossExpenseHalalas += amt;
      spentByCategory[tx.categoryId] = (spentByCategory[tx.categoryId] ?? 0) + amt;
      countByCategory[tx.categoryId] = (countByCategory[tx.categoryId] ?? 0) + 1;
    } else if (tx.type === 'refund') {
      refundHalalas += amt;
      spentByCategory[tx.categoryId] = (spentByCategory[tx.categoryId] ?? 0) - amt;
    } else if (tx.type === 'savings_contribution') {
      savingsContributionHalalas += amt;
    } else if (tx.type === 'savings_withdrawal') {
      savingsWithdrawalHalalas += amt;
    }
  }

  const netExpenseHalalas = Math.max(0, grossExpenseHalalas - refundHalalas);
  const netSavingsTransferHalalas = savingsContributionHalalas - savingsWithdrawalHalalas;

  const baseBudgetLimitHalalas = Math.max(0, state.budget.monthlyOverallLimitHalalas);
  const rolloverBonusHalalas = state.budget.rolloverEnabled
    ? Math.max(0, state.budget.monthlyRolloverAdjustments[month] ?? 0)
    : 0;
  const effectiveBudgetLimitHalalas = baseBudgetLimitHalalas + rolloverBonusHalalas;
  const remainingBudgetHalalas = effectiveBudgetLimitHalalas - netExpenseHalalas;
  const budgetPercentUsed =
    effectiveBudgetLimitHalalas > 0
      ? Math.round((netExpenseHalalas / effectiveBudgetLimitHalalas) * 100)
      : 0;

  const categoryBreakdown: CategorySpendItem[] = state.categories
    .filter((cat) => !cat.archived || (spentByCategory[cat.id] ?? 0) > 0)
    .map((category) => {
      const spentHalalas = Math.max(0, spentByCategory[category.id] ?? 0);
      const budgetHalalas = Math.max(0, state.budget.categoryBudgets[category.id] ?? 0);
      const remainingHalalas = budgetHalalas - spentHalalas;
      const percentUsed =
        budgetHalalas > 0 ? Math.round((spentHalalas / budgetHalalas) * 100) : 0;
      return {
        category,
        spentHalalas,
        budgetHalalas,
        remainingHalalas,
        percentUsed,
        transactionCount: countByCategory[category.id] ?? 0,
      };
    })
    .sort((a, b) => b.spentHalalas - a.spentHalalas || a.category.sortOrder - b.category.sortOrder);

  return {
    month,
    incomeHalalas,
    grossExpenseHalalas,
    refundHalalas,
    netExpenseHalalas,
    savingsContributionHalalas,
    savingsWithdrawalHalalas,
    netSavingsTransferHalalas,
    baseBudgetLimitHalalas,
    rolloverBonusHalalas,
    effectiveBudgetLimitHalalas,
    remainingBudgetHalalas,
    budgetPercentUsed,
    categoryBreakdown,
    transactionCount: monthTxs.length,
  };
}

export interface DailySpendPoint {
  date: string;
  label: string;
  spentHalalas: number;
}

export interface WeeklyComparison {
  thisWeekTotalHalalas: number;
  lastWeekTotalHalalas: number;
  deltaHalalas: number;
  deltaPercent: number;
  dailyPoints: DailySpendPoint[];
}

export function computeWeeklyComparison(
  state: PocketwiseState,
  referenceDate: string = getTodayDateString()
): WeeklyComparison {
  const thisWeekDates: string[] = [];
  for (let i = 6; i >= 0; i--) {
    thisWeekDates.push(addDaysToDateString(referenceDate, -i));
  }
  const lastWeekStart = addDaysToDateString(referenceDate, -13);
  const lastWeekEnd = addDaysToDateString(referenceDate, -7);

  const byDate: Record<string, number> = {};
  for (const d of thisWeekDates) byDate[d] = 0;

  let thisWeekTotalHalalas = 0;
  let lastWeekTotalHalalas = 0;

  for (const tx of state.transactions) {
    if (tx.type !== 'expense' && tx.type !== 'refund') continue;
    const delta = tx.type === 'expense' ? tx.amountHalalas : -tx.amountHalalas;
    if (tx.date >= thisWeekDates[0] && tx.date <= referenceDate) {
      thisWeekTotalHalalas += delta;
      byDate[tx.date] = (byDate[tx.date] ?? 0) + delta;
    } else if (tx.date >= lastWeekStart && tx.date <= lastWeekEnd) {
      lastWeekTotalHalalas += delta;
    }
  }

  thisWeekTotalHalalas = Math.max(0, thisWeekTotalHalalas);
  lastWeekTotalHalalas = Math.max(0, lastWeekTotalHalalas);
  const deltaHalalas = thisWeekTotalHalalas - lastWeekTotalHalalas;
  const deltaPercent =
    lastWeekTotalHalalas > 0
      ? Math.round((deltaHalalas / lastWeekTotalHalalas) * 100)
      : thisWeekTotalHalalas > 0
        ? 100
        : 0;

  const dailyPoints: DailySpendPoint[] = thisWeekDates.map((date) => {
    const [y, m, d] = date.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return {
      date,
      label: dt.toLocaleDateString('en-US', { weekday: 'short' }),
      spentHalalas: Math.max(0, byDate[date] ?? 0),
    };
  });

  return {
    thisWeekTotalHalalas,
    lastWeekTotalHalalas,
    deltaHalalas,
    deltaPercent,
    dailyPoints,
  };
}

export function estimateGoalCompletion(
  goal: SavingsGoal,
  state: PocketwiseState,
  today: string = getTodayDateString()
): {
  progressPercent: number;
  remainingHalalas: number;
  monthlyPaceHalalas: number;
  estimatedMonths: number | null;
  estimatedDate: string | null;
} {
  const remainingHalalas = Math.max(0, goal.targetAmountHalalas - goal.savedAmountHalalas);
  const progressPercent =
    goal.targetAmountHalalas > 0
      ? Math.min(100, Math.round((goal.savedAmountHalalas / goal.targetAmountHalalas) * 100))
      : 0;

  if (goal.completed || remainingHalalas === 0) {
    return {
      progressPercent: 100,
      remainingHalalas: 0,
      monthlyPaceHalalas: 0,
      estimatedMonths: 0,
      estimatedDate: goal.completedAt ?? today,
    };
  }

  // Estimate pace from active recurring savings rules for this goal or historical contributions
  const recurringPace = state.recurringRules
    .filter((r) => !r.paused && r.type === 'savings_contribution' && r.goalId === goal.id)
    .reduce((sum, r) => {
      if (r.interval === 'monthly') return sum + r.amountHalalas;
      if (r.interval === 'weekly') return sum + r.amountHalalas * 4;
      if (r.interval === 'daily') return sum + r.amountHalalas * 30;
      if (r.interval === 'yearly') return sum + Math.round(r.amountHalalas / 12);
      const days = Math.max(1, r.customIntervalDays ?? 30);
      return sum + Math.round((r.amountHalalas * 30) / days);
    }, 0);

  const contribs = state.goalContributions.filter((c) => c.goalId === goal.id && c.type === 'contribution');
  let historicalMonthlyPace = 0;
  if (contribs.length > 0) {
    const totalContribs = contribs.reduce((s, c) => s + c.amountHalalas, 0);
    const earliest = contribs.reduce((min, c) => (c.date < min ? c.date : min), contribs[0].date);
    const spanDays = Math.max(30, daysBetweenDateStrings(earliest, today));
    historicalMonthlyPace = Math.round((totalContribs / spanDays) * 30);
  }

  const monthlyPaceHalalas = recurringPace > 0 ? recurringPace : historicalMonthlyPace;
  if (monthlyPaceHalalas <= 0) {
    return {
      progressPercent,
      remainingHalalas,
      monthlyPaceHalalas: 0,
      estimatedMonths: null,
      estimatedDate: null,
    };
  }

  const estimatedMonths = Math.ceil(remainingHalalas / monthlyPaceHalalas);
  const estimatedDate = addDaysToDateString(today, estimatedMonths * 30);

  return {
    progressPercent,
    remainingHalalas,
    monthlyPaceHalalas,
    estimatedMonths,
    estimatedDate,
  };
}

/**
 * Processes due recurring rules up to `asOfDate` without ever creating duplicate occurrences.
 */
export function processDueRecurringRules(
  state: PocketwiseState,
  asOfDate: string = getTodayDateString()
): { state: PocketwiseState; createdCount: number } {
  let createdCount = 0;
  const existingKeys = new Set(
    state.transactions.map((t) => t.recurringOccurrenceKey).filter((k): k is string => Boolean(k))
  );

  const newTransactions: Transaction[] = [];
  const newContributions = [...state.goalContributions];
  const updatedGoals = state.goals.map((g) => ({ ...g }));
  const newNotifications: AppNotification[] = [...state.notifications];

  const updatedRules: RecurringRule[] = state.recurringRules.map((rule) => {
    if (rule.paused) return rule;
    let nextDue = rule.nextDueDate;
    let lastKey = rule.lastProcessedKey;
    let guard = 0;

    while (nextDue <= asOfDate && guard < 24) {
      guard += 1;
      const occurrenceKey = `${rule.id}::${nextDue}`;
      if (!existingKeys.has(occurrenceKey)) {
        existingKeys.add(occurrenceKey);
        const txId = `tx-rec-${rule.id}-${nextDue}-${Math.random().toString(36).slice(2, 6)}`;
        newTransactions.push({
          id: txId,
          type: rule.type,
          amountHalalas: rule.amountHalalas,
          description: rule.title,
          categoryId: rule.categoryId,
          date: nextDue,
          merchant: rule.merchant,
          note: `Recurring (${rule.interval})`,
          accountId: rule.accountId,
          goalId: rule.goalId,
          recurringRuleId: rule.id,
          recurringOccurrenceKey: occurrenceKey,
          createdAt: nextDue,
          updatedAt: nextDue,
        });

        if (rule.type === 'savings_contribution' && rule.goalId) {
          const targetGoal = updatedGoals.find((g) => g.id === rule.goalId);
          if (targetGoal) {
            targetGoal.savedAmountHalalas += rule.amountHalalas;
            if (targetGoal.savedAmountHalalas >= targetGoal.targetAmountHalalas) {
              targetGoal.completed = true;
              targetGoal.completedAt = targetGoal.completedAt ?? nextDue;
            }
            newContributions.push({
              id: `gc-rec-${txId}`,
              goalId: targetGoal.id,
              type: 'contribution',
              amountHalalas: rule.amountHalalas,
              date: nextDue,
              note: `Recurring: ${rule.title}`,
              transactionId: txId,
              createdAt: nextDue,
            });
          }
        }

        if (state.settings.notifications.recurringReminders) {
          const dedupeKey = `rec-notif::${occurrenceKey}`;
          if (!newNotifications.some((n) => n.dedupeKey === dedupeKey)) {
            newNotifications.unshift({
              id: `notif-${txId}`,
              kind: 'recurring',
              title: `${rule.title} processed`,
              message: `${formatMoney(rule.amountHalalas, state.settings.currency)} scheduled on ${nextDue}.`,
              date: nextDue,
              read: false,
              dedupeKey,
            });
          }
        }

        createdCount += 1;
      }

      lastKey = occurrenceKey;
      nextDue = addIntervalToDateString(nextDue, rule.interval, rule.customIntervalDays);
    }

    return {
      ...rule,
      nextDueDate: nextDue,
      lastProcessedKey: lastKey,
    };
  });

  if (createdCount === 0) {
    return { state, createdCount: 0 };
  }

  return {
    createdCount,
    state: {
      ...state,
      transactions: [...newTransactions, ...state.transactions].sort((a, b) =>
        b.date.localeCompare(a.date)
      ),
      goals: updatedGoals,
      goalContributions: newContributions,
      recurringRules: updatedRules,
      notifications: newNotifications.slice(0, 40),
    },
  };
}

/**
 * Runs monthly rollover up to `targetMonth`, preserving all transaction history,
 * generating a snapshot of each completed month, carrying forward actual balances,
 * and applying budget rollover ONLY when `budget.rolloverEnabled` is true.
 */
export function runMonthlyRollover(
  inputState: PocketwiseState,
  targetMonth: string
): { state: PocketwiseState; rolledMonths: number } {
  let state = inputState;
  let cursor = state.settings.lastRolloverMonth || targetMonth;
  let rolledMonths = 0;

  while (cursor < targetMonth && rolledMonths < 12) {
    const nextMonth = shiftMonthKey(cursor, 1);
    const prevSummary = computeMonthlySummary(state, cursor);
    const balances = computeBalances(state);

    // Budget rollover is strictly separate from available-balance rollover
    const rolloverCarriedHalalas = state.budget.rolloverEnabled
      ? Math.max(0, prevSummary.remainingBudgetHalalas)
      : 0;

    const snapshot: MonthlySnapshot = {
      month: cursor,
      incomeHalalas: prevSummary.incomeHalalas,
      expenseHalalas: prevSummary.grossExpenseHalalas,
      refundHalalas: prevSummary.refundHalalas,
      netSavingsTransferHalalas: prevSummary.netSavingsTransferHalalas,
      endingAvailableBalanceHalalas: balances.availableBalanceHalalas,
      endingSavingsBalanceHalalas: balances.savingsBalanceHalalas,
      budgetLimitHalalas: prevSummary.effectiveBudgetLimitHalalas,
      budgetRolloverCarriedHalalas: rolloverCarriedHalalas,
      generatedAt: getTodayDateString(),
    };

    const existingSnapshots = state.monthlySnapshots.filter((s) => s.month !== cursor);
    const nextRolloverMap = { ...state.budget.monthlyRolloverAdjustments };
    if (rolloverCarriedHalalas > 0) {
      nextRolloverMap[nextMonth] = rolloverCarriedHalalas;
    }

    const notifications = [...state.notifications];
    if (state.settings.notifications.monthlySummaries) {
      const dedupeKey = `summary::${cursor}`;
      if (!notifications.some((n) => n.dedupeKey === dedupeKey)) {
        notifications.unshift({
          id: `notif-roll-${cursor}`,
          kind: 'monthly_summary',
          title: `${cursor} summary generated`,
          message: `Income ${formatMoney(prevSummary.incomeHalalas, state.settings.currency)} · Spent ${formatMoney(prevSummary.netExpenseHalalas, state.settings.currency)} · Saved ${formatMoney(prevSummary.netSavingsTransferHalalas, state.settings.currency)}.`,
          date: getTodayDateString(),
          read: false,
          dedupeKey,
        });
      }
    }

    state = {
      ...state,
      settings: {
        ...state.settings,
        lastRolloverMonth: nextMonth,
        activeMonth: nextMonth,
      },
      budget: {
        ...state.budget,
        monthlyRolloverAdjustments: nextRolloverMap,
      },
      monthlySnapshots: [snapshot, ...existingSnapshots].sort((a, b) =>
        b.month.localeCompare(a.month)
      ),
      notifications: notifications.slice(0, 40),
    };

    // Process recurring rules due through end of nextMonth or today
    const [ny, nm] = nextMonth.split('-').map(Number);
    const nextMonthEnd = `${nextMonth}-${String(new Date(ny, nm, 0).getDate()).padStart(2, '0')}`;
    const today = getTodayDateString();
    const asOf = nextMonthEnd <= today ? nextMonthEnd : today;
    state = processDueRecurringRules(state, asOf).state;

    cursor = nextMonth;
    rolledMonths += 1;
  }

  return { state, rolledMonths };
}

export function evaluateBudgetThresholdNotifications(state: PocketwiseState): PocketwiseState {
  if (!state.settings.notifications.budgetThresholds) return state;

  const month = state.settings.activeMonth;
  const summary = computeMonthlySummary(state, month);
  const sortedThresholds = [...state.budget.thresholds].sort((a, b) => b - a);
  const existingKeys = new Set(state.notifications.map((n) => n.dedupeKey));
  const newNotifs: AppNotification[] = [];

  for (const item of summary.categoryBreakdown) {
    if (item.budgetHalalas <= 0) continue;
    const crossed = sortedThresholds.find((t) => item.percentUsed >= t);
    if (!crossed) continue;

    const dedupeKey = `budget::${month}::${item.category.id}::${crossed}`;
    if (!existingKeys.has(dedupeKey)) {
      existingKeys.add(dedupeKey);
      newNotifs.push({
        id: `notif-b-${item.category.id}-${crossed}-${Date.now()}`,
        kind: 'budget_threshold',
        title: `${item.category.name} reached ${item.percentUsed}% of budget`,
        message: `Spent ${formatMoney(item.spentHalalas, state.settings.currency)} of ${formatMoney(item.budgetHalalas, state.settings.currency)}.`,
        date: getTodayDateString(),
        read: false,
        dedupeKey,
      });
    }
  }

  if (summary.effectiveBudgetLimitHalalas > 0) {
    const crossedOverall = sortedThresholds.find((t) => summary.budgetPercentUsed >= t);
    if (crossedOverall) {
      const dedupeKey = `budget::${month}::overall::${crossedOverall}`;
      if (!existingKeys.has(dedupeKey)) {
        newNotifs.push({
          id: `notif-b-all-${crossedOverall}-${Date.now()}`,
          kind: 'budget_threshold',
          title: `Monthly budget at ${summary.budgetPercentUsed}%`,
          message: `Used ${formatMoney(summary.netExpenseHalalas, state.settings.currency)} of ${formatMoney(summary.effectiveBudgetLimitHalalas, state.settings.currency)}.`,
          date: getTodayDateString(),
          read: false,
          dedupeKey,
        });
      }
    }
  }

  if (newNotifs.length === 0) return state;
  return {
    ...state,
    notifications: [...newNotifs, ...state.notifications].slice(0, 40),
  };
}

export function buildVerifiedSnapshot(state: PocketwiseState) {
  const balances = computeBalances(state);
  const activeMonth = state.settings.activeMonth;
  const prevMonth = shiftMonthKey(activeMonth, -1);
  const currentSummary = computeMonthlySummary(state, activeMonth);
  const prevSummary = computeMonthlySummary(state, prevMonth);
  const weekly = computeWeeklyComparison(state);

  return {
    currency: state.settings.currency,
    activeMonth,
    availableBalance: formatMoney(balances.availableBalanceHalalas, state.settings.currency),
    availableBalanceHalalas: balances.availableBalanceHalalas,
    savingsBalance: formatMoney(balances.savingsBalanceHalalas, state.settings.currency),
    savingsBalanceHalalas: balances.savingsBalanceHalalas,
    currentMonth: {
      income: formatMoney(currentSummary.incomeHalalas, state.settings.currency),
      expenses: formatMoney(currentSummary.netExpenseHalalas, state.settings.currency),
      savingsTransfers: formatMoney(currentSummary.netSavingsTransferHalalas, state.settings.currency),
      budgetLimit: formatMoney(currentSummary.effectiveBudgetLimitHalalas, state.settings.currency),
      remainingBudget: formatMoney(currentSummary.remainingBudgetHalalas, state.settings.currency),
      budgetPercentUsed: currentSummary.budgetPercentUsed,
      categories: currentSummary.categoryBreakdown.map((c) => ({
        name: c.category.name,
        spent: formatMoney(c.spentHalalas, state.settings.currency),
        budget: formatMoney(c.budgetHalalas, state.settings.currency),
        remaining: formatMoney(c.remainingHalalas, state.settings.currency),
        percentUsed: c.percentUsed,
      })),
    },
    previousMonth: {
      month: prevMonth,
      income: formatMoney(prevSummary.incomeHalalas, state.settings.currency),
      expenses: formatMoney(prevSummary.netExpenseHalalas, state.settings.currency),
      savingsTransfers: formatMoney(prevSummary.netSavingsTransferHalalas, state.settings.currency),
    },
    weeklyComparison: {
      thisWeek: formatMoney(weekly.thisWeekTotalHalalas, state.settings.currency),
      lastWeek: formatMoney(weekly.lastWeekTotalHalalas, state.settings.currency),
      difference: formatMoney(weekly.deltaHalalas, state.settings.currency, { showSign: true }),
      deltaPercent: weekly.deltaPercent,
    },
    goals: state.goals.map((g) => {
      const est = estimateGoalCompletion(g, state);
      return {
        name: g.name,
        saved: formatMoney(g.savedAmountHalalas, state.settings.currency),
        target: formatMoney(g.targetAmountHalalas, state.settings.currency),
        remaining: formatMoney(est.remainingHalalas, state.settings.currency),
        progressPercent: est.progressPercent,
        estimatedMonths: est.estimatedMonths,
        monthlyPace: formatMoney(est.monthlyPaceHalalas, state.settings.currency),
        completed: g.completed,
      };
    }),
    recentTransactions: state.transactions.slice(0, 15).map((tx) => ({
      date: tx.date,
      type: tx.type,
      merchant: tx.merchant,
      description: tx.description,
      amount: formatMoney(tx.amountHalalas, state.settings.currency),
      category: state.categories.find((c) => c.id === tx.categoryId)?.name ?? 'Other',
    })),
  };
}

export function buildMinimalLedgerForServer(state: PocketwiseState) {
  return {
    currency: state.settings.currency,
    activeMonth: state.settings.activeMonth,
    accounts: state.accounts.map((a) => ({
      type: a.type,
      initialBalanceHalalas: a.initialBalanceHalalas,
    })),
    categories: state.categories.map((c) => ({
      id: c.id,
      name: c.name,
    })),
    transactions: state.transactions.slice(0, 500).map((t) => ({
      type: t.type,
      amountHalalas: t.amountHalalas,
      categoryId: t.categoryId,
      date: t.date,
      merchant: t.merchant,
      goalId: t.goalId,
    })),
    budget: {
      monthlyOverallLimitHalalas: state.budget.monthlyOverallLimitHalalas,
      rolloverEnabled: state.budget.rolloverEnabled,
      categoryBudgets: state.budget.categoryBudgets,
      monthlyRolloverAdjustments: state.budget.monthlyRolloverAdjustments,
    },
    goals: state.goals.map((g) => ({
      id: g.id,
      name: g.name,
      targetAmountHalalas: g.targetAmountHalalas,
      savedAmountHalalas: g.savedAmountHalalas,
      completed: g.completed,
    })),
  };
}

export function buildTransactionsCsv(state: PocketwiseState, transactions: Transaction[]): string {
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const header = ['Date', 'Type', 'Merchant', 'Description', 'Category', 'Account', 'Amount', 'Currency', 'Note'];
  const rows = transactions.map((tx) => {
    const cat = state.categories.find((c) => c.id === tx.categoryId)?.name ?? 'Other';
    const acc = state.accounts.find((a) => a.id === tx.accountId)?.name ?? 'Wallet';
    const amountSar = (tx.amountHalalas / 100).toFixed(2);
    return [
      tx.date,
      tx.type,
      tx.merchant,
      tx.description,
      cat,
      acc,
      amountSar,
      state.settings.currency,
      tx.note ?? '',
    ]
      .map(escape)
      .join(',');
  });

  return [header.join(','), ...rows].join('\n');
}
