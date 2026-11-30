import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Calendar, Trash2 } from 'lucide-react-native';
import { usePocketwise } from '../context/PocketwiseContext';
import {
  addDaysToDateString,
  CURRENCY_META,
  formatHalalasInput,
  getTodayDateString,
  isValidDateString,
  parseAmountInput,
} from '../engine/money';
import { usePocketwiseTheme } from '../theme/colors';
import { Transaction, TransactionType } from '../types/finance';
import { CategoryIcon } from './CategoryIcon';
import {
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassInput,
  LiquidGlassSheet,
} from './glass';

interface Props {
  visible: boolean;
  initialType?: TransactionType;
  editingTransaction?: Transaction | null;
  onClose: () => void;
}

const TX_TYPE_LABELS: { id: TransactionType; label: string }[] = [
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
  { id: 'refund', label: 'Refund' },
  { id: 'savings_contribution', label: 'Save' },
  { id: 'savings_withdrawal', label: 'Withdraw' },
];

export const TransactionModal: React.FC<Props> = ({
  visible,
  initialType = 'expense',
  editingTransaction,
  onClose,
}) => {
  const { state, addTransaction, updateTransaction, deleteTransaction } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);

  const activeCategories = state.categories.filter((c) => !c.archived);
  const spendAccounts = state.accounts.filter((a) => a.type !== 'savings');
  const currencyMeta = CURRENCY_META[state.settings.currency];

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountStr, setAmountStr] = useState('');
  const [description, setDescription] = useState('');
  const [merchant, setMerchant] = useState('');
  const [categoryId, setCategoryId] = useState(activeCategories[0]?.id ?? 'cat-other');
  const [accountId, setAccountId] = useState(spendAccounts[0]?.id ?? 'acc-wallet');
  const [goalId, setGoalId] = useState(state.goals[0]?.id ?? '');
  const [date, setDate] = useState(getTodayDateString());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const linkedReceipt = editingTransaction?.receiptId
    ? state.receipts.find((r) => r.id === editingTransaction.receiptId)
    : undefined;

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountStr(formatHalalasInput(editingTransaction.amountHalalas));
      setDescription(editingTransaction.description);
      setMerchant(editingTransaction.merchant);
      setCategoryId(editingTransaction.categoryId);
      setAccountId(editingTransaction.accountId);
      setGoalId(editingTransaction.goalId ?? state.goals[0]?.id ?? '');
      setDate(editingTransaction.date);
      setNote(editingTransaction.note ?? '');
    } else {
      setType(initialType);
      setAmountStr('');
      setDescription('');
      setMerchant('');
      setCategoryId(
        initialType === 'income'
          ? 'cat-other'
          : activeCategories[0]?.id ?? 'cat-other'
      );
      setAccountId(spendAccounts[0]?.id ?? 'acc-wallet');
      setGoalId(state.goals[0]?.id ?? '');
      setDate(getTodayDateString());
      setNote('');
    }
  }, [visible, editingTransaction, initialType]);

  const isSavingsTransfer = type === 'savings_contribution' || type === 'savings_withdrawal';

  const handleSave = async () => {
    setError(null);
    const halalas = parseAmountInput(amountStr);
    if (!halalas) {
      setError('Enter a valid positive amount (up to 2 decimal places).');
      return;
    }
    if (!description.trim()) {
      setError('Enter a short description for this entry.');
      return;
    }
    if (!isValidDateString(date)) {
      setError('Use a valid YYYY-MM-DD calendar date.');
      return;
    }
    if (isSavingsTransfer && !goalId && state.goals.length > 0) {
      setError('Select a savings goal for this transfer.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        type,
        amountHalalas: halalas,
        description: description.trim(),
        merchant: merchant.trim() || description.trim(),
        categoryId: isSavingsTransfer ? 'cat-other' : categoryId,
        accountId,
        goalId: isSavingsTransfer ? goalId || undefined : undefined,
        date,
        note: note.trim() || undefined,
      };

      if (editingTransaction) {
        updateTransaction(editingTransaction.id, payload);
      } else {
        await addTransaction(payload);
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transaction.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingTransaction) return;
    Alert.alert(
      'Delete Transaction',
      `Remove "${editingTransaction.description}"? This updates balances immediately.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteTransaction(editingTransaction.id);
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            onClose();
          },
        },
      ]
    );
  };

  return (
    <LiquidGlassSheet
      palette={palette}
      visible={visible}
      title={editingTransaction ? 'Edit Transaction' : 'New Transaction'}
      leftLabel="Cancel"
      rightLabel={saving ? 'Saving…' : 'Save'}
      onRightPress={() => void handleSave()}
      rightDisabled={saving}
      onClose={onClose}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {error ? (
          <View style={[styles.errorBox, { backgroundColor: palette.dangerSoft }]}>
            <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
          </View>
        ) : null}

        <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>Type</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {TX_TYPE_LABELS.map((item) => {
            const selected = type === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setType(item.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected ? palette.accent : palette.glassElevated,
                    borderColor: selected ? palette.accent : palette.glassBorderOuter,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: selected ? palette.accentText : palette.text },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <LiquidGlassCard palette={palette} variant="hero" reflection>
          <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>
            Amount ({currencyMeta.code})
          </Text>
          <TextInput
            value={amountStr}
            onChangeText={setAmountStr}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            style={[styles.amountInput, { color: palette.text }]}
          />
        </LiquidGlassCard>

        <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.formGap}>
          <LiquidGlassInput
            palette={palette}
            label="Description"
            value={description}
            onChangeText={setDescription}
            placeholder="e.g. Al Baik Lunch or Monthly Allowance"
          />

          <LiquidGlassInput
            palette={palette}
            label="Merchant / Source"
            value={merchant}
            onChangeText={setMerchant}
            placeholder="e.g. Jarir Bookstore"
          />

          <View style={styles.dateBlock}>
            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>
              Date (YYYY-MM-DD)
            </Text>
            <View
              style={[
                styles.dateRow,
                {
                  backgroundColor: palette.glassInput,
                  borderColor: palette.glassBorderOuter,
                },
              ]}
            >
              <Calendar size={16} color={palette.textMuted} />
              <TextInput
                value={date}
                onChangeText={setDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={palette.textMuted}
                style={[styles.dateInput, { color: palette.text }]}
              />
              <Pressable
                onPress={() => setDate(getTodayDateString())}
                style={[styles.miniBtn, { backgroundColor: palette.glassElevated }]}
              >
                <Text style={[styles.miniBtnText, { color: palette.text }]}>Today</Text>
              </Pressable>
              <Pressable
                onPress={() => setDate(addDaysToDateString(getTodayDateString(), -1))}
                style={[styles.miniBtn, { backgroundColor: palette.glassElevated }]}
              >
                <Text style={[styles.miniBtnText, { color: palette.text }]}>Yesterday</Text>
              </Pressable>
            </View>
          </View>
        </LiquidGlassCard>

        {!isSavingsTransfer ? (
          <View style={styles.block}>
            <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>Category</Text>
            <View style={styles.categoryGrid}>
              {activeCategories.map((cat) => {
                const selected = cat.id === categoryId;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategoryId(cat.id)}
                    style={[
                      styles.catChip,
                      {
                        backgroundColor: selected ? palette.accentSoft : palette.glassElevated,
                        borderColor: selected ? palette.accent : palette.glassBorderOuter,
                      },
                    ]}
                  >
                    <CategoryIcon name={cat.icon} color={cat.color} size={15} />
                    <Text style={[styles.catChipText, { color: palette.text }]} numberOfLines={1}>
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.block}>
            <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>
              Savings Goal (never double-counted as expense)
            </Text>
            {state.goals.length === 0 ? (
              <Text style={[styles.helperText, { color: palette.textMuted }]}>
                No savings goals yet. Transfer will credit your Savings Vault.
              </Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {state.goals.map((g) => {
                  const selected = goalId === g.id;
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => setGoalId(g.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected ? palette.accent : palette.glassElevated,
                          borderColor: selected ? palette.accent : palette.glassBorderOuter,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: selected ? palette.accentText : palette.text },
                        ]}
                      >
                        {g.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>
        )}

        <View style={styles.block}>
          <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>Account</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {spendAccounts.map((acc) => {
              const selected = acc.id === accountId;
              return (
                <Pressable
                  key={acc.id}
                  onPress={() => setAccountId(acc.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? palette.accent : palette.glassElevated,
                      borderColor: selected ? palette.accent : palette.glassBorderOuter,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: selected ? palette.accentText : palette.text },
                    ]}
                  >
                    {acc.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <LiquidGlassCard palette={palette} variant="surface">
          <LiquidGlassInput
            palette={palette}
            label="Note (optional)"
            value={note}
            onChangeText={setNote}
            multiline
            placeholder="Optional memo or receipt items…"
            inputStyle={styles.noteInput}
          />
        </LiquidGlassCard>

        {linkedReceipt?.imageUri ? (
          <LiquidGlassCard palette={palette} variant="surface">
            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Attached Receipt</Text>
            <Image
              source={{ uri: linkedReceipt.imageUri }}
              style={styles.receiptPreview}
              resizeMode="cover"
            />
          </LiquidGlassCard>
        ) : null}

        {editingTransaction ? (
          <LiquidGlassButton
            palette={palette}
            variant="danger"
            size="lg"
            label="Delete Transaction"
            icon={<Trash2 size={16} color={palette.danger} />}
            onPress={handleDelete}
            style={styles.deleteWrap}
          />
        ) : null}
      </ScrollView>
    </LiquidGlassSheet>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 40,
  },
  formGap: {
    gap: 12,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 13,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  amountInput: {
    fontSize: 32,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    paddingVertical: 6,
  },
  dateBlock: {
    gap: 6,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  dateInput: {
    flex: 1,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    paddingVertical: 8,
  },
  miniBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  miniBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  block: {
    gap: 4,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  catChipText: {
    fontSize: 13,
    fontWeight: '600',
    maxWidth: 120,
  },
  helperText: {
    fontSize: 13,
  },
  noteInput: {
    minHeight: 56,
    textAlignVertical: 'top',
  },
  receiptPreview: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    marginTop: 6,
  },
  deleteWrap: {
    marginTop: 4,
  },
});
