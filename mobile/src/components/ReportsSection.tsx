import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { G, Rect, Text as SvgText } from 'react-native-svg';
import { Download, FileSpreadsheet } from 'lucide-react-native';
import { usePocketwise } from '../context/PocketwiseContext';
import { computeMonthlySummary, computeWeeklyComparison } from '../engine/calculations';
import {
  addDaysToDateString,
  formatMoney,
  getMonthKey,
  getTodayDateString,
  shiftMonthKey,
} from '../engine/money';
import {
  exportJsonBackupAndShare,
  exportTransactionsCsvAndShare,
} from '../services/exportService';
import { usePocketwiseTheme } from '../theme/colors';
import { CategoryIcon } from './CategoryIcon';
import {
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassProgressBar,
  LiquidGlassSegmentedControl,
} from './glass';

type ReportRange = 'active_month' | '30d' | '90d' | 'all';

const RANGE_OPTIONS: { id: ReportRange; label: string }[] = [
  { id: 'active_month', label: 'Month' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'all', label: 'All' },
];

export const ReportsSection: React.FC = () => {
  const { state, showToast } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);
  const [range, setRange] = useState<ReportRange>('active_month');
  const [exporting, setExporting] = useState(false);

  const today = getTodayDateString();
  const hidden = state.settings.hideBalances;
  const currency = state.settings.currency;

  const filteredTransactions = useMemo(() => {
    if (range === 'active_month') {
      return state.transactions.filter(
        (t) => getMonthKey(t.date) === state.settings.activeMonth
      );
    }
    if (range === '30d') {
      const start = addDaysToDateString(today, -30);
      return state.transactions.filter((t) => t.date >= start);
    }
    if (range === '90d') {
      const start = addDaysToDateString(today, -90);
      return state.transactions.filter((t) => t.date >= start);
    }
    return state.transactions;
  }, [range, state.settings.activeMonth, state.transactions, today]);

  const metrics = useMemo(() => {
    let income = 0;
    let expense = 0;
    let refund = 0;
    let savings = 0;
    const catMap: Record<string, number> = {};

    for (const tx of filteredTransactions) {
      if (tx.type === 'income') income += tx.amountHalalas;
      else if (tx.type === 'expense') {
        expense += tx.amountHalalas;
        catMap[tx.categoryId] = (catMap[tx.categoryId] ?? 0) + tx.amountHalalas;
      } else if (tx.type === 'refund') {
        refund += tx.amountHalalas;
        catMap[tx.categoryId] = (catMap[tx.categoryId] ?? 0) - tx.amountHalalas;
      } else if (tx.type === 'savings_contribution') {
        savings += tx.amountHalalas;
      } else if (tx.type === 'savings_withdrawal') {
        savings -= tx.amountHalalas;
      }
    }

    const netExpense = Math.max(0, expense - refund);
    const categories = state.categories
      .map((cat) => ({
        cat,
        spent: Math.max(0, catMap[cat.id] ?? 0),
      }))
      .filter((item) => item.spent > 0)
      .sort((a, b) => b.spent - a.spent);

    return { income, netExpense, savings, categories };
  }, [filteredTransactions, state.categories]);

  const monthlySeries = useMemo(() => {
    const months = [-3, -2, -1, 0].map((d) =>
      shiftMonthKey(state.settings.activeMonth, d)
    );
    return months.map((m) => {
      const s = computeMonthlySummary(state, m);
      return {
        month: m.slice(5),
        income: s.incomeHalalas,
        expense: s.netExpenseHalalas,
        savings: Math.max(0, s.netSavingsTransferHalalas),
      };
    });
  }, [state]);

  const weekly = useMemo(() => computeWeeklyComparison(state, today), [state, today]);

  const maxMonthly = Math.max(
    1,
    ...monthlySeries.flatMap((m) => [m.income, m.expense])
  );
  const maxWeekly = Math.max(1, ...weekly.dailyPoints.map((p) => p.spentHalalas));

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await exportTransactionsCsvAndShare(state, filteredTransactions, range);
      showToast('CSV exported via iOS Share Sheet');
    } catch {
      showToast('Unable to export CSV file', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportJson = async () => {
    setExporting(true);
    try {
      await exportJsonBackupAndShare(state);
      showToast('JSON backup exported via iOS Share Sheet');
    } catch {
      showToast('Unable to export JSON backup', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <View style={styles.container}>
      <LiquidGlassSegmentedControl
        palette={palette}
        options={RANGE_OPTIONS}
        value={range}
        onChange={setRange}
      />

      <View style={styles.kpiRow}>
        <LiquidGlassCard palette={palette} variant="surface" style={styles.kpiCard} contentStyle={styles.kpiContent}>
          <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Income</Text>
          <Text style={[styles.kpiValue, { color: palette.accent }]} numberOfLines={1}>
            {formatMoney(metrics.income, currency, { hidden })}
          </Text>
        </LiquidGlassCard>
        <LiquidGlassCard palette={palette} variant="surface" style={styles.kpiCard} contentStyle={styles.kpiContent}>
          <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Expenses</Text>
          <Text style={[styles.kpiValue, { color: palette.text }]} numberOfLines={1}>
            {formatMoney(metrics.netExpense, currency, { hidden })}
          </Text>
        </LiquidGlassCard>
        <LiquidGlassCard palette={palette} variant="surface" style={styles.kpiCard} contentStyle={styles.kpiContent}>
          <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Saved</Text>
          <Text style={[styles.kpiValue, { color: palette.accent }]} numberOfLines={1}>
            {formatMoney(metrics.savings, currency, { hidden })}
          </Text>
        </LiquidGlassCard>
      </View>

      <LiquidGlassCard palette={palette} variant="elevated">
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>4-Month Cash Flow</Text>
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: palette.accent }]} />
              <Text style={[styles.legendText, { color: palette.textMuted }]}>Income</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: palette.textMuted }]} />
              <Text style={[styles.legendText, { color: palette.textMuted }]}>Spent</Text>
            </View>
          </View>
        </View>

        <Svg width="100%" height={150} viewBox="0 0 320 150">
          {monthlySeries.map((pt, idx) => {
            const xBase = 24 + idx * 74;
            const incH = Math.max(4, Math.round((pt.income / maxMonthly) * 100));
            const expH = Math.max(4, Math.round((pt.expense / maxMonthly) * 100));
            return (
              <G key={pt.month}>
                <Rect
                  x={xBase}
                  y={118 - incH}
                  width={20}
                  height={incH}
                  rx={5}
                  fill={palette.accent}
                />
                <Rect
                  x={xBase + 24}
                  y={118 - expH}
                  width={20}
                  height={expH}
                  rx={5}
                  fill={palette.isDark ? '#4B5563' : '#CBD5E1'}
                />
                <SvgText
                  x={xBase + 22}
                  y={138}
                  fill={palette.textMuted}
                  fontSize="11"
                  textAnchor="middle"
                >
                  {pt.month}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      </LiquidGlassCard>

      <LiquidGlassCard palette={palette} variant="surface">
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>7-Day Spending Trend</Text>
          <Text style={[styles.cardSub, { color: palette.textMuted }]}>
            {formatMoney(weekly.thisWeekTotalHalalas, currency, { hidden })}
          </Text>
        </View>
        <Svg width="100%" height={125} viewBox="0 0 320 125">
          {weekly.dailyPoints.map((pt, idx) => {
            const x = 16 + idx * 43;
            const h = pt.spentHalalas > 0 ? Math.max(8, Math.round((pt.spentHalalas / maxWeekly) * 80)) : 4;
            return (
              <G key={pt.date}>
                <Rect
                  x={x}
                  y={96 - h}
                  width={22}
                  height={h}
                  rx={6}
                  fill={pt.spentHalalas > 0 ? palette.accent : palette.glassTrack}
                />
                <SvgText
                  x={x + 11}
                  y={114}
                  fill={palette.textMuted}
                  fontSize="10"
                  textAnchor="middle"
                >
                  {pt.label}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      </LiquidGlassCard>

      <LiquidGlassCard palette={palette} variant="surface">
        <Text style={[styles.cardTitle, { color: palette.text, marginBottom: 10 }]}>
          Category Breakdown
        </Text>
        {metrics.categories.length === 0 ? (
          <Text style={[styles.emptyText, { color: palette.textMuted }]}>
            No expense transactions in this range.
          </Text>
        ) : (
          <View style={styles.catList}>
            {metrics.categories.map(({ cat, spent }) => {
              const pct =
                metrics.netExpense > 0 ? Math.round((spent * 100) / metrics.netExpense) : 0;
              return (
                <View key={cat.id} style={styles.catRow}>
                  <View style={styles.catTop}>
                    <View style={styles.catLeft}>
                      <CategoryIcon name={cat.icon} color={cat.color} size={15} />
                      <Text style={[styles.catName, { color: palette.text }]}>{cat.name}</Text>
                    </View>
                    <Text style={[styles.catVal, { color: palette.text }]}>
                      {formatMoney(spent, currency, { hidden })} ({pct}%)
                    </Text>
                  </View>
                  <LiquidGlassProgressBar
                    palette={palette}
                    percent={pct}
                    tone="custom"
                    customColor={cat.color}
                    height={7}
                  />
                </View>
              );
            })}
          </View>
        )}
      </LiquidGlassCard>

      <View style={styles.exportRow}>
        <LiquidGlassButton
          palette={palette}
          variant="glass"
          label="Export CSV"
          icon={<FileSpreadsheet size={16} color={palette.accent} />}
          onPress={() => void handleExportCsv()}
          disabled={exporting}
          style={styles.flex}
        />
        <LiquidGlassButton
          palette={palette}
          variant="glass"
          label="Export JSON Backup"
          icon={<Download size={16} color={palette.accent} />}
          onPress={() => void handleExportJson()}
          disabled={exporting}
          style={styles.flex}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 14 },
  flex: { flex: 1 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: { flex: 1 },
  kpiContent: { padding: 12, gap: 4 },
  kpiLabel: { fontSize: 11, fontWeight: '600' },
  kpiValue: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardSub: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  legendRow: { flexDirection: 'row', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, fontWeight: '600' },
  emptyText: { fontSize: 13 },
  catList: { gap: 12 },
  catRow: { gap: 6 },
  catTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  catName: { fontSize: 13, fontWeight: '600' },
  catVal: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  exportRow: { flexDirection: 'row', gap: 10 },
});
