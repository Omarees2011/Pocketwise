import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { G, Rect, Text as SvgText } from 'react-native-svg';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  PiggyBank,
  Plus,
  Repeat,
  ScanLine,
  Settings,
  Sparkles,
} from 'lucide-react-native';
import { CategoryIcon } from '../../src/components/CategoryIcon';
import {
  LiquidGlassBackdrop,
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassHeader,
  LiquidGlassIconButton,
  LiquidGlassProgressBar,
} from '../../src/components/glass';
import { TransactionModal } from '../../src/components/TransactionModal';
import { usePocketwise } from '../../src/context/PocketwiseContext';
import { computeWeeklyComparison } from '../../src/engine/calculations';
import { buildHomeInsights } from '../../src/engine/localInsights';
import {
  formatMoney,
  formatMonthLabel,
  formatShortDate,
  getMonthKey,
  getTodayDateString,
  shiftMonthKey,
} from '../../src/engine/money';
import { usePocketwiseTheme } from '../../src/theme/colors';
import { Transaction, TransactionType } from '../../src/types/finance';

export default function HomeScreen() {
  const {
    state,
    balances,
    activeMonthSummary,
    setActiveMonth,
    toggleHideBalances,
    markAllNotificationsRead,
  } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);
  const router = useRouter();

  const [txModalVisible, setTxModalVisible] = useState(false);
  const [txModalType, setTxModalType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [showNotifs, setShowNotifs] = useState(false);

  const hidden = state.settings.hideBalances;
  const currency = state.settings.currency;
  const unreadCount = state.notifications.filter((n) => !n.read).length;

  const weekly = useMemo(
    () => computeWeeklyComparison(state, getTodayDateString()),
    [state]
  );
  const insights = useMemo(() => buildHomeInsights(state), [state]);

  const recentTransactions = useMemo(
    () =>
      state.transactions
        .filter((t) => getMonthKey(t.date) === state.settings.activeMonth)
        .slice(0, 5),
    [state.settings.activeMonth, state.transactions]
  );

  const upcomingRecurring = useMemo(
    () =>
      state.recurringRules
        .filter((r) => !r.paused)
        .slice()
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
        .slice(0, 3),
    [state.recurringRules]
  );

  const maxWeekly = Math.max(1, ...weekly.dailyPoints.map((p) => p.spentHalalas));

  const openNewTx = (type: TransactionType) => {
    setEditingTx(null);
    setTxModalType(type);
    setTxModalVisible(true);
  };

  const budgetTone =
    activeMonthSummary.budgetPercentUsed >= 100
      ? 'danger'
      : activeMonthSummary.budgetPercentUsed >= 85
        ? 'warning'
        : 'accent';

  return (
    <LiquidGlassBackdrop palette={palette}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Floating Liquid Glass Top Header */}
          <LiquidGlassHeader
            palette={palette}
            title="Pocketwise"
            subtitle={
              state.settings.isDemoMode ? '300 SAR Example Active' : 'Personal Ledger'
            }
            rightSlot={
              <>
                <LiquidGlassIconButton
                  palette={palette}
                  size="sm"
                  onPress={toggleHideBalances}
                  accessibilityLabel={hidden ? 'Show balances' : 'Hide balances'}
                >
                  {hidden ? (
                    <EyeOff size={17} color={palette.text} />
                  ) : (
                    <Eye size={17} color={palette.text} />
                  )}
                </LiquidGlassIconButton>
                <LiquidGlassIconButton
                  palette={palette}
                  size="sm"
                  onPress={() => setShowNotifs((v) => !v)}
                  badgeCount={unreadCount}
                  accessibilityLabel="Notifications"
                >
                  <Bell size={17} color={palette.text} />
                </LiquidGlassIconButton>
                <LiquidGlassIconButton
                  palette={palette}
                  size="sm"
                  onPress={() => router.push('/settings')}
                  accessibilityLabel="Settings"
                >
                  <Settings size={17} color={palette.text} />
                </LiquidGlassIconButton>
              </>
            }
          />

          {/* Notifications Drawer Card */}
          {showNotifs ? (
            <LiquidGlassCard palette={palette} variant="elevated">
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>Notifications</Text>
                {unreadCount > 0 ? (
                  <Pressable onPress={markAllNotificationsRead}>
                    <Text style={[styles.linkText, { color: palette.accent }]}>Mark all read</Text>
                  </Pressable>
                ) : null}
              </View>
              {state.notifications.length === 0 ? (
                <Text style={[styles.mutedText, { color: palette.textMuted }]}>
                  No alerts right now.
                </Text>
              ) : (
                <View style={styles.listGap}>
                  {state.notifications.slice(0, 4).map((n) => (
                    <View
                      key={n.id}
                      style={[
                        styles.notifRow,
                        {
                          backgroundColor: n.read
                            ? palette.glassSubtle
                            : palette.accentSoft,
                          borderColor: palette.glassBorderOuter,
                        },
                      ]}
                    >
                      <Text style={[styles.notifTitle, { color: palette.text }]}>{n.title}</Text>
                      <Text style={[styles.notifMsg, { color: palette.textMuted }]}>{n.message}</Text>
                    </View>
                  ))}
                </View>
              )}
            </LiquidGlassCard>
          ) : null}

          {/* Month Switcher */}
          <LiquidGlassCard
            palette={palette}
            variant="subtle"
            contentStyle={styles.monthBarContent}
          >
            <Pressable
              onPress={() => setActiveMonth(shiftMonthKey(state.settings.activeMonth, -1))}
              hitSlop={12}
              accessibilityLabel="Previous month"
            >
              <ChevronLeft size={18} color={palette.text} />
            </Pressable>
            <Text style={[styles.monthLabel, { color: palette.text }]}>
              {formatMonthLabel(state.settings.activeMonth)}
            </Text>
            <Pressable
              onPress={() => setActiveMonth(shiftMonthKey(state.settings.activeMonth, 1))}
              hitSlop={12}
              accessibilityLabel="Next month"
            >
              <ChevronRight size={18} color={palette.text} />
            </Pressable>
          </LiquidGlassCard>

          {/* Hero Available Balance Card */}
          <LiquidGlassCard
            palette={palette}
            variant="hero"
            reflection
            contentStyle={styles.balanceContent}
          >
            <Text style={[styles.balanceCaption, { color: palette.textMuted }]}>
              Available Wallet Balance
            </Text>
            <Text style={[styles.balanceAmount, { color: palette.text }]}>
              {formatMoney(balances.availableBalanceHalalas, currency, { hidden })}
            </Text>

            <View style={styles.metricsRow}>
              <View
                style={[
                  styles.metricTile,
                  {
                    backgroundColor: palette.glassSubtle,
                    borderColor: palette.glassBorderOuter,
                  },
                ]}
              >
                <View style={styles.metricLabelRow}>
                  <ArrowDownLeft size={13} color={palette.accent} />
                  <Text style={[styles.metricLabel, { color: palette.textMuted }]}>Income</Text>
                </View>
                <Text style={[styles.metricVal, { color: palette.accent }]} numberOfLines={1}>
                  {formatMoney(activeMonthSummary.incomeHalalas, currency, { hidden })}
                </Text>
              </View>

              <View
                style={[
                  styles.metricTile,
                  {
                    backgroundColor: palette.glassSubtle,
                    borderColor: palette.glassBorderOuter,
                  },
                ]}
              >
                <View style={styles.metricLabelRow}>
                  <ArrowUpRight size={13} color={palette.textMuted} />
                  <Text style={[styles.metricLabel, { color: palette.textMuted }]}>Expenses</Text>
                </View>
                <Text style={[styles.metricVal, { color: palette.text }]} numberOfLines={1}>
                  {formatMoney(activeMonthSummary.netExpenseHalalas, currency, { hidden })}
                </Text>
              </View>

              <View
                style={[
                  styles.metricTile,
                  {
                    backgroundColor: palette.glassSubtle,
                    borderColor: palette.glassBorderOuter,
                  },
                ]}
              >
                <View style={styles.metricLabelRow}>
                  <PiggyBank size={13} color={palette.accent} />
                  <Text style={[styles.metricLabel, { color: palette.textMuted }]}>Savings</Text>
                </View>
                <Text style={[styles.metricVal, { color: palette.accent }]} numberOfLines={1}>
                  {formatMoney(balances.savingsBalanceHalalas, currency, { hidden })}
                </Text>
              </View>
            </View>
          </LiquidGlassCard>

          {/* Floating Quick Actions */}
          <View style={styles.quickRow}>
            <LiquidGlassButton
              palette={palette}
              variant="primary"
              label="Expense"
              icon={<Plus size={16} color={palette.accentText} />}
              onPress={() => openNewTx('expense')}
              style={styles.flex}
            />
            <LiquidGlassButton
              palette={palette}
              variant="glass"
              label="Income"
              icon={<ArrowDownLeft size={16} color={palette.accent} />}
              onPress={() => openNewTx('income')}
              style={styles.flex}
            />
            <LiquidGlassButton
              palette={palette}
              variant="glass"
              label="Scan"
              icon={<ScanLine size={16} color={palette.accent} />}
              onPress={() => router.push('/scanner')}
              style={styles.flex}
            />
          </View>

          {/* Animated Budget Progress Card */}
          <LiquidGlassCard
            palette={palette}
            variant="surface"
            onPress={() => router.push('/(tabs)/budget')}
            accessibilityLabel="Monthly Budget"
          >
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>Monthly Budget</Text>
              <Text
                style={[
                  styles.cardBadge,
                  {
                    color:
                      budgetTone === 'danger'
                        ? palette.danger
                        : budgetTone === 'warning'
                          ? palette.warning
                          : palette.accent,
                  },
                ]}
              >
                {activeMonthSummary.effectiveBudgetLimitHalalas > 0
                  ? `${activeMonthSummary.budgetPercentUsed}% used`
                  : 'No limit set'}
              </Text>
            </View>
            {activeMonthSummary.effectiveBudgetLimitHalalas > 0 ? (
              <>
                <LiquidGlassProgressBar
                  palette={palette}
                  percent={activeMonthSummary.budgetPercentUsed}
                  tone={budgetTone}
                  height={9}
                />
                <Text style={[styles.mutedText, { color: palette.textMuted, marginTop: 9 }]}>
                  {activeMonthSummary.remainingBudgetHalalas >= 0
                    ? `${formatMoney(activeMonthSummary.remainingBudgetHalalas, currency, { hidden })} remaining of ${formatMoney(activeMonthSummary.effectiveBudgetLimitHalalas, currency, { hidden })}`
                    : `Over budget by ${formatMoney(Math.abs(activeMonthSummary.remainingBudgetHalalas), currency, { hidden })}`}
                </Text>
              </>
            ) : (
              <Text style={[styles.mutedText, { color: palette.textMuted }]}>
                Tap to set your monthly spending limit and category caps.
              </Text>
            )}
          </LiquidGlassCard>

          {/* Weekly Spending Mini Chart */}
          <LiquidGlassCard palette={palette} variant="surface">
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>7-Day Spending</Text>
              <Text style={[styles.cardSubVal, { color: palette.textMuted }]}>
                {formatMoney(weekly.thisWeekTotalHalalas, currency, { hidden })}
              </Text>
            </View>
            <Svg width="100%" height={98} viewBox="0 0 320 98">
              {weekly.dailyPoints.map((pt, idx) => {
                const x = 14 + idx * 44;
                const h =
                  pt.spentHalalas > 0
                    ? Math.max(8, Math.round((pt.spentHalalas / maxWeekly) * 56))
                    : 4;
                return (
                  <G key={pt.date}>
                    <Rect
                      x={x}
                      y={68 - h}
                      width={22}
                      height={h}
                      rx={6}
                      fill={pt.spentHalalas > 0 ? palette.accent : palette.glassTrack}
                    />
                    <SvgText
                      x={x + 11}
                      y={88}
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

          {/* AI Verified Insight Card */}
          {insights.length > 0 ? (
            <LiquidGlassCard
              palette={palette}
              variant="elevated"
              reflection
              onPress={() => router.push('/(tabs)/assistant')}
              accessibilityLabel="Ask AI Assistant"
            >
              <View style={styles.cardHeader}>
                <View style={styles.insightTitleRow}>
                  <Sparkles size={16} color={palette.accent} />
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    {insights[0].title}
                  </Text>
                </View>
                <Text style={[styles.linkText, { color: palette.accent }]}>Ask AI</Text>
              </View>
              <Text style={[styles.mutedText, { color: palette.textMuted }]}>
                {insights[0].body}
              </Text>
            </LiquidGlassCard>
          ) : null}

          {/* Recent Transactions */}
          <LiquidGlassCard palette={palette} variant="surface">
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>Recent Activity</Text>
              <Pressable onPress={() => router.push('/(tabs)/activity')} hitSlop={8}>
                <Text style={[styles.linkText, { color: palette.accent }]}>See all</Text>
              </Pressable>
            </View>
            {recentTransactions.length === 0 ? (
              <Text style={[styles.mutedText, { color: palette.textMuted }]}>
                No transactions recorded for this month yet.
              </Text>
            ) : (
              <View style={styles.listGap}>
                {recentTransactions.map((tx, idx) => {
                  const cat = state.categories.find((c) => c.id === tx.categoryId);
                  const isCredit =
                    tx.type === 'income' ||
                    tx.type === 'refund' ||
                    tx.type === 'savings_withdrawal';
                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => {
                        setEditingTx(tx);
                        setTxModalVisible(true);
                      }}
                      style={[
                        styles.txRow,
                        idx > 0 && {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: palette.glassBorderOuter,
                          paddingTop: 11,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.catIconBox,
                          {
                            backgroundColor: palette.glassSubtle,
                            borderColor: palette.glassBorderOuter,
                          },
                        ]}
                      >
                        <CategoryIcon
                          name={cat?.icon ?? 'layers'}
                          color={cat?.color ?? palette.textMuted}
                          size={16}
                        />
                      </View>
                      <View style={styles.txMeta}>
                        <Text style={[styles.txTitle, { color: palette.text }]} numberOfLines={1}>
                          {tx.description}
                        </Text>
                        <Text style={[styles.txSub, { color: palette.textMuted }]} numberOfLines={1}>
                          {tx.merchant} · {formatShortDate(tx.date)}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.txAmount,
                          { color: isCredit ? palette.accent : palette.text },
                        ]}
                      >
                        {isCredit ? '+' : '-'}
                        {formatMoney(tx.amountHalalas, currency, { hidden })}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </LiquidGlassCard>

          {/* Upcoming Recurring */}
          {upcomingRecurring.length > 0 ? (
            <LiquidGlassCard palette={palette} variant="surface">
              <View style={styles.cardHeader}>
                <View style={styles.insightTitleRow}>
                  <Repeat size={15} color={palette.accent} />
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Upcoming Recurring
                  </Text>
                </View>
                <Pressable onPress={() => router.push('/(tabs)/activity')} hitSlop={8}>
                  <Text style={[styles.linkText, { color: palette.accent }]}>Manage</Text>
                </Pressable>
              </View>
              <View style={styles.listGap}>
                {upcomingRecurring.map((rule) => (
                  <View key={rule.id} style={styles.upcomingRow}>
                    <View>
                      <Text style={[styles.txTitle, { color: palette.text }]}>{rule.title}</Text>
                      <Text style={[styles.txSub, { color: palette.textMuted }]}>
                        Due {formatShortDate(rule.nextDueDate)} · {rule.interval}
                      </Text>
                    </View>
                    <Text style={[styles.txAmount, { color: palette.text }]}>
                      {formatMoney(rule.amountHalalas, currency, { hidden })}
                    </Text>
                  </View>
                ))}
              </View>
            </LiquidGlassCard>
          ) : null}
        </ScrollView>

        <TransactionModal
          visible={txModalVisible}
          initialType={txModalType}
          editingTransaction={editingTx}
          onClose={() => setTxModalVisible(false)}
        />
      </SafeAreaView>
    </LiquidGlassBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, gap: 13, paddingBottom: 118 },
  monthBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  monthLabel: { fontSize: 14, fontWeight: '600' },
  balanceContent: { padding: 18, gap: 4 },
  balanceCaption: { fontSize: 12, fontWeight: '600' },
  balanceAmount: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.9,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 14,
  },
  metricTile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 3,
  },
  metricLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metricLabel: { fontSize: 11, fontWeight: '600' },
  metricVal: { fontSize: 13.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  quickRow: { flexDirection: 'row', gap: 10 },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardBadge: { fontSize: 12, fontWeight: '700' },
  cardSubVal: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  linkText: { fontSize: 13, fontWeight: '600' },
  mutedText: { fontSize: 13, lineHeight: 19 },
  insightTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  listGap: { gap: 11, marginTop: 4 },
  notifRow: { padding: 11, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, gap: 3 },
  notifTitle: { fontSize: 13, fontWeight: '600' },
  notifMsg: { fontSize: 12, lineHeight: 17 },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txMeta: { flex: 1, gap: 2 },
  txTitle: { fontSize: 14, fontWeight: '600' },
  txSub: { fontSize: 12 },
  txAmount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  upcomingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
