import { SAMPLE_RECEIPT_TEMPLATES } from './demoData';
import { AssistantInsightCard, PocketwiseState } from '../types/finance';
import { formatMoney } from './money';
import {
  computeBalances,
  computeMonthlySummary,
  computeWeeklyComparison,
  estimateGoalCompletion,
} from './calculations';

export interface LocalAssistantResponse {
  text: string;
  cards: AssistantInsightCard[];
}

export interface HomeInsight {
  title: string;
  body: string;
  tone: 'positive' | 'warning' | 'neutral';
}

export const SUGGESTED_PROMPTS: string[] = [
  'How much did I spend on food this month?',
  'Where did most of my money go?',
  'Am I exceeding any budget?',
  'How long until I reach my savings goal?',
  'How does this week compare to last week?',
  'How much can I safely allocate to savings?',
  'Give me my verified monthly snapshot',
];

export function buildHomeInsights(state: PocketwiseState): HomeInsight[] {
  const ccy = state.settings.currency;
  const activeMonth = state.settings.activeMonth;
  const summary = computeMonthlySummary(state, activeMonth);
  const weekly = computeWeeklyComparison(state);
  const insights: HomeInsight[] = [];

  if (summary.effectiveBudgetLimitHalalas > 0) {
    if (summary.budgetPercentUsed >= 100) {
      insights.push({
        title: 'Monthly Budget Exceeded',
        body: `Spending reached ${summary.budgetPercentUsed}% of your ${formatMoney(summary.effectiveBudgetLimitHalalas, ccy)} plan.`,
        tone: 'warning',
      });
    } else if (summary.budgetPercentUsed >= 80) {
      insights.push({
        title: 'Budget Pace Watch',
        body: `${formatMoney(summary.remainingBudgetHalalas, ccy)} remaining in your ${activeMonth} spending limit.`,
        tone: 'warning',
      });
    } else {
      insights.push({
        title: 'On Track This Month',
        body: `You used ${summary.budgetPercentUsed}% of your monthly plan with ${formatMoney(summary.remainingBudgetHalalas, ccy)} left.`,
        tone: 'positive',
      });
    }
  } else {
    insights.push({
      title: 'Set a Monthly Budget',
      body: 'Add an overall spending cap in the Budget tab to get real-time pace alerts.',
      tone: 'neutral',
    });
  }

  if (weekly.lastWeekTotalHalalas > 0 || weekly.thisWeekTotalHalalas > 0) {
    const dir =
      weekly.deltaHalalas <= 0
        ? `${formatMoney(Math.abs(weekly.deltaHalalas), ccy)} lower than last week`
        : `${formatMoney(weekly.deltaHalalas, ccy)} higher than last week`;
    insights.push({
      title: '7-Day Pace',
      body: `Last 7 days: ${formatMoney(weekly.thisWeekTotalHalalas, ccy)} (${dir}).`,
      tone: weekly.deltaHalalas <= 0 ? 'positive' : 'neutral',
    });
  }

  return insights;
}

export function answerLocallyFromVerifiedData(
  question: string,
  state: PocketwiseState
): LocalAssistantResponse {
  const q = question.toLowerCase();
  const ccy = state.settings.currency;
  const activeMonth = state.settings.activeMonth;
  const balances = computeBalances(state);
  const summary = computeMonthlySummary(state, activeMonth);
  const weekly = computeWeeklyComparison(state);

  const sortedCategories = [...summary.categoryBreakdown].filter((c) => c.spentHalalas > 0);
  const topCat = sortedCategories[0];
  const exceeding = summary.categoryBreakdown.filter(
    (c) => c.budgetHalalas > 0 && c.percentUsed >= 90
  );

  const matchedCategory = summary.categoryBreakdown.find((c) =>
    q.includes(c.category.name.toLowerCase())
  );

  if (matchedCategory && (q.includes('spend') || q.includes('spent') || q.includes('how much'))) {
    const cat = matchedCategory;
    const budgetText =
      cat.budgetHalalas > 0
        ? ` out of your ${formatMoney(cat.budgetHalalas, ccy)} allocation (${cat.percentUsed}% used, ${formatMoney(cat.remainingHalalas, ccy)} remaining).`
        : '. No category budget is currently assigned for it.';
    return {
      text: `In ${activeMonth}, you spent ${formatMoney(cat.spentHalalas, ccy)} on ${cat.category.name} across ${cat.transactionCount} transaction${cat.transactionCount === 1 ? '' : 's'}${budgetText}`,
      cards: [
        {
          label: `${cat.category.name} Spent`,
          value: formatMoney(cat.spentHalalas, ccy),
          detail: `${cat.transactionCount} transactions in ${activeMonth}`,
        },
        {
          label: 'Category Remaining',
          value: cat.budgetHalalas > 0 ? formatMoney(cat.remainingHalalas, ccy) : 'No limit set',
          detail: cat.budgetHalalas > 0 ? `${cat.percentUsed}% used` : 'Assign in Budget tab',
          tone: cat.percentUsed >= 100 ? 'warning' : 'positive',
        },
      ],
    };
  }

  if (q.includes('week') && (q.includes('compare') || q.includes('last'))) {
    const dir =
      weekly.deltaHalalas > 0
        ? `up by ${formatMoney(weekly.deltaHalalas, ccy)} (+${weekly.deltaPercent}%)`
        : weekly.deltaHalalas < 0
          ? `down by ${formatMoney(Math.abs(weekly.deltaHalalas), ccy)} (${weekly.deltaPercent}%)`
          : 'identical to last week';
    return {
      text: `Over the last 7 days, your spending totaled ${formatMoney(weekly.thisWeekTotalHalalas, ccy)}, compared to ${formatMoney(weekly.lastWeekTotalHalalas, ccy)} in the prior 7-day period. That is ${dir}.`,
      cards: [
        {
          label: 'This Week',
          value: formatMoney(weekly.thisWeekTotalHalalas, ccy),
          detail: 'Past 7 days',
        },
        {
          label: 'Last Week',
          value: formatMoney(weekly.lastWeekTotalHalalas, ccy),
          detail: `${weekly.deltaPercent >= 0 ? '+' : ''}${weekly.deltaPercent}% change`,
          tone: weekly.deltaHalalas <= 0 ? 'positive' : 'neutral',
        },
      ],
    };
  }

  if (q.includes('most') || q.includes('highest') || q.includes('top') || q.includes('where')) {
    if (!topCat) {
      return {
        text: `You have no recorded expenses in ${activeMonth} yet. Once you add an expense or scan a receipt, I will break down where your money went.`,
        cards: [],
      };
    }
    const share =
      summary.netExpenseHalalas > 0
        ? Math.round((topCat.spentHalalas * 100) / summary.netExpenseHalalas)
        : 0;
    const second = sortedCategories[1];
    return {
      text: `Most of your ${activeMonth} spending went to ${topCat.category.name} at ${formatMoney(topCat.spentHalalas, ccy)} (${share}% of your ${formatMoney(summary.netExpenseHalalas, ccy)} total expenses).${second ? ` ${second.category.name} is second at ${formatMoney(second.spentHalalas, ccy)}.` : ''}`,
      cards: sortedCategories.slice(0, 2).map((c) => ({
        label: c.category.name,
        value: formatMoney(c.spentHalalas, ccy),
        detail:
          c.budgetHalalas > 0
            ? `${c.percentUsed}% of ${formatMoney(c.budgetHalalas, ccy)}`
            : `${c.transactionCount} items`,
      })),
    };
  }

  if (q.includes('exceed') || q.includes('over') || q.includes('limit') || q.includes('warning')) {
    if (exceeding.length === 0) {
      return {
        text: `None of your categories have exceeded or reached 90% of their budget in ${activeMonth}. Your overall monthly budget is ${summary.budgetPercentUsed}% used with ${formatMoney(summary.remainingBudgetHalalas, ccy)} remaining.`,
        cards: [
          {
            label: 'Budget Health',
            value: `${summary.budgetPercentUsed}% used`,
            detail: `${formatMoney(summary.remainingBudgetHalalas, ccy)} remaining`,
            tone: 'positive',
          },
        ],
      };
    }
    return {
      text: `${exceeding.length} categor${exceeding.length === 1 ? 'y is' : 'ies are'} near or over budget: ${exceeding.map((c) => `${c.category.name} (${c.percentUsed}%)`).join(', ')}.`,
      cards: exceeding.slice(0, 3).map((c) => ({
        label: c.category.name,
        value: `${c.percentUsed}%`,
        detail: `${formatMoney(c.spentHalalas, ccy)} / ${formatMoney(c.budgetHalalas, ccy)}`,
        tone: c.percentUsed >= 100 ? 'warning' : 'neutral',
      })),
    };
  }

  if (q.includes('goal') || q.includes('how long') || q.includes('reach')) {
    const activeGoal = state.goals.find((g) => !g.completed) ?? state.goals[0];
    if (!activeGoal) {
      return {
        text: 'You have not created a savings goal yet. Open the Goals tab to set a target amount and track your progress.',
        cards: [],
      };
    }
    const est = estimateGoalCompletion(activeGoal, state);
    if (activeGoal.completed || est.remainingHalalas === 0) {
      return {
        text: `Your "${activeGoal.name}" goal of ${formatMoney(activeGoal.targetAmountHalalas, ccy)} is already 100% funded!`,
        cards: [
          {
            label: activeGoal.name,
            value: '100%',
            detail: formatMoney(activeGoal.savedAmountHalalas, ccy),
            tone: 'positive',
          },
        ],
      };
    }
    const paceText =
      est.monthlyPaceHalalas > 0 && est.estimatedMonths !== null
        ? `At your current pace of ${formatMoney(est.monthlyPaceHalalas, ccy)}/month, you will reach it in about ${est.estimatedMonths} month${est.estimatedMonths === 1 ? '' : 's'} (around ${est.estimatedDate}).`
        : 'Add a contribution or recurring savings allocation so I can project an exact completion date.';
    return {
      text: `For "${activeGoal.name}", you have saved ${formatMoney(activeGoal.savedAmountHalalas, ccy)} of ${formatMoney(activeGoal.targetAmountHalalas, ccy)} (${est.progressPercent}%), with ${formatMoney(est.remainingHalalas, ccy)} left to go. ${paceText}`,
      cards: [
        {
          label: activeGoal.name,
          value: `${est.progressPercent}%`,
          detail: `${formatMoney(est.remainingHalalas, ccy)} remaining`,
          tone: 'positive',
        },
        {
          label: 'Estimated Time',
          value: est.estimatedMonths !== null ? `${est.estimatedMonths} mo` : 'Set pace',
          detail:
            est.monthlyPaceHalalas > 0
              ? `${formatMoney(est.monthlyPaceHalalas, ccy)}/mo`
              : 'No recurring rule yet',
        },
      ],
    };
  }

  if (q.includes('allocate') || q.includes('can i save') || q.includes('how much can i')) {
    const safeCapacity = Math.max(
      0,
      Math.min(balances.availableBalanceHalalas, summary.remainingBudgetHalalas)
    );
    return {
      text: `You currently have ${formatMoney(balances.availableBalanceHalalas, ccy)} in available balance and ${formatMoney(summary.remainingBudgetHalalas, ccy)} left in your ${activeMonth} spending budget. Keeping a small buffer, you could comfortably move ${formatMoney(Math.round(safeCapacity * 0.5), ccy)}–${formatMoney(safeCapacity, ccy)} toward savings.`,
      cards: [
        {
          label: 'Available Balance',
          value: formatMoney(balances.availableBalanceHalalas, ccy),
          detail: 'Spendable cash',
        },
        {
          label: 'Total Savings',
          value: formatMoney(balances.savingsBalanceHalalas, ccy),
          detail: 'Protected in Savings',
          tone: 'positive',
        },
      ],
    };
  }

  return {
    text: `Here is your verified snapshot for ${activeMonth}: Income is ${formatMoney(summary.incomeHalalas, ccy)}, expenses are ${formatMoney(summary.netExpenseHalalas, ccy)}, and net savings transfers are ${formatMoney(summary.netSavingsTransferHalalas, ccy)}. Your available balance is ${formatMoney(balances.availableBalanceHalalas, ccy)} and your savings balance is ${formatMoney(balances.savingsBalanceHalalas, ccy)}.${topCat ? ` Your top spending category is ${topCat.category.name} (${formatMoney(topCat.spentHalalas, ccy)}).` : ''}`,
    cards: [
      {
        label: 'Available Balance',
        value: formatMoney(balances.availableBalanceHalalas, ccy),
        detail: `${activeMonth} budget ${summary.budgetPercentUsed}% used`,
      },
      {
        label: 'Monthly Expenses',
        value: formatMoney(summary.netExpenseHalalas, ccy),
        detail: topCat ? `Top: ${topCat.category.name}` : 'No expenses yet',
      },
      {
        label: 'Savings Balance',
        value: formatMoney(balances.savingsBalanceHalalas, ccy),
        detail: `${formatMoney(summary.netSavingsTransferHalalas, ccy)} added this month`,
        tone: 'positive',
      },
    ],
  };
}

export function extractReceiptLocally(
  filenameOrHint: string,
  today: string
): {
  merchant: string;
  date: string;
  totalHalalas: number;
  suggestedCategoryId: string;
  note: string;
  confidence: number;
} {
  const lower = filenameOrHint.toLowerCase();
  const matchedTemplate = SAMPLE_RECEIPT_TEMPLATES.find(
    (t) => lower.includes(t.id) || lower.includes(t.merchant.toLowerCase().split(' ')[0])
  );
  if (matchedTemplate) {
    return {
      merchant: matchedTemplate.merchant,
      date: today,
      totalHalalas: matchedTemplate.amountHalalas,
      suggestedCategoryId: matchedTemplate.categoryId,
      note: matchedTemplate.note,
      confidence: 0.94,
    };
  }

  if (lower.includes('coffee') || lower.includes('cafe') || lower.includes('food')) {
    return {
      merchant: 'Local Cafe',
      date: today,
      totalHalalas: 1850,
      suggestedCategoryId: 'cat-food',
      note: 'Extracted locally — please review and confirm',
      confidence: 0.72,
    };
  }

  return {
    merchant: 'Scanned Receipt',
    date: today,
    totalHalalas: 0,
    suggestedCategoryId: 'cat-other',
    note: 'OCR offline — please enter merchant and total before saving',
    confidence: 0.45,
  };
}
