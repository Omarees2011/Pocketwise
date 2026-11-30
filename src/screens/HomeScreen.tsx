import React, { useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Camera,
  ChevronLeft,
  ChevronRight,
  Plus,
  Repeat,
  Sparkles,
} from 'lucide-react';
import { CategoryIcon } from '../components/CategoryIcon';
import {
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassIconButton,
  LiquidGlassProgressBar,
} from '../components/glass';
import { usePocketwise } from '../context/PocketwiseContext';
import { computeWeeklyComparison } from '../services/calculations';
import { answerLocallyFromVerifiedData } from '../services/localInsights';
import { TabId, Transaction, TransactionType } from '../types/finance';
import {
  formatMoney,
  formatMonthLabel,
  formatShortDate,
  shiftMonthKey,
} from '../utils/money';

interface HomeScreenProps {
  onOpenTransactionModal: (type: TransactionType, editing?: Transaction | null) => void;
  onOpenScanner: () => void;
  onOpenReports: () => void;
  onNavigateTab: (tab: TabId) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onOpenTransactionModal,
  onOpenScanner,
  onOpenReports,
  onNavigateTab,
}) => {
  const { state, balances, activeMonthSummary, setActiveMonth } = usePocketwise();
  const ccy = state.settings.currency;
  const hidden = state.settings.hideBalances;
  const activeMonth = state.settings.activeMonth;

  const weekly = useMemo(() => computeWeeklyComparison(state), [state]);
  const maxWeekly = Math.max(1, ...weekly.dailyPoints.map((d) => d.spentHalalas));

  const insight = useMemo(
    () => answerLocallyFromVerifiedData('Summarize my monthly expenses', state),
    [state]
  );

  const recentTxs = useMemo(
    () =>
      state.transactions
        .filter((tx) => tx.date.startsWith(activeMonth))
        .slice(0, 6),
    [activeMonth, state.transactions]
  );

  const upcomingRecurring = useMemo(
    () =>
      state.recurringRules
        .filter((r) => !r.paused)
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
        .slice(0, 4),
    [state.recurringRules]
  );

  const isBudgetOver = activeMonthSummary.budgetPercentUsed >= 100;
  const isBudgetNear = activeMonthSummary.budgetPercentUsed >= 90 && !isBudgetOver;

  return (
    <div className="space-y-6">
      {/* Month Selector Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#5A645E] dark:text-[#98A29D]">
            {state.settings.isDemoMode ? 'Example 300 SAR Workspace' : 'Personal Ledger'}
          </p>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Overview</h1>
        </div>

        <LiquidGlassCard variant="subtle" className="!rounded-2xl p-1 flex items-center gap-0.5">
          <div className="flex items-center gap-0.5">
            <LiquidGlassIconButton
              variant="ghost"
              size="sm"
              onClick={() => setActiveMonth(shiftMonthKey(activeMonth, -1))}
              aria-label="Previous month"
            >
              <ChevronLeft size={17} />
            </LiquidGlassIconButton>
            <span className="px-3 text-xs sm:text-sm font-medium whitespace-nowrap">
              {formatMonthLabel(activeMonth)}
            </span>
            <LiquidGlassIconButton
              variant="ghost"
              size="sm"
              onClick={() => setActiveMonth(shiftMonthKey(activeMonth, 1))}
              aria-label="Next month"
            >
              <ChevronRight size={17} />
            </LiquidGlassIconButton>
          </div>
        </LiquidGlassCard>
      </div>

      {/* Floating Balance Centerpiece + Income/Expense & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <LiquidGlassCard
          variant="hero"
          reflection
          className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between"
        >
          <div>
            <p className="text-xs font-medium text-[#5A645E] dark:text-[#98A29D]">
              Available Balance
            </p>
            <p
              className={`mt-2 text-4xl sm:text-[42px] leading-tight font-semibold tracking-tight font-mono tabular-nums ${
                balances.availableBalanceHalalas < 0 ? 'text-red-600 dark:text-red-400' : ''
              }`}
            >
              {formatMoney(balances.availableBalanceHalalas, ccy, { hidden })}
            </p>
            {balances.availableBalanceHalalas < 0 && (
              <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                Warning: Available balance is negative.
              </p>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-2xl liquid-glass-subtle px-3.5 py-3">
              <p className="text-[11px] font-medium text-[#5A645E] dark:text-[#98A29D]">
                Monthly Income
              </p>
              <p className="mt-1 text-sm sm:text-base font-semibold font-mono tabular-nums text-[#168049] dark:text-[#34D399]">
                {formatMoney(activeMonthSummary.incomeHalalas, ccy, { hidden })}
              </p>
            </div>
            <div className="rounded-2xl liquid-glass-subtle px-3.5 py-3">
              <p className="text-[11px] font-medium text-[#5A645E] dark:text-[#98A29D]">
                Monthly Expenses
              </p>
              <p className="mt-1 text-sm sm:text-base font-semibold font-mono tabular-nums">
                {formatMoney(activeMonthSummary.netExpenseHalalas, ccy, { hidden })}
              </p>
            </div>
            <div className="rounded-2xl liquid-glass-subtle px-3.5 py-3">
              <p className="text-[11px] font-medium text-[#5A645E] dark:text-[#98A29D]">
                Savings Balance
              </p>
              <p className="mt-1 text-sm sm:text-base font-semibold font-mono tabular-nums text-[#168049] dark:text-[#34D399]">
                {formatMoney(balances.savingsBalanceHalalas, ccy, { hidden })}
              </p>
            </div>
          </div>
        </LiquidGlassCard>

        <LiquidGlassCard variant="elevated" className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Quick Actions</h2>
            <span className="text-xs text-[#5A645E] dark:text-[#98A29D]">Tap to log</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <LiquidGlassButton
              variant="primary"
              size="lg"
              icon={<Plus size={17} />}
              onClick={() => onOpenTransactionModal('expense')}
              className="min-h-[54px]"
            >
              Add Expense
            </LiquidGlassButton>
            <LiquidGlassButton
              variant="glass"
              size="lg"
              icon={<ArrowDownLeft size={17} className="text-[#168049] dark:text-[#34D399]" />}
              onClick={() => onOpenTransactionModal('income')}
              className="min-h-[54px]"
            >
              Add Income
            </LiquidGlassButton>
            <LiquidGlassButton
              variant="glass"
              size="lg"
              icon={<Camera size={17} />}
              onClick={onOpenScanner}
              className="min-h-[54px] font-medium"
            >
              Scan Receipt
            </LiquidGlassButton>
            <LiquidGlassButton
              variant="glass"
              size="lg"
              icon={<BarChart3 size={17} />}
              onClick={onOpenReports}
              className="min-h-[54px] font-medium"
            >
              View Reports
            </LiquidGlassButton>
          </div>
        </LiquidGlassCard>
      </div>

      {/* Budget Progress + Weekly Spending + AI Insight */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <LiquidGlassCard variant="surface" className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Monthly Budget</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('budget')}
                className="text-xs font-medium text-[#168049] dark:text-[#34D399] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>

            {activeMonthSummary.effectiveBudgetLimitHalalas > 0 ? (
              <>
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-semibold font-mono tabular-nums">
                    {formatMoney(activeMonthSummary.remainingBudgetHalalas, ccy, { hidden })}
                  </span>
                  <span className="text-xs text-[#5A645E] dark:text-[#98A29D] font-mono tabular-nums">
                    {activeMonthSummary.budgetPercentUsed}% used
                  </span>
                </div>
                <p className="mt-1 mb-4 text-xs text-[#5A645E] dark:text-[#98A29D]">
                  Remaining of {formatMoney(activeMonthSummary.effectiveBudgetLimitHalalas, ccy, { hidden })} spending limit
                </p>

                <LiquidGlassProgressBar
                  percent={activeMonthSummary.budgetPercentUsed}
                  tone={isBudgetOver ? 'danger' : isBudgetNear ? 'warning' : 'accent'}
                />
              </>
            ) : (
              <div className="mt-4">
                <p className="text-sm text-[#5A645E] dark:text-[#98A29D]">
                  No monthly spending limit set yet.
                </p>
                <LiquidGlassButton
                  variant="glass"
                  size="sm"
                  onClick={() => onNavigateTab('budget')}
                  className="mt-3"
                >
                  Set Monthly Limit
                </LiquidGlassButton>
              </div>
            )}
          </div>
        </LiquidGlassCard>

        <LiquidGlassCard variant="surface" className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Weekly Spending</h2>
              <p className="text-xs text-[#5A645E] dark:text-[#98A29D] font-mono tabular-nums">
                {formatMoney(weekly.thisWeekTotalHalalas, ccy, { hidden })} · past 7 days
              </p>
            </div>
            <span className="text-xs text-[#5A645E] dark:text-[#98A29D] font-mono tabular-nums">
              {weekly.deltaPercent >= 0 ? '+' : ''}
              {weekly.deltaPercent}% vs last wk
            </span>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1.5 items-end h-24">
            {weekly.dailyPoints.map((pt) => {
              const h =
                pt.spentHalalas > 0
                  ? Math.max(12, Math.round((pt.spentHalalas / maxWeekly) * 100))
                  : 6;
              return (
                <div key={pt.date} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <div className="w-full flex items-end justify-center h-16">
                    <div
                      title={`${pt.date}: ${formatMoney(pt.spentHalalas, ccy, { hidden })}`}
                      style={{ height: `${h}%` }}
                      className={`w-4 rounded-t-md transition-all duration-300 ${
                        pt.spentHalalas > 0
                          ? 'bg-[#168049] dark:bg-[#34D399]'
                          : 'bg-black/[0.08] dark:bg-white/[0.10]'
                      }`}
                    />
                  </div>
                  <span className="text-[10px] text-[#5A645E] dark:text-[#98A29D]">
                    {pt.label.slice(0, 2)}
                  </span>
                </div>
              );
            })}
          </div>
        </LiquidGlassCard>

        <LiquidGlassCard variant="surface" reflection className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-[#168049] dark:text-[#34D399]" />
                <h2 className="text-sm font-semibold">Spending Insight</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('assistant')}
                className="text-xs font-medium text-[#168049] dark:text-[#34D399] flex items-center gap-0.5 hover:underline cursor-pointer"
              >
                Ask AI <ArrowRight size={12} />
              </button>
            </div>
            <p className="mt-3 text-xs sm:text-sm leading-relaxed text-[#5A645E] dark:text-[#98A29D]">
              {hidden
                ? 'Balance hiding is active. Reveal balances to inspect specific riyal amounts in insights.'
                : insight.text}
            </p>
          </div>
        </LiquidGlassCard>
      </div>

      {/* Recent Transactions + Upcoming Recurring */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <LiquidGlassCard variant="surface" className="lg:col-span-7 p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-sm font-semibold">Recent Transactions</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('activity')}
              className="text-xs font-medium text-[#168049] dark:text-[#34D399] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>

          {recentTxs.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium">No transactions in {formatMonthLabel(activeMonth)}</p>
              <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
                Add an expense, log income, or scan a receipt to get started.
              </p>
              <LiquidGlassButton
                variant="primary"
                size="sm"
                onClick={() => onOpenTransactionModal('expense')}
                className="mt-4"
              >
                Log First Transaction
              </LiquidGlassButton>
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {recentTxs.map((tx) => {
                const cat = state.categories.find((c) => c.id === tx.categoryId);
                const isPositive = tx.type === 'income' || tx.type === 'refund' || tx.type === 'savings_withdrawal';
                const isSavings = tx.type === 'savings_contribution' || tx.type === 'savings_withdrawal';
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onOpenTransactionModal(tx.type, tx)}
                    className="w-full py-3.5 px-2 flex items-center justify-between gap-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] rounded-2xl transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-2xl liquid-glass-input flex items-center justify-center shrink-0">
                        {isPositive && tx.type === 'income' ? (
                          <ArrowDownLeft size={18} className="text-[#168049] dark:text-[#34D399]" />
                        ) : isSavings ? (
                          <ArrowUpRight size={18} className="text-[#168049] dark:text-[#34D399]" />
                        ) : (
                          <CategoryIcon
                            icon={cat?.icon ?? 'layers'}
                            color={cat?.color}
                            size={18}
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{tx.description}</p>
                        <p className="text-xs text-[#5A645E] dark:text-[#98A29D] truncate">
                          {tx.merchant} · {cat?.name ?? 'Other'} · {formatShortDate(tx.date)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-sm font-semibold font-mono tabular-nums whitespace-nowrap ${
                        tx.type === 'income' || tx.type === 'refund'
                          ? 'text-[#168049] dark:text-[#34D399]'
                          : ''
                      }`}
                    >
                      {formatMoney(
                        tx.type === 'income' || tx.type === 'refund'
                          ? tx.amountHalalas
                          : -tx.amountHalalas,
                        ccy,
                        { hidden, showSign: true }
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </LiquidGlassCard>

        <LiquidGlassCard variant="surface" className="lg:col-span-5 p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-sm font-semibold">Upcoming Recurring</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('activity')}
              className="text-xs font-medium text-[#168049] dark:text-[#34D399] hover:underline cursor-pointer"
            >
              Manage rules
            </button>
          </div>

          {upcomingRecurring.length === 0 ? (
            <div className="py-10 text-center">
              <Repeat size={22} className="mx-auto text-[#5A645E] dark:text-[#98A29D]" />
              <p className="mt-2.5 text-sm font-medium">No active recurring rules</p>
              <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
                Schedule monthly allowances, subscriptions, or automatic savings.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {upcomingRecurring.map((rule) => (
                <div key={rule.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{rule.title}</p>
                    <p className="text-xs text-[#5A645E] dark:text-[#98A29D] capitalize">
                      {rule.interval} · Next {formatShortDate(rule.nextDueDate)}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-semibold font-mono tabular-nums whitespace-nowrap ${
                      rule.type === 'income' ? 'text-[#168049] dark:text-[#34D399]' : ''
                    }`}
                  >
                    {formatMoney(
                      rule.type === 'income' ? rule.amountHalalas : -rule.amountHalalas,
                      ccy,
                      { hidden, showSign: true }
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </LiquidGlassCard>
      </div>
    </div>
  );
};
