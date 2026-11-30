import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { usePocketwise } from '../context/PocketwiseContext';
import {
  buildTransactionsCsv,
  computeMonthlySummary,
  computeWeeklyComparison,
} from '../services/calculations';
import {
  addDaysToDateString,
  formatMoney,
  getMonthKey,
  getTodayDateString,
  shiftMonthKey,
} from '../utils/money';
import {
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassProgressBar,
  LiquidGlassSegmentedControl,
} from './glass';

type DateRangeKey = 'active_month' | '30d' | '90d' | 'all';

export const ReportsView: React.FC = () => {
  const { state, pushToast } = usePocketwise();
  const [range, setRange] = useState<DateRangeKey>('active_month');

  const ccy = state.settings.currency;
  const hidden = state.settings.hideBalances;
  const today = getTodayDateString();
  const activeMonth = state.settings.activeMonth;
  const prevMonth = shiftMonthKey(activeMonth, -1);

  const filteredTxs = useMemo(() => {
    if (range === 'active_month') {
      return state.transactions.filter((tx) => getMonthKey(tx.date) === activeMonth);
    }
    if (range === '30d') {
      const start = addDaysToDateString(today, -30);
      return state.transactions.filter((tx) => tx.date >= start && tx.date <= today);
    }
    if (range === '90d') {
      const start = addDaysToDateString(today, -90);
      return state.transactions.filter((tx) => tx.date >= start && tx.date <= today);
    }
    return state.transactions;
  }, [activeMonth, range, state.transactions, today]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let refund = 0;
    let saved = 0;
    const byCat: Record<string, number> = {};

    for (const tx of filteredTxs) {
      if (tx.type === 'income') income += tx.amountHalalas;
      else if (tx.type === 'expense') {
        expense += tx.amountHalalas;
        byCat[tx.categoryId] = (byCat[tx.categoryId] ?? 0) + tx.amountHalalas;
      } else if (tx.type === 'refund') {
        refund += tx.amountHalalas;
        byCat[tx.categoryId] = (byCat[tx.categoryId] ?? 0) - tx.amountHalalas;
      } else if (tx.type === 'savings_contribution') {
        saved += tx.amountHalalas;
      } else if (tx.type === 'savings_withdrawal') {
        saved -= tx.amountHalalas;
      }
    }

    const netExpense = Math.max(0, expense - refund);
    const categories = state.categories
      .map((cat) => ({
        category: cat,
        spentHalalas: Math.max(0, byCat[cat.id] ?? 0),
      }))
      .filter((item) => item.spentHalalas > 0)
      .sort((a, b) => b.spentHalalas - a.spentHalalas);

    return { income, netExpense, saved, categories };
  }, [filteredTxs, state.categories]);

  const weekly = useMemo(() => computeWeeklyComparison(state), [state]);
  const activeSummary = useMemo(
    () => computeMonthlySummary(state, activeMonth),
    [state, activeMonth]
  );
  const prevSummary = useMemo(() => computeMonthlySummary(state, prevMonth), [state, prevMonth]);

  const monthlySeries = useMemo(() => {
    const months = [
      shiftMonthKey(activeMonth, -3),
      shiftMonthKey(activeMonth, -2),
      prevMonth,
      activeMonth,
    ];
    let cumulativeSavings = 0;
    return months.map((m) => {
      const s = computeMonthlySummary(state, m);
      cumulativeSavings += s.netSavingsTransferHalalas;
      const [y, mo] = m.split('-').map(Number);
      const label = new Date(y, mo - 1, 1).toLocaleDateString('en-US', { month: 'short' });
      return {
        month: m,
        label,
        income: s.incomeHalalas,
        expense: s.netExpenseHalalas,
        savings: Math.max(0, cumulativeSavings),
      };
    });
  }, [activeMonth, prevMonth, state]);

  const maxMonthlyBar = Math.max(
    1,
    ...monthlySeries.flatMap((m) => [m.income, m.expense])
  );
  const maxWeeklyBar = Math.max(1, ...weekly.dailyPoints.map((d) => d.spentHalalas));

  const handleExportCsv = () => {
    const csv = buildTransactionsCsv(state, filteredTxs);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pocketwise-report-${range}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast('Report exported as CSV');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LiquidGlassSegmentedControl
          size="sm"
          value={range}
          onChange={setRange}
          options={[
            { id: 'active_month', label: 'Selected Month' },
            { id: '30d', label: '30 Days' },
            { id: '90d', label: '90 Days' },
            { id: 'all', label: 'All Time' },
          ]}
        />

        <LiquidGlassButton
          variant="glass"
          size="sm"
          icon={<Download size={15} />}
          onClick={handleExportCsv}
        >
          Export CSV
        </LiquidGlassButton>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <LiquidGlassCard variant="surface" className="!rounded-2xl p-4">
          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">Income</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#168049] dark:text-[#34D399]">
            {formatMoney(totals.income, ccy, { hidden })}
          </p>
        </LiquidGlassCard>
        <LiquidGlassCard variant="surface" className="!rounded-2xl p-4">
          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">Net Expenses</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums">
            {formatMoney(totals.netExpense, ccy, { hidden })}
          </p>
        </LiquidGlassCard>
        <LiquidGlassCard variant="surface" className="!rounded-2xl p-4">
          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">Net Savings Added</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#168049] dark:text-[#34D399]">
            {formatMoney(totals.saved, ccy, { hidden })}
          </p>
        </LiquidGlassCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <LiquidGlassCard variant="surface" className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">Income vs Expenses</h3>
              <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
                4-month comparison · {formatMoney(activeSummary.netExpenseHalalas - prevSummary.netExpenseHalalas, ccy, { hidden, showSign: true })} vs last month
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-4 gap-3 items-end h-40">
            {monthlySeries.map((m) => {
              const incH = Math.max(4, Math.round((m.income / maxMonthlyBar) * 100));
              const expH = Math.max(4, Math.round((m.expense / maxMonthlyBar) * 100));
              return (
                <div key={m.month} className="flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full flex items-end justify-center gap-1.5 h-32">
                    <div
                      title={`Income: ${formatMoney(m.income, ccy, { hidden })}`}
                      style={{ height: `${m.income > 0 ? incH : 3}%` }}
                      className="w-4 rounded-t-md bg-[#168049] dark:bg-[#34D399] transition-all"
                    />
                    <div
                      title={`Expenses: ${formatMoney(m.expense, ccy, { hidden })}`}
                      style={{ height: `${m.expense > 0 ? expH : 3}%` }}
                      className="w-4 rounded-t-md bg-[#94A3B8] dark:bg-[#475569] transition-all"
                    />
                  </div>
                  <span className="text-xs text-[#5A645E] dark:text-[#98A29D]">{m.label}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex items-center gap-4 text-xs text-[#5A645E] dark:text-[#98A29D]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#168049] dark:bg-[#34D399]" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#94A3B8] dark:bg-[#475569]" />
              Expenses
            </span>
          </div>
        </LiquidGlassCard>

        <LiquidGlassCard variant="surface" className="p-5">
          <div>
            <h3 className="text-sm font-semibold">Weekly Spending</h3>
            <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
              Past 7 days total: {formatMoney(weekly.thisWeekTotalHalalas, ccy, { hidden })} ·{' '}
              Prior 7 days: {formatMoney(weekly.lastWeekTotalHalalas, ccy, { hidden })}
            </p>
          </div>
          <div className="mt-6 grid grid-cols-7 gap-2 items-end h-40">
            {weekly.dailyPoints.map((pt) => {
              const h = pt.spentHalalas > 0 ? Math.max(8, Math.round((pt.spentHalalas / maxWeeklyBar) * 100)) : 4;
              return (
                <div key={pt.date} className="flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full flex items-end justify-center h-32">
                    <div
                      title={`${pt.date}: ${formatMoney(pt.spentHalalas, ccy, { hidden })}`}
                      style={{ height: `${h}%` }}
                      className={`w-6 rounded-t-lg transition-all ${
                        pt.spentHalalas > 0
                          ? 'bg-[#111413] dark:bg-[#E2E8F0]'
                          : 'bg-black/[0.08] dark:bg-white/[0.10]'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] text-[#5A645E] dark:text-[#98A29D]">{pt.label}</span>
                </div>
              );
            })}
          </div>
        </LiquidGlassCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <LiquidGlassCard variant="surface" className="p-5">
          <h3 className="text-sm font-semibold">Highest Spending Categories</h3>
          {totals.categories.length === 0 ? (
            <p className="mt-6 text-xs text-[#5A645E] dark:text-[#98A29D]">
              No expenses recorded for this date range.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {totals.categories.map((item) => {
                const share =
                  totals.netExpense > 0
                    ? Math.round((item.spentHalalas / totals.netExpense) * 100)
                    : 0;
                return (
                  <div key={item.category.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{item.category.name}</span>
                      <span className="font-mono tabular-nums text-[#5A645E] dark:text-[#98A29D]">
                        {formatMoney(item.spentHalalas, ccy, { hidden })} · {share}%
                      </span>
                    </div>
                    <LiquidGlassProgressBar
                      height="sm"
                      percent={share}
                      tone="custom"
                      customColor={item.category.color}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </LiquidGlassCard>

        <LiquidGlassCard variant="surface" className="p-5">
          <h3 className="text-sm font-semibold">Savings Growth</h3>
          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
            Cumulative net savings transfers across recent months
          </p>
          <div className="mt-5 space-y-3">
            {monthlySeries.map((m) => {
              const maxSav = Math.max(1, ...monthlySeries.map((x) => x.savings));
              const w = m.savings > 0 ? Math.max(6, Math.round((m.savings / maxSav) * 100)) : 0;
              return (
                <div key={m.month} className="flex items-center gap-3">
                  <span className="w-10 text-xs text-[#5A645E] dark:text-[#98A29D]">{m.label}</span>
                  <div className="flex-1">
                    <LiquidGlassProgressBar height="md" percent={w} tone="accent" />
                  </div>
                  <span className="w-24 text-right text-xs font-mono tabular-nums font-medium">
                    {formatMoney(m.savings, ccy, { hidden })}
                  </span>
                </div>
              );
            })}
          </div>
        </LiquidGlassCard>
      </div>
    </div>
  );
};
