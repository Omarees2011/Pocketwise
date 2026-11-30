import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  Trash2,
} from 'lucide-react-native';
import { CategoryIcon } from '../../src/components/CategoryIcon';
import {
  LiquidGlassBackdrop,
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassHeader,
  LiquidGlassInput,
  LiquidGlassSegmentedControl,
  LiquidGlassSheet,
} from '../../src/components/glass';
import { TransactionModal } from '../../src/components/TransactionModal';
import { usePocketwise } from '../../src/context/PocketwiseContext';
import {
  formatGroupDateHeader,
  formatHalalasInput,
  formatMoney,
  formatShortDate,
  getTodayDateString,
  isValidDateString,
  parseAmountInput,
} from '../../src/engine/money';
import { usePocketwiseTheme } from '../../src/theme/colors';
import {
  RecurringInterval,
  RecurringRule,
  Transaction,
  TransactionType,
} from '../../src/types/finance';

type Segment = 'transactions' | 'recurring';
type TypeFilter = 'all' | TransactionType;
type SortMode = 'newest' | 'highest' | 'lowest';

const SEGMENT_OPTIONS: { id: Segment; label: string }[] = [
  { id: 'transactions', label: 'Transactions' },
  { id: 'recurring', label: 'Recurring' },
];

export default function ActivityScreen() {
  const {
    state,
    createRecurringRule,
    updateRecurringRule,
    togglePauseRecurringRule,
    deleteRecurringRule,
  } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);

  const [segment, setSegment] = useState<Segment>('transactions');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');

  const [txModalVisible, setTxModalVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [ruleModalVisible, setRuleModalVisible] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null);
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleType, setRuleType] = useState<'income' | 'expense' | 'savings_contribution'>('expense');
  const [ruleAmount, setRuleAmount] = useState('');
  const [ruleMerchant, setRuleMerchant] = useState('');
  const [ruleCategoryId, setRuleCategoryId] = useState('cat-subscriptions');
  const [ruleInterval, setRuleInterval] = useState<RecurringInterval>('monthly');
  const [ruleCustomDays, setRuleCustomDays] = useState('14');
  const [ruleNextDue, setRuleNextDue] = useState(getTodayDateString());
  const [ruleGoalId, setRuleGoalId] = useState(state.goals[0]?.id ?? '');

  const hidden = state.settings.hideBalances;
  const currency = state.settings.currency;
  const today = getTodayDateString();
  const activeCategories = state.categories.filter((c) => !c.archived);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = state.transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      if (q) {
        const hay = `${tx.description} ${tx.merchant} ${tx.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === 'highest') {
      return [...list].sort((a, b) => b.amountHalalas - a.amountHalalas);
    }
    if (sortMode === 'lowest') {
      return [...list].sort((a, b) => a.amountHalalas - b.amountHalalas);
    }
    return [...list].sort((a, b) => b.date.localeCompare(a.date));
  }, [categoryFilter, search, sortMode, state.transactions, typeFilter]);

  const groupedTransactions = useMemo(() => {
    const groups: { date: string; label: string; items: Transaction[] }[] = [];
    for (const tx of filteredTransactions) {
      let existing = groups.find((g) => g.date === tx.date);
      if (!existing) {
        existing = {
          date: tx.date,
          label: formatGroupDateHeader(tx.date, today),
          items: [],
        };
        groups.push(existing);
      }
      existing.items.push(tx);
    }
    return groups;
  }, [filteredTransactions, today]);

  const openRuleModal = (rule?: RecurringRule) => {
    if (rule) {
      setEditingRule(rule);
      setRuleTitle(rule.title);
      setRuleType(rule.type);
      setRuleAmount(formatHalalasInput(rule.amountHalalas));
      setRuleMerchant(rule.merchant);
      setRuleCategoryId(rule.categoryId);
      setRuleInterval(rule.interval);
      setRuleCustomDays(String(rule.customIntervalDays ?? 14));
      setRuleNextDue(rule.nextDueDate);
      setRuleGoalId(rule.goalId ?? state.goals[0]?.id ?? '');
    } else {
      setEditingRule(null);
      setRuleTitle('');
      setRuleType('expense');
      setRuleAmount('');
      setRuleMerchant('');
      setRuleCategoryId(activeCategories[0]?.id ?? 'cat-other');
      setRuleInterval('monthly');
      setRuleCustomDays('14');
      setRuleNextDue(today);
      setRuleGoalId(state.goals[0]?.id ?? '');
    }
    setRuleModalVisible(true);
  };

  const handleSaveRule = () => {
    const halalas = parseAmountInput(ruleAmount);
    if (!halalas || !ruleTitle.trim()) {
      Alert.alert('Invalid Rule', 'Enter a title and positive amount.');
      return;
    }
    if (!isValidDateString(ruleNextDue)) {
      Alert.alert('Invalid Date', 'Enter next due date as YYYY-MM-DD.');
      return;
    }
    const payload = {
      title: ruleTitle.trim(),
      type: ruleType,
      amountHalalas: halalas,
      categoryId: ruleType === 'savings_contribution' ? 'cat-other' : ruleCategoryId,
      accountId: 'acc-wallet',
      goalId: ruleType === 'savings_contribution' ? ruleGoalId || undefined : undefined,
      merchant: ruleMerchant.trim() || ruleTitle.trim(),
      interval: ruleInterval,
      customIntervalDays:
        ruleInterval === 'custom' ? Math.max(1, Number(ruleCustomDays) || 14) : undefined,
      nextDueDate: ruleNextDue,
    };

    if (editingRule) {
      Alert.alert(
        'Update Recurring Schedule?',
        'Changes apply to future generated occurrences while keeping past transactions intact.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Save Changes',
            onPress: () => {
              updateRecurringRule(editingRule.id, payload);
              setRuleModalVisible(false);
            },
          },
        ]
      );
    } else {
      createRecurringRule(payload);
      setRuleModalVisible(false);
    }
  };

  return (
    <LiquidGlassBackdrop palette={palette}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.topSection}>
          <LiquidGlassHeader
            palette={palette}
            title="Activity"
            subtitle={
              segment === 'transactions'
                ? `${filteredTransactions.length} entries`
                : `${state.recurringRules.length} recurring schedules`
            }
            rightSlot={
              <LiquidGlassButton
                palette={palette}
                variant="primary"
                size="sm"
                label={segment === 'transactions' ? 'Add' : 'New Rule'}
                icon={<Plus size={15} color={palette.accentText} />}
                onPress={() => {
                  if (segment === 'transactions') {
                    setEditingTx(null);
                    setTxModalVisible(true);
                  } else {
                    openRuleModal();
                  }
                }}
              />
            }
          />

          <LiquidGlassSegmentedControl
            palette={palette}
            options={SEGMENT_OPTIONS}
            value={segment}
            onChange={setSegment}
          />
        </View>

        {segment === 'transactions' ? (
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <LiquidGlassInput
              palette={palette}
              value={search}
              onChangeText={setSearch}
              leftIcon={<Search size={16} color={palette.textMuted} />}
              placeholder="Search merchant, description, or note…"
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {(
                [
                  { id: 'all', label: 'All Types' },
                  { id: 'expense', label: 'Expenses' },
                  { id: 'income', label: 'Income' },
                  { id: 'savings_contribution', label: 'Savings' },
                  { id: 'refund', label: 'Refunds' },
                ] as { id: TypeFilter; label: string }[]
              ).map((f) => {
                const selected = typeFilter === f.id;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => setTypeFilter(f.id)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: selected ? palette.accent : palette.glassElevated,
                        borderColor: selected ? palette.accent : palette.glassBorderOuter,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        { color: selected ? palette.accentText : palette.text },
                      ]}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              <Pressable
                onPress={() => setCategoryFilter('all')}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: categoryFilter === 'all' ? palette.accentSoft : palette.glassElevated,
                    borderColor: categoryFilter === 'all' ? palette.accent : palette.glassBorderOuter,
                  },
                ]}
              >
                <Text style={[styles.filterText, { color: palette.text }]}>All Categories</Text>
              </Pressable>
              {activeCategories.map((cat) => (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryFilter(cat.id)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor:
                        categoryFilter === cat.id ? palette.accentSoft : palette.glassElevated,
                      borderColor:
                        categoryFilter === cat.id ? palette.accent : palette.glassBorderOuter,
                    },
                  ]}
                >
                  <Text style={[styles.filterText, { color: palette.text }]}>{cat.name}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.sortChipsRow}>
              {(['newest', 'highest', 'lowest'] as SortMode[]).map((mode) => (
                <Pressable
                  key={mode}
                  onPress={() => setSortMode(mode)}
                  style={[
                    styles.miniChip,
                    {
                      backgroundColor: sortMode === mode ? palette.glassElevated : 'transparent',
                      borderColor: sortMode === mode ? palette.glassBorderOuter : 'transparent',
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.miniChipText,
                      { color: sortMode === mode ? palette.text : palette.textMuted },
                    ]}
                  >
                    Sort: {mode === 'newest' ? 'Date' : mode === 'highest' ? 'Highest' : 'Lowest'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {groupedTransactions.length === 0 ? (
              <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.emptyCard}>
                <Text style={[styles.emptyTitle, { color: palette.text }]}>No matching transactions</Text>
                <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                  Adjust your filters or tap Add to record income, expenses, or savings.
                </Text>
              </LiquidGlassCard>
            ) : (
              groupedTransactions.map((group) => (
                <View key={group.date} style={styles.groupBlock}>
                  <Text style={[styles.groupLabel, { color: palette.textMuted }]}>{group.label}</Text>
                  <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.groupCard}>
                    {group.items.map((tx, idx) => {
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
                              paddingTop: 12,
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
                              {tx.merchant} · {cat?.name ?? 'Other'}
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
                  </LiquidGlassCard>
                </View>
              ))
            )}
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            {state.recurringRules.length === 0 ? (
              <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.emptyCard}>
                <Repeat size={22} color={palette.accent} />
                <Text style={[styles.emptyTitle, { color: palette.text }]}>No recurring schedules</Text>
                <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                  Automate allowances, subscriptions, or monthly goal transfers with duplicate-safe scheduling.
                </Text>
              </LiquidGlassCard>
            ) : (
              state.recurringRules.map((rule) => (
                <LiquidGlassCard
                  key={rule.id}
                  palette={palette}
                  variant="surface"
                  onPress={() => openRuleModal(rule)}
                  contentStyle={styles.ruleCardContent}
                >
                  <View style={styles.ruleTop}>
                    <View style={styles.txMeta}>
                      <Text style={[styles.txTitle, { color: palette.text }]}>{rule.title}</Text>
                      <Text style={[styles.txSub, { color: palette.textMuted }]}>
                        {rule.interval} · Next due {formatShortDate(rule.nextDueDate)}
                        {rule.paused ? ' · Paused' : ''}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.txAmount,
                        { color: rule.type === 'income' ? palette.accent : palette.text },
                      ]}
                    >
                      {formatMoney(rule.amountHalalas, currency, { hidden })}
                    </Text>
                  </View>
                  <View style={styles.ruleActions}>
                    <LiquidGlassButton
                      palette={palette}
                      variant="glass"
                      size="sm"
                      label={rule.paused ? 'Resume' : 'Pause'}
                      icon={
                        rule.paused ? (
                          <Play size={14} color={palette.accent} />
                        ) : (
                          <Pause size={14} color={palette.textMuted} />
                        )
                      }
                      onPress={() => togglePauseRecurringRule(rule.id)}
                    />
                    <LiquidGlassButton
                      palette={palette}
                      variant="danger"
                      size="sm"
                      label="Delete"
                      icon={<Trash2 size={14} color={palette.danger} />}
                      onPress={() =>
                        Alert.alert('Delete Recurring Rule', `Stop "${rule.title}"?`, [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => deleteRecurringRule(rule.id),
                          },
                        ])
                      }
                    />
                  </View>
                </LiquidGlassCard>
              ))
            )}
          </ScrollView>
        )}

        <TransactionModal
          visible={txModalVisible}
          editingTransaction={editingTx}
          onClose={() => setTxModalVisible(false)}
        />

        <LiquidGlassSheet
          palette={palette}
          visible={ruleModalVisible}
          title={editingRule ? 'Edit Recurring Rule' : 'New Recurring Rule'}
          leftLabel="Cancel"
          rightLabel="Save"
          onRightPress={handleSaveRule}
          onClose={() => setRuleModalVisible(false)}
        >
          <ScrollView contentContainerStyle={styles.sheetScroll} keyboardShouldPersistTaps="handled">
            <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.formGap}>
              <LiquidGlassInput
                palette={palette}
                label="Title"
                value={ruleTitle}
                onChangeText={setRuleTitle}
                placeholder="e.g. Monthly Allowance or iCloud+"
              />
              <LiquidGlassInput
                palette={palette}
                label={`Amount (${currency})`}
                value={ruleAmount}
                onChangeText={setRuleAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
              />
              <LiquidGlassInput
                palette={palette}
                label="Next Due Date (YYYY-MM-DD)"
                value={ruleNextDue}
                onChangeText={setRuleNextDue}
                placeholder="YYYY-MM-DD"
              />
            </LiquidGlassCard>

            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Type</Text>
            <View style={styles.filterRow}>
              {(
                [
                  { id: 'expense', label: 'Expense' },
                  { id: 'income', label: 'Income' },
                  { id: 'savings_contribution', label: 'Goal Transfer' },
                ] as { id: 'expense' | 'income' | 'savings_contribution'; label: string }[]
              ).map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => setRuleType(item.id)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: ruleType === item.id ? palette.accent : palette.glassElevated,
                      borderColor: ruleType === item.id ? palette.accent : palette.glassBorderOuter,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      { color: ruleType === item.id ? palette.accentText : palette.text },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Interval</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {(['daily', 'weekly', 'monthly', 'yearly', 'custom'] as RecurringInterval[]).map(
                (iv) => (
                  <Pressable
                    key={iv}
                    onPress={() => setRuleInterval(iv)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: ruleInterval === iv ? palette.accent : palette.glassElevated,
                        borderColor: ruleInterval === iv ? palette.accent : palette.glassBorderOuter,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        { color: ruleInterval === iv ? palette.accentText : palette.text },
                      ]}
                    >
                      {iv}
                    </Text>
                  </Pressable>
                )
              )}
            </ScrollView>

            {ruleInterval === 'custom' ? (
              <LiquidGlassCard palette={palette} variant="surface">
                <LiquidGlassInput
                  palette={palette}
                  label="Repeat Every (Days)"
                  value={ruleCustomDays}
                  onChangeText={setRuleCustomDays}
                  keyboardType="number-pad"
                />
              </LiquidGlassCard>
            ) : null}
          </ScrollView>
        </LiquidGlassSheet>
      </SafeAreaView>
    </LiquidGlassBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 10,
    paddingBottom: 6,
  },
  scroll: { padding: 16, gap: 12, paddingBottom: 118 },
  sheetScroll: { padding: 16, gap: 14, paddingBottom: 40 },
  formGap: { gap: 12 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  filterText: { fontSize: 12.5, fontWeight: '600' },
  sortChipsRow: { flexDirection: 'row', gap: 8 },
  miniChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 10 },
  miniChipText: { fontSize: 12, fontWeight: '600' },
  groupBlock: { gap: 6 },
  groupLabel: { fontSize: 12, fontWeight: '600', marginLeft: 4 },
  groupCard: { padding: 14, gap: 12 },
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
  emptyCard: {
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  ruleCardContent: { padding: 14, gap: 10 },
  ruleTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ruleActions: { flexDirection: 'row', gap: 8 },
  fieldLabel: { fontSize: 12, fontWeight: '600' },
});
