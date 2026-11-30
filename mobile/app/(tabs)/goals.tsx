import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  Target,
  Trash2,
} from 'lucide-react-native';
import {
  CATEGORY_COLOR_OPTIONS,
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
} from '../../src/components/CategoryIcon';
import {
  LiquidGlassBackdrop,
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassHeader,
  LiquidGlassIconButton,
  LiquidGlassInput,
  LiquidGlassModal,
  LiquidGlassProgressBar,
  LiquidGlassSheet,
} from '../../src/components/glass';
import { usePocketwise } from '../../src/context/PocketwiseContext';
import { estimateGoalCompletion } from '../../src/engine/calculations';
import {
  formatHalalasInput,
  formatMoney,
  formatShortDate,
  getTodayDateString,
  isValidDateString,
  parseAmountInput,
} from '../../src/engine/money';
import { usePocketwiseTheme } from '../../src/theme/colors';
import { CategoryIconKey, SavingsGoal } from '../../src/types/finance';

export default function GoalsScreen() {
  const {
    state,
    balances,
    createGoal,
    updateGoal,
    contributeToGoal,
    deleteGoal,
  } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);

  const [goalModalVisible, setGoalModalVisible] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalDeadline, setGoalDeadline] = useState('');
  const [goalIcon, setGoalIcon] = useState<CategoryIconKey>('sparkles');
  const [goalColor, setGoalColor] = useState(CATEGORY_COLOR_OPTIONS[0]);

  const [transferGoal, setTransferGoal] = useState<SavingsGoal | null>(null);
  const [transferType, setTransferType] = useState<'contribution' | 'withdrawal'>('contribution');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);

  const hidden = state.settings.hideBalances;
  const currency = state.settings.currency;
  const today = getTodayDateString();

  const totalTargetHalalas = state.goals.reduce((s, g) => s + g.targetAmountHalalas, 0);
  const totalSavedInGoalsHalalas = state.goals.reduce((s, g) => s + g.savedAmountHalalas, 0);
  const overallGoalPct =
    totalTargetHalalas > 0
      ? Math.min(100, Math.round((totalSavedInGoalsHalalas * 100) / totalTargetHalalas))
      : 0;

  const openGoalModal = (goal?: SavingsGoal) => {
    if (goal) {
      setEditingGoal(goal);
      setGoalName(goal.name);
      setGoalTarget(formatHalalasInput(goal.targetAmountHalalas));
      setGoalDeadline(goal.deadline ?? '');
      setGoalIcon(goal.icon);
      setGoalColor(goal.color);
    } else {
      setEditingGoal(null);
      setGoalName('');
      setGoalTarget('');
      setGoalDeadline('');
      setGoalIcon('sparkles');
      setGoalColor(CATEGORY_COLOR_OPTIONS[0]);
    }
    setGoalModalVisible(true);
  };

  const handleSaveGoal = () => {
    const targetHalalas = parseAmountInput(goalTarget);
    if (!goalName.trim() || !targetHalalas) {
      Alert.alert('Invalid Goal', 'Enter a goal name and a positive target amount.');
      return;
    }
    if (goalDeadline.trim() && !isValidDateString(goalDeadline.trim())) {
      Alert.alert('Invalid Deadline', 'Use YYYY-MM-DD format or leave blank.');
      return;
    }
    if (editingGoal) {
      updateGoal(editingGoal.id, {
        name: goalName.trim(),
        targetAmountHalalas: targetHalalas,
        deadline: goalDeadline.trim() || undefined,
        icon: goalIcon,
        color: goalColor,
      });
    } else {
      createGoal({
        name: goalName.trim(),
        targetAmountHalalas: targetHalalas,
        deadline: goalDeadline.trim() || undefined,
        icon: goalIcon,
        color: goalColor,
      });
    }
    setGoalModalVisible(false);
  };

  const openTransferModal = (goal: SavingsGoal, type: 'contribution' | 'withdrawal') => {
    setTransferGoal(goal);
    setTransferType(type);
    setTransferAmount('');
    setTransferNote('');
  };

  const handleTransfer = async () => {
    if (!transferGoal) return;
    const halalas = parseAmountInput(transferAmount);
    if (!halalas) {
      Alert.alert('Invalid Amount', 'Enter a valid positive amount.');
      return;
    }
    const res = await contributeToGoal({
      goalId: transferGoal.id,
      type: transferType,
      amountHalalas: halalas,
      date: today,
      accountId: 'acc-wallet',
      note: transferNote.trim() || undefined,
    });
    if (!res.ok) {
      Alert.alert('Transfer Blocked', res.error ?? 'Could not record transfer.');
      return;
    }
    setTransferGoal(null);
  };

  return (
    <LiquidGlassBackdrop palette={palette}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.topSection}>
          <LiquidGlassHeader
            palette={palette}
            title="Goals"
            subtitle={`${state.goals.length} active savings vault${state.goals.length === 1 ? '' : 's'}`}
            rightSlot={
              <LiquidGlassButton
                palette={palette}
                variant="primary"
                size="sm"
                label="New Goal"
                icon={<Plus size={15} color={palette.accentText} />}
                onPress={() => openGoalModal()}
              />
            }
          />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <LiquidGlassCard palette={palette} variant="hero" reflection contentStyle={styles.summaryContent}>
            <Text style={[styles.summaryCaption, { color: palette.textMuted }]}>
              Total Savings Vault
            </Text>
            <Text style={[styles.summaryAmount, { color: palette.accent }]}>
              {formatMoney(balances.savingsBalanceHalalas, currency, { hidden })}
            </Text>
            {totalTargetHalalas > 0 ? (
              <View style={styles.vaultProgress}>
                <LiquidGlassProgressBar palette={palette} percent={overallGoalPct} height={8} />
                <Text style={[styles.helperText, { color: palette.textMuted }]}>
                  {overallGoalPct}% of {formatMoney(totalTargetHalalas, currency, { hidden })} combined goal targets
                </Text>
              </View>
            ) : null}
            <Text style={[styles.helperText, { color: palette.textMuted }]}>
              Goal transfers move funds between Wallet and Savings Vault without inflating spending totals.
            </Text>
          </LiquidGlassCard>

          {state.goals.length === 0 ? (
            <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.emptyCard}>
              <Target size={24} color={palette.accent} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>No savings goals yet</Text>
              <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                Create a goal for an iPad, emergency buffer, or trip and track your monthly pace.
              </Text>
            </LiquidGlassCard>
          ) : (
            state.goals.map((goal) => {
              const est = estimateGoalCompletion(goal, state, today);
              const contribs = state.goalContributions.filter((c) => c.goalId === goal.id);
              const expanded = expandedGoalId === goal.id;
              const size = 58;
              const stroke = 6;
              const radius = (size - stroke) / 2;
              const circ = 2 * Math.PI * radius;
              const dashOffset = circ * (1 - est.progressPercent / 100);

              return (
                <LiquidGlassCard
                  key={goal.id}
                  palette={palette}
                  variant="elevated"
                  reflection
                  contentStyle={styles.goalCardContent}
                >
                  <Pressable onPress={() => openGoalModal(goal)} style={styles.goalTop}>
                    <View style={styles.ringWrap}>
                      <Svg width={size} height={size}>
                        <Circle
                          cx={size / 2}
                          cy={size / 2}
                          r={radius}
                          stroke={palette.glassTrack}
                          strokeWidth={stroke}
                          fill="none"
                        />
                        <Circle
                          cx={size / 2}
                          cy={size / 2}
                          r={radius}
                          stroke={goal.color}
                          strokeWidth={stroke}
                          strokeDasharray={`${circ} ${circ}`}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="round"
                          rotation="-90"
                          origin={`${size / 2}, ${size / 2}`}
                          fill="none"
                        />
                      </Svg>
                      <View style={styles.ringCenter}>
                        <CategoryIcon name={goal.icon} color={goal.color} size={18} />
                      </View>
                    </View>

                    <View style={styles.goalInfo}>
                      <View style={styles.goalTitleRow}>
                        <Text style={[styles.goalTitle, { color: palette.text }]} numberOfLines={1}>
                          {goal.name}
                        </Text>
                        {goal.completed ? (
                          <CheckCircle2 size={16} color={palette.accent} />
                        ) : null}
                      </View>
                      <Text style={[styles.goalAmounts, { color: palette.text }]}>
                        {formatMoney(goal.savedAmountHalalas, currency, { hidden })} of{' '}
                        {formatMoney(goal.targetAmountHalalas, currency, { hidden })} ({est.progressPercent}%)
                      </Text>
                      <Text style={[styles.helperText, { color: palette.textMuted }]}>
                        {goal.completed
                          ? 'Goal achieved!'
                          : est.estimatedDate
                            ? `Est. completion: ${formatShortDate(est.estimatedDate)}`
                            : goal.deadline
                              ? `Target date: ${formatShortDate(goal.deadline)}`
                              : 'Add contributions to estimate completion'}
                      </Text>
                    </View>
                  </Pressable>

                  <LiquidGlassProgressBar
                    palette={palette}
                    percent={est.progressPercent}
                    tone="custom"
                    customColor={goal.color}
                    height={6}
                  />

                  <View style={styles.goalActions}>
                    <LiquidGlassButton
                      palette={palette}
                      variant="primary"
                      size="sm"
                      label="Deposit"
                      icon={<ArrowUpRight size={14} color={palette.accentText} />}
                      onPress={() => openTransferModal(goal, 'contribution')}
                      style={styles.flex}
                    />
                    <LiquidGlassButton
                      palette={palette}
                      variant="glass"
                      size="sm"
                      label="Withdraw"
                      icon={<ArrowDownLeft size={14} color={palette.text} />}
                      onPress={() => openTransferModal(goal, 'withdrawal')}
                      disabled={goal.savedAmountHalalas <= 0}
                      style={styles.flex}
                    />
                    <LiquidGlassIconButton
                      palette={palette}
                      size="sm"
                      variant="ghost"
                      accessibilityLabel={expanded ? 'Collapse history' : 'Expand history'}
                      onPress={() => setExpandedGoalId(expanded ? null : goal.id)}
                    >
                      {expanded ? (
                        <ChevronUp size={16} color={palette.textMuted} />
                      ) : (
                        <ChevronDown size={16} color={palette.textMuted} />
                      )}
                    </LiquidGlassIconButton>
                  </View>

                  {expanded ? (
                    <View style={[styles.historyBox, { borderTopColor: palette.glassBorderOuter }]}>
                      <View style={styles.historyHeader}>
                        <Text style={[styles.historyTitle, { color: palette.textMuted }]}>
                          Contribution History ({contribs.length})
                        </Text>
                        <Pressable
                          onPress={() =>
                            Alert.alert('Delete Goal', `Delete "${goal.name}"?`, [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Delete',
                                style: 'destructive',
                                onPress: () => deleteGoal(goal.id),
                              },
                            ])
                          }
                          hitSlop={8}
                        >
                          <Trash2 size={15} color={palette.danger} />
                        </Pressable>
                      </View>
                      {contribs.length === 0 ? (
                        <Text style={[styles.helperText, { color: palette.textMuted }]}>
                          No deposits or withdrawals yet.
                        </Text>
                      ) : (
                        contribs.slice(0, 6).map((c) => (
                          <View key={c.id} style={styles.contribRow}>
                            <Text style={[styles.helperText, { color: palette.textMuted }]}>
                              {formatShortDate(c.date)} · {c.note || c.type}
                            </Text>
                            <Text
                              style={[
                                styles.contribAmount,
                                {
                                  color:
                                    c.type === 'contribution' ? palette.accent : palette.text,
                                },
                              ]}
                            >
                              {c.type === 'contribution' ? '+' : '-'}
                              {formatMoney(c.amountHalalas, currency, { hidden })}
                            </Text>
                          </View>
                        ))
                      )}
                    </View>
                  ) : null}
                </LiquidGlassCard>
              );
            })
          )}
        </ScrollView>

        <LiquidGlassSheet
          palette={palette}
          visible={goalModalVisible}
          title={editingGoal ? 'Edit Goal' : 'New Savings Goal'}
          leftLabel="Cancel"
          rightLabel="Save"
          onRightPress={handleSaveGoal}
          onClose={() => setGoalModalVisible(false)}
        >
          <ScrollView contentContainerStyle={styles.sheetScroll} keyboardShouldPersistTaps="handled">
            <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.formGap}>
              <LiquidGlassInput
                palette={palette}
                label="Goal Name"
                value={goalName}
                onChangeText={setGoalName}
                placeholder="e.g. New iPad or Emergency Fund"
              />
              <LiquidGlassInput
                palette={palette}
                label={`Target Amount (${currency})`}
                value={goalTarget}
                onChangeText={setGoalTarget}
                keyboardType="decimal-pad"
                placeholder="0.00"
              />
              <LiquidGlassInput
                palette={palette}
                label="Target Deadline (YYYY-MM-DD, optional)"
                value={goalDeadline}
                onChangeText={setGoalDeadline}
                placeholder="YYYY-MM-DD"
              />
            </LiquidGlassCard>

            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Icon</Text>
            <View style={styles.optionGrid}>
              {CATEGORY_ICON_OPTIONS.map((item) => {
                const selected = goalIcon === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setGoalIcon(item.key)}
                    style={[
                      styles.iconOption,
                      {
                        backgroundColor: selected ? palette.accentSoft : palette.glassElevated,
                        borderColor: selected ? palette.accent : palette.glassBorderOuter,
                      },
                    ]}
                  >
                    <CategoryIcon name={item.key} color={goalColor} size={18} />
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Accent Color</Text>
            <View style={styles.optionGrid}>
              {CATEGORY_COLOR_OPTIONS.map((color) => (
                <Pressable
                  key={color}
                  onPress={() => setGoalColor(color)}
                  style={[
                    styles.colorSwatch,
                    {
                      backgroundColor: color,
                      borderWidth: goalColor === color ? 3 : 0,
                      borderColor: palette.text,
                    },
                  ]}
                />
              ))}
            </View>
          </ScrollView>
        </LiquidGlassSheet>

        <LiquidGlassModal
          palette={palette}
          visible={Boolean(transferGoal)}
          title={`${transferType === 'contribution' ? 'Deposit to' : 'Withdraw from'} ${transferGoal?.name ?? ''}`}
          subtitle="Transfers stay neutral in spending analytics while updating your Wallet and Goal Vault."
          onClose={() => setTransferGoal(null)}
        >
          <LiquidGlassInput
            palette={palette}
            value={transferAmount}
            onChangeText={setTransferAmount}
            keyboardType="decimal-pad"
            placeholder={`Amount (${currency})`}
          />
          <LiquidGlassInput
            palette={palette}
            value={transferNote}
            onChangeText={setTransferNote}
            placeholder="Optional note"
          />
          <View style={styles.dialogActions}>
            <LiquidGlassButton
              palette={palette}
              variant="glass"
              label="Cancel"
              onPress={() => setTransferGoal(null)}
              style={styles.flex}
            />
            <LiquidGlassButton
              palette={palette}
              variant="primary"
              label="Confirm"
              onPress={() => void handleTransfer()}
              style={styles.flex}
            />
          </View>
        </LiquidGlassModal>
      </SafeAreaView>
    </LiquidGlassBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
  },
  scroll: { padding: 16, gap: 14, paddingBottom: 118 },
  sheetScroll: { padding: 16, gap: 14, paddingBottom: 40 },
  formGap: { gap: 12 },
  summaryContent: { padding: 18, gap: 6 },
  summaryCaption: { fontSize: 12, fontWeight: '600' },
  summaryAmount: {
    fontSize: 32,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  vaultProgress: { gap: 6, marginTop: 4 },
  helperText: { fontSize: 12, lineHeight: 17 },
  emptyCard: {
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  goalCardContent: { padding: 16, gap: 12 },
  goalTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ringWrap: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center' },
  ringCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  goalInfo: { flex: 1, gap: 3 },
  goalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  goalTitle: { fontSize: 16, fontWeight: '700' },
  goalAmounts: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  goalActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  historyBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyTitle: { fontSize: 12, fontWeight: '600' },
  contribRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  contribAmount: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  fieldLabel: { fontSize: 12, fontWeight: '600' },
  optionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  iconOption: {
    width: 46,
    height: 46,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatch: { width: 36, height: 36, borderRadius: 18 },
  dialogActions: { flexDirection: 'row', gap: 10 },
});
