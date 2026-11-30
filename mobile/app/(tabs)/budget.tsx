import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Archive, ArchiveRestore, Plus, Trash2 } from 'lucide-react-native';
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
  LiquidGlassSegmentedControl,
  LiquidGlassSheet,
} from '../../src/components/glass';
import { ReportsSection } from '../../src/components/ReportsSection';
import { usePocketwise } from '../../src/context/PocketwiseContext';
import {
  formatHalalasInput,
  formatMoney,
  parseNonNegativeAmountInput,
} from '../../src/engine/money';
import { usePocketwiseTheme } from '../../src/theme/colors';
import { Category, CategoryIconKey } from '../../src/types/finance';

type Segment = 'budgets' | 'categories' | 'reports';

const SEGMENT_OPTIONS: { id: Segment; label: string }[] = [
  { id: 'budgets', label: 'Budgets' },
  { id: 'categories', label: 'Categories' },
  { id: 'reports', label: 'Reports' },
];

export default function BudgetScreen() {
  const {
    state,
    activeMonthSummary,
    updateBudget,
    setCategoryBudget,
    addCategory,
    updateCategory,
    reassignAndDeleteCategory,
  } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);

  const [segment, setSegment] = useState<Segment>('budgets');
  const [overallInput, setOverallInput] = useState(
    formatHalalasInput(state.budget.monthlyOverallLimitHalalas)
  );
  useEffect(() => {
    setOverallInput(formatHalalasInput(state.budget.monthlyOverallLimitHalalas));
  }, [state.budget.monthlyOverallLimitHalalas]);
  const [editingCatLimitId, setEditingCatLimitId] = useState<string | null>(null);
  const [catLimitStr, setCatLimitStr] = useState('');

  const [catModalVisible, setCatModalVisible] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState<CategoryIconKey>('utensils');
  const [catColor, setCatColor] = useState(CATEGORY_COLOR_OPTIONS[0]);
  const [catBudgetInput, setCatBudgetInput] = useState('');

  const [deleteTargetCat, setDeleteTargetCat] = useState<Category | null>(null);
  const [replacementCatId, setReplacementCatId] = useState<string>('');

  const hidden = state.settings.hideBalances;
  const currency = state.settings.currency;

  const saveOverallLimit = () => {
    const parsed = parseNonNegativeAmountInput(overallInput);
    if (parsed === null) {
      Alert.alert('Invalid Amount', 'Enter a valid non-negative spending limit.');
      return;
    }
    updateBudget({ monthlyOverallLimitHalalas: parsed });
  };

  const toggleThreshold = (t: number) => {
    const exists = state.budget.thresholds.includes(t);
    const next = exists
      ? state.budget.thresholds.filter((x) => x !== t)
      : [...state.budget.thresholds, t].sort((a, b) => a - b);
    updateBudget({ thresholds: next });
  };

  const openCategoryModal = (cat?: Category) => {
    if (cat) {
      setEditingCat(cat);
      setCatName(cat.name);
      setCatIcon(cat.icon);
      setCatColor(cat.color);
      setCatBudgetInput(
        formatHalalasInput(state.budget.categoryBudgets[cat.id] ?? 0)
      );
    } else {
      setEditingCat(null);
      setCatName('');
      setCatIcon('utensils');
      setCatColor(CATEGORY_COLOR_OPTIONS[0]);
      setCatBudgetInput('');
    }
    setCatModalVisible(true);
  };

  const handleSaveCategory = () => {
    if (!catName.trim()) {
      Alert.alert('Name Required', 'Enter a category name.');
      return;
    }
    const budgetHalalas = parseNonNegativeAmountInput(catBudgetInput) ?? 0;
    if (editingCat) {
      updateCategory(editingCat.id, {
        name: catName.trim(),
        icon: catIcon,
        color: catColor,
        budgetHalalas,
      });
    } else {
      addCategory({
        name: catName.trim(),
        icon: catIcon,
        color: catColor,
        budgetHalalas,
      });
    }
    setCatModalVisible(false);
  };

  const startDeleteCategory = (cat: Category) => {
    const fallback = state.categories.find((c) => c.id !== cat.id && !c.archived);
    setDeleteTargetCat(cat);
    setReplacementCatId(fallback?.id ?? '');
  };

  const confirmDeleteCategory = async () => {
    if (!deleteTargetCat) return;
    const res = await reassignAndDeleteCategory(
      deleteTargetCat.id,
      replacementCatId || null
    );
    if (!res.ok) {
      Alert.alert('Cannot Delete', res.reason ?? 'Choose a replacement category.');
      return;
    }
    setDeleteTargetCat(null);
  };

  const overallTone =
    activeMonthSummary.budgetPercentUsed >= 100
      ? 'danger'
      : activeMonthSummary.budgetPercentUsed >= 85
        ? 'warning'
        : 'accent';

  return (
    <LiquidGlassBackdrop palette={palette}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.topSection}>
          <LiquidGlassHeader
            palette={palette}
            title="Budget"
            subtitle={activeMonthSummary.month}
            rightSlot={
              segment === 'categories' ? (
                <LiquidGlassButton
                  palette={palette}
                  variant="primary"
                  size="sm"
                  label="New Category"
                  icon={<Plus size={15} color={palette.accentText} />}
                  onPress={() => openCategoryModal()}
                />
              ) : null
            }
          />

          <LiquidGlassSegmentedControl
            palette={palette}
            options={SEGMENT_OPTIONS}
            value={segment}
            onChange={setSegment}
          />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {segment === 'budgets' ? (
            <>
              <LiquidGlassCard palette={palette} variant="hero" reflection contentStyle={styles.cardGap}>
                <View style={styles.cardHeader}>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Overall Monthly Limit ({currency})
                  </Text>
                  {activeMonthSummary.effectiveBudgetLimitHalalas > 0 ? (
                    <Text
                      style={[
                        styles.pctText,
                        {
                          color:
                            overallTone === 'danger'
                              ? palette.danger
                              : overallTone === 'warning'
                                ? palette.warning
                                : palette.accent,
                        },
                      ]}
                    >
                      {activeMonthSummary.budgetPercentUsed}% used
                    </Text>
                  ) : null}
                </View>

                {activeMonthSummary.effectiveBudgetLimitHalalas > 0 ? (
                  <View style={styles.progressBlock}>
                    <LiquidGlassProgressBar
                      palette={palette}
                      percent={activeMonthSummary.budgetPercentUsed}
                      tone={overallTone}
                      height={9}
                    />
                    <Text style={[styles.helperText, { color: palette.textMuted }]}>
                      {activeMonthSummary.remainingBudgetHalalas >= 0
                        ? `${formatMoney(activeMonthSummary.remainingBudgetHalalas, currency, { hidden })} remaining of ${formatMoney(activeMonthSummary.effectiveBudgetLimitHalalas, currency, { hidden })}`
                        : `Over limit by ${formatMoney(Math.abs(activeMonthSummary.remainingBudgetHalalas), currency, { hidden })}`}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.limitRow}>
                  <LiquidGlassInput
                    palette={palette}
                    value={overallInput}
                    onChangeText={setOverallInput}
                    keyboardType="decimal-pad"
                    containerStyle={styles.flex}
                    inputStyle={styles.limitInputText}
                  />
                  <LiquidGlassButton
                    palette={palette}
                    variant="primary"
                    label="Apply"
                    onPress={saveOverallLimit}
                  />
                </View>

                {activeMonthSummary.rolloverBonusHalalas > 0 ? (
                  <Text style={[styles.helperText, { color: palette.accent }]}>
                    Includes +{formatMoney(activeMonthSummary.rolloverBonusHalalas, currency, { hidden })} rolled-over budget allowance from last month.
                  </Text>
                ) : null}

                <View style={[styles.switchRow, { borderTopColor: palette.glassBorderOuter }]}>
                  <View style={styles.switchTextCol}>
                    <Text style={[styles.switchTitle, { color: palette.text }]}>
                      Monthly Budget Rollover
                    </Text>
                    <Text style={[styles.helperText, { color: palette.textMuted }]}>
                      Carries unused spending allowance forward without altering your real wallet balance.
                    </Text>
                  </View>
                  <Switch
                    value={state.budget.rolloverEnabled}
                    onValueChange={(val) => updateBudget({ rolloverEnabled: val })}
                    trackColor={{ true: palette.accent }}
                  />
                </View>

                <View style={[styles.thresholdBlock, { borderTopColor: palette.glassBorderOuter }]}>
                  <Text style={[styles.switchTitle, { color: palette.text }]}>
                    Alert Thresholds
                  </Text>
                  <View style={styles.thresholdRow}>
                    {[50, 75, 90, 100].map((t) => {
                      const active = state.budget.thresholds.includes(t);
                      return (
                        <Pressable
                          key={t}
                          onPress={() => toggleThreshold(t)}
                          style={[
                            styles.threshChip,
                            {
                              backgroundColor: active ? palette.accentSoft : palette.glassSubtle,
                              borderColor: active ? palette.accent : palette.glassBorderOuter,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.threshText,
                              { color: active ? palette.accent : palette.textMuted },
                            ]}
                          >
                            {t}%
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </LiquidGlassCard>

              <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.cardGap}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  Category Budgets ({activeMonthSummary.month})
                </Text>
                <View style={styles.listGap}>
                  {activeMonthSummary.categoryBreakdown.map((item) => {
                    const isEditing = editingCatLimitId === item.category.id;
                    const over = item.budgetHalalas > 0 && item.spentHalalas > item.budgetHalalas;
                    const remaining = item.budgetHalalas - item.spentHalalas;
                    return (
                      <View key={item.category.id} style={styles.catBudgetRow}>
                        <View style={styles.catBudgetTop}>
                          <View style={styles.catLeft}>
                            <CategoryIcon
                              name={item.category.icon}
                              color={item.category.color}
                              size={16}
                            />
                            <Text style={[styles.catName, { color: palette.text }]}>
                              {item.category.name}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => {
                              if (isEditing) {
                                setEditingCatLimitId(null);
                              } else {
                                setEditingCatLimitId(item.category.id);
                                setCatLimitStr(formatHalalasInput(item.budgetHalalas));
                              }
                            }}
                            hitSlop={8}
                          >
                            <Text
                              style={[
                                styles.catAmount,
                                { color: over ? palette.danger : palette.text },
                              ]}
                            >
                              {formatMoney(item.spentHalalas, currency, { hidden })}
                              {item.budgetHalalas > 0
                                ? ` / ${formatMoney(item.budgetHalalas, currency, { hidden })}`
                                : ' · Set cap'}
                            </Text>
                          </Pressable>
                        </View>
                        {item.budgetHalalas > 0 ? (
                          <>
                            <LiquidGlassProgressBar
                              palette={palette}
                              percent={item.percentUsed}
                              tone={over ? 'danger' : 'custom'}
                              customColor={item.category.color}
                              height={7}
                            />
                            <Text
                              style={[
                                styles.capHint,
                                { color: over ? palette.danger : palette.textMuted },
                              ]}
                            >
                              {over
                                ? `Exceeded by ${formatMoney(Math.abs(remaining), currency, { hidden })}`
                                : `${formatMoney(remaining, currency, { hidden })} left`}
                            </Text>
                          </>
                        ) : null}
                        {isEditing ? (
                          <View style={styles.inlineEdit}>
                            <LiquidGlassInput
                              palette={palette}
                              value={catLimitStr}
                              onChangeText={setCatLimitStr}
                              keyboardType="decimal-pad"
                              placeholder="0.00 (0 removes cap)"
                              containerStyle={styles.flex}
                            />
                            <LiquidGlassButton
                              palette={palette}
                              variant="primary"
                              label="Save"
                              onPress={() => {
                                const parsed = parseNonNegativeAmountInput(catLimitStr);
                                if (parsed === null) return;
                                setCategoryBudget(item.category.id, parsed);
                                setEditingCatLimitId(null);
                              }}
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </LiquidGlassCard>
            </>
          ) : segment === 'categories' ? (
            <View style={styles.listGap}>
              {state.categories.map((cat) => (
                <LiquidGlassCard
                  key={cat.id}
                  palette={palette}
                  variant="surface"
                  onPress={() => openCategoryModal(cat)}
                  contentStyle={styles.catCardContent}
                >
                  <View style={styles.catLeft}>
                    <View
                      style={[
                        styles.catIconBox,
                        {
                          backgroundColor: palette.glassSubtle,
                          borderColor: palette.glassBorderOuter,
                        },
                      ]}
                    >
                      <CategoryIcon name={cat.icon} color={cat.color} size={18} />
                    </View>
                    <View>
                      <Text style={[styles.catName, { color: palette.text }]}>
                        {cat.name}
                        {cat.archived ? ' (Archived)' : ''}
                      </Text>
                      <Text style={[styles.helperText, { color: palette.textMuted }]}>
                        Cap:{' '}
                        {(state.budget.categoryBudgets[cat.id] ?? 0) > 0
                          ? formatMoney(state.budget.categoryBudgets[cat.id], currency, { hidden })
                          : 'None'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.catActions}>
                    <LiquidGlassIconButton
                      palette={palette}
                      size="sm"
                      variant="ghost"
                      accessibilityLabel={cat.archived ? 'Restore category' : 'Archive category'}
                      onPress={() =>
                        updateCategory(cat.id, {
                          name: cat.name,
                          icon: cat.icon,
                          color: cat.color,
                          archived: !cat.archived,
                        })
                      }
                    >
                      {cat.archived ? (
                        <ArchiveRestore size={15} color={palette.accent} />
                      ) : (
                        <Archive size={15} color={palette.textMuted} />
                      )}
                    </LiquidGlassIconButton>
                    {state.categories.length > 1 ? (
                      <LiquidGlassIconButton
                        palette={palette}
                        size="sm"
                        variant="danger"
                        accessibilityLabel="Delete category"
                        onPress={() => startDeleteCategory(cat)}
                      >
                        <Trash2 size={15} color={palette.danger} />
                      </LiquidGlassIconButton>
                    ) : null}
                  </View>
                </LiquidGlassCard>
              ))}
            </View>
          ) : (
            <ReportsSection />
          )}
        </ScrollView>

        <LiquidGlassSheet
          palette={palette}
          visible={catModalVisible}
          title={editingCat ? 'Edit Category' : 'New Category'}
          leftLabel="Cancel"
          rightLabel="Save"
          onRightPress={handleSaveCategory}
          onClose={() => setCatModalVisible(false)}
        >
          <ScrollView contentContainerStyle={styles.sheetScroll} keyboardShouldPersistTaps="handled">
            <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.cardGap}>
              <LiquidGlassInput
                palette={palette}
                label="Category Name"
                value={catName}
                onChangeText={setCatName}
                placeholder="e.g. Sports or Gifts"
              />
              <LiquidGlassInput
                palette={palette}
                label={`Monthly Budget Cap (${currency}, optional)`}
                value={catBudgetInput}
                onChangeText={setCatBudgetInput}
                keyboardType="decimal-pad"
                placeholder="0.00"
              />
            </LiquidGlassCard>

            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Icon</Text>
            <View style={styles.optionGrid}>
              {CATEGORY_ICON_OPTIONS.map((item) => {
                const selected = catIcon === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setCatIcon(item.key)}
                    style={[
                      styles.iconOption,
                      {
                        backgroundColor: selected ? palette.accentSoft : palette.glassElevated,
                        borderColor: selected ? palette.accent : palette.glassBorderOuter,
                      },
                    ]}
                  >
                    <CategoryIcon name={item.key} color={catColor} size={18} />
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Color</Text>
            <View style={styles.optionGrid}>
              {CATEGORY_COLOR_OPTIONS.map((color) => (
                <Pressable
                  key={color}
                  onPress={() => setCatColor(color)}
                  style={[
                    styles.colorSwatch,
                    {
                      backgroundColor: color,
                      borderWidth: catColor === color ? 3 : 0,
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
          visible={Boolean(deleteTargetCat)}
          title={`Delete "${deleteTargetCat?.name ?? ''}"`}
          subtitle="Any existing transactions or recurring rules under this category will be safely reassigned in SQLite to:"
          onClose={() => setDeleteTargetCat(null)}
        >
          <ScrollView style={styles.reassignList}>
            {state.categories
              .filter((c) => c.id !== deleteTargetCat?.id)
              .map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => setReplacementCatId(c.id)}
                  style={[
                    styles.reassignRow,
                    {
                      backgroundColor:
                        replacementCatId === c.id ? palette.accentSoft : palette.glassSubtle,
                      borderColor:
                        replacementCatId === c.id ? palette.accent : palette.glassBorderOuter,
                    },
                  ]}
                >
                  <CategoryIcon name={c.icon} color={c.color} size={15} />
                  <Text style={[styles.catName, { color: palette.text }]}>{c.name}</Text>
                </Pressable>
              ))}
          </ScrollView>
          <View style={styles.dialogActions}>
            <LiquidGlassButton
              palette={palette}
              variant="glass"
              label="Cancel"
              onPress={() => setDeleteTargetCat(null)}
              style={styles.flex}
            />
            <LiquidGlassButton
              palette={palette}
              variant="danger"
              label="Reassign & Delete"
              onPress={() => void confirmDeleteCategory()}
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
    gap: 10,
    paddingBottom: 6,
  },
  scroll: { padding: 16, gap: 14, paddingBottom: 118 },
  sheetScroll: { padding: 16, gap: 14, paddingBottom: 40 },
  cardGap: { gap: 12 },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  pctText: { fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  progressBlock: { gap: 6 },
  limitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  limitInputText: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  switchTextCol: { flex: 1, gap: 3 },
  switchTitle: { fontSize: 14, fontWeight: '600' },
  helperText: { fontSize: 12, lineHeight: 17 },
  thresholdBlock: {
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  thresholdRow: { flexDirection: 'row', gap: 8 },
  threshChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
  },
  threshText: { fontSize: 12, fontWeight: '700' },
  listGap: { gap: 12 },
  catBudgetRow: { gap: 6 },
  catBudgetTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  catLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catName: { fontSize: 14, fontWeight: '600' },
  catAmount: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  capHint: { fontSize: 11.5, fontWeight: '500' },
  inlineEdit: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  catCardContent: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catActions: { flexDirection: 'row', gap: 8 },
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
  reassignList: { maxHeight: 200 },
  reassignRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  dialogActions: { flexDirection: 'row', gap: 10 },
});
