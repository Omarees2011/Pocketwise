import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Edit3, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  CATEGORY_COLOR_OPTIONS,
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
} from '../components/CategoryIcon';
import { ReportsView } from '../components/ReportsView';
import {
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassIconButton,
  LiquidGlassInput,
  LiquidGlassModal,
  LiquidGlassProgressBar,
  LiquidGlassSegmentedControl,
  LiquidGlassSelect,
  LiquidGlassSheet,
} from '../components/glass';
import { usePocketwise } from '../context/PocketwiseContext';
import { computeMonthlySummary } from '../services/calculations';
import { Category, CategoryIconKey } from '../types/finance';
import {
  formatHalalasInput,
  formatMoney,
  formatMonthLabel,
  parseNonNegativeAmountInput,
  shiftMonthKey,
} from '../utils/money';

type BudgetSubTab = 'budgets' | 'categories' | 'reports';

export const BudgetScreen: React.FC<{ initialSubTab?: BudgetSubTab }> = ({
  initialSubTab = 'budgets',
}) => {
  const {
    state,
    balances,
    activeMonthSummary,
    updateBudget,
    setCategoryBudget,
    addCategory,
    updateCategory,
    reassignAndDeleteCategory,
    pushToast,
  } = usePocketwise();

  const [subTab, setSubTab] = useState<BudgetSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const ccy = state.settings.currency;
  const hidden = state.settings.hideBalances;
  const activeMonth = state.settings.activeMonth;
  const prevMonth = shiftMonthKey(activeMonth, -1);
  const prevSummary = useMemo(() => computeMonthlySummary(state, prevMonth), [prevMonth, state]);

  const [editingOverall, setEditingOverall] = useState(false);
  const [overallInput, setOverallInput] = useState(
    formatHalalasInput(state.budget.monthlyOverallLimitHalalas)
  );
  const [customThresholdsInput, setCustomThresholdsInput] = useState(
    state.budget.thresholds.join(', ')
  );
  const [editingCatBudgetId, setEditingCatBudgetId] = useState<string | null>(null);
  const [catBudgetInput, setCatBudgetInput] = useState('');

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState<CategoryIconKey>('utensils');
  const [catColor, setCatColor] = useState('#16A34A');
  const [catBudget, setCatBudget] = useState('');
  const [catError, setCatError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState<string>('');
  const [deleteError, setDeleteError] = useState('');

  const handleSaveOverallBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const halalas = parseNonNegativeAmountInput(overallInput);
    if (halalas === null) {
      pushToast('Enter a valid non-negative spending limit', 'error');
      return;
    }
    updateBudget({ monthlyOverallLimitHalalas: halalas });
    setEditingOverall(false);
  };

  const handleSaveThresholds = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = customThresholdsInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0 && n <= 200);
    const unique = Array.from(new Set(parsed)).sort((a, b) => a - b);
    if (unique.length === 0) {
      pushToast('Enter at least one valid percentage (e.g., 50, 75, 90, 100)', 'error');
      return;
    }
    updateBudget({ thresholds: unique });
    setCustomThresholdsInput(unique.join(', '));
  };

  const openNewCategory = () => {
    setEditingCategory(null);
    setCatName('');
    setCatIcon('sparkles');
    setCatColor('#16A34A');
    setCatBudget('');
    setCatError('');
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: Category) => {
    setEditingCategory(cat);
    setCatName(cat.name);
    setCatIcon(cat.icon);
    setCatColor(cat.color);
    const existingBudget = state.budget.categoryBudgets[cat.id] ?? 0;
    setCatBudget(existingBudget > 0 ? formatHalalasInput(existingBudget) : '');
    setCatError('');
    setCatModalOpen(true);
  };

  const handleCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCatError('');
    if (!catName.trim()) {
      setCatError('Category name is required.');
      return;
    }
    const budgetHalalas = catBudget.trim() ? parseNonNegativeAmountInput(catBudget) : 0;
    if (budgetHalalas === null) {
      setCatError('Budget amount must be 0 or greater.');
      return;
    }

    if (editingCategory) {
      updateCategory(editingCategory.id, {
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
    setCatModalOpen(false);
  };

  const openDeleteCategory = (cat: Category) => {
    setDeleteTarget(cat);
    const fallback = state.categories.find((c) => c.id !== cat.id && !c.archived);
    setReassignTargetId(fallback?.id ?? '');
    setDeleteError('');
  };

  const handleConfirmDeleteCategory = () => {
    if (!deleteTarget) return;
    const res = reassignAndDeleteCategory(deleteTarget.id, reassignTargetId || null);
    if (!res.ok) {
      setDeleteError(res.reason ?? 'Could not delete category.');
      return;
    }
    setDeleteTarget(null);
  };

  const activeThresholds = state.budget.thresholds;
  const monthExpenseDelta = activeMonthSummary.netExpenseHalalas - prevSummary.netExpenseHalalas;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
            Budget & Planning
          </h1>
          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
            {formatMonthLabel(activeMonth)} · Budgets stay separate from your wallet balance
          </p>
        </div>

        {subTab === 'categories' && (
          <LiquidGlassButton
            variant="primary"
            size="sm"
            icon={<Plus size={15} />}
            onClick={openNewCategory}
          >
            New Category
          </LiquidGlassButton>
        )}
      </div>

      <LiquidGlassSegmentedControl
        value={subTab}
        onChange={setSubTab}
        options={[
          { id: 'budgets', label: 'Budgets' },
          { id: 'categories', label: 'Categories' },
          { id: 'reports', label: 'Reports & CSV' },
        ]}
      />

      {subTab === 'budgets' && (
        <div className="space-y-4">
          <LiquidGlassCard variant="hero" reflection className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#5A645E] dark:text-[#98A29D]">
                  {state.settings.isDemoMode
                    ? 'Example Monthly Spending Limit (Excludes 90 SAR Savings Allocation)'
                    : 'Overall Monthly Spending Limit'}
                </p>
                {!editingOverall ? (
                  <div className="mt-1.5 flex items-baseline gap-3">
                    <span className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums">
                      {formatMoney(activeMonthSummary.effectiveBudgetLimitHalalas, ccy, { hidden })}
                    </span>
                    {activeMonthSummary.rolloverBonusHalalas > 0 && (
                      <span className="text-xs text-[#168049] dark:text-[#34D399]">
                        Includes +{formatMoney(activeMonthSummary.rolloverBonusHalalas, ccy)} rollover
                      </span>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSaveOverallBudget} className="mt-2 flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={overallInput}
                      onChange={(e) => setOverallInput(e.target.value)}
                      className="w-40 min-h-[42px] px-3 rounded-xl liquid-glass-input text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#168049]/40"
                    />
                    <LiquidGlassButton type="submit" variant="primary" size="sm">
                      Save
                    </LiquidGlassButton>
                    <LiquidGlassButton
                      variant="glass"
                      size="sm"
                      onClick={() => setEditingOverall(false)}
                    >
                      Cancel
                    </LiquidGlassButton>
                  </form>
                )}
              </div>

              {!editingOverall && (
                <LiquidGlassButton
                  variant="glass"
                  size="sm"
                  icon={<Edit3 size={14} />}
                  onClick={() => {
                    setOverallInput(formatHalalasInput(state.budget.monthlyOverallLimitHalalas));
                    setEditingOverall(true);
                  }}
                >
                  Edit Limit
                </LiquidGlassButton>
              )}
            </div>

            <div className="mt-5">
              <LiquidGlassProgressBar
                height="lg"
                percent={activeMonthSummary.budgetPercentUsed}
                tone={
                  activeMonthSummary.budgetPercentUsed >= 100
                    ? 'danger'
                    : activeMonthSummary.budgetPercentUsed >= 90
                      ? 'warning'
                      : 'accent'
                }
              />
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-black/[0.06] dark:border-white/[0.08] text-xs">
              <div>
                <p className="text-[#5A645E] dark:text-[#98A29D]">Spent This Month</p>
                <p className="mt-1 text-sm font-semibold font-mono tabular-nums">
                  {formatMoney(activeMonthSummary.netExpenseHalalas, ccy, { hidden })}
                </p>
              </div>
              <div>
                <p className="text-[#5A645E] dark:text-[#98A29D]">Remaining Budget</p>
                <p
                  className={`mt-1 text-sm font-semibold font-mono tabular-nums ${
                    activeMonthSummary.remainingBudgetHalalas < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[#168049] dark:text-[#34D399]'
                  }`}
                >
                  {formatMoney(activeMonthSummary.remainingBudgetHalalas, ccy, { hidden })}
                </p>
              </div>
              <div>
                <p className="text-[#5A645E] dark:text-[#98A29D]">Actual Wallet Balance</p>
                <p className="mt-1 text-sm font-semibold font-mono tabular-nums">
                  {formatMoney(balances.availableBalanceHalalas, ccy, { hidden })}
                </p>
              </div>
              <div>
                <p className="text-[#5A645E] dark:text-[#98A29D]">vs Last Month</p>
                <p className="mt-1 text-sm font-semibold font-mono tabular-nums">
                  {formatMoney(monthExpenseDelta, ccy, { hidden, showSign: true })}
                </p>
              </div>
            </div>
          </LiquidGlassCard>

          <LiquidGlassCard variant="surface" className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold">Category Allocations</h2>
                <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
                  {state.settings.isDemoMode
                    ? 'Includes example allocations (Food 80, Entertainment 60, Shopping 40, Other 30 SAR)'
                    : 'Assign monthly targets per category'}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {activeMonthSummary.categoryBreakdown.map((item) => {
                const isEditing = editingCatBudgetId === item.category.id;
                const isOver = item.budgetHalalas > 0 && item.percentUsed >= 100;
                const isWarn = item.budgetHalalas > 0 && item.percentUsed >= 90 && !isOver;

                return (
                  <div
                    key={item.category.id}
                    className="py-2.5 border-b last:border-b-0 border-black/[0.06] dark:border-white/[0.08]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-xl liquid-glass-input flex items-center justify-center">
                          <CategoryIcon
                            icon={item.category.icon}
                            color={item.category.color}
                            size={17}
                          />
                        </div>
                        <div>
                          <p className="text-sm font-medium">{item.category.name}</p>
                          <p className="text-xs text-[#5A645E] dark:text-[#98A29D] font-mono tabular-nums">
                            {formatMoney(item.spentHalalas, ccy, { hidden })} spent
                            {item.budgetHalalas > 0 &&
                              ` · ${formatMoney(item.remainingHalalas, ccy, { hidden })} left`}
                          </p>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={catBudgetInput}
                            onChange={(e) => setCatBudgetInput(e.target.value)}
                            placeholder="0.00"
                            className="w-28 min-h-[38px] px-2.5 rounded-xl liquid-glass-input text-xs font-mono tabular-nums"
                          />
                          <LiquidGlassButton
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              const parsed = parseNonNegativeAmountInput(catBudgetInput);
                              if (parsed === null) {
                                pushToast('Enter a valid amount', 'error');
                                return;
                              }
                              setCategoryBudget(item.category.id, parsed);
                              setEditingCatBudgetId(null);
                            }}
                          >
                            Save
                          </LiquidGlassButton>
                          <LiquidGlassButton
                            variant="glass"
                            size="sm"
                            onClick={() => setEditingCatBudgetId(null)}
                          >
                            Cancel
                          </LiquidGlassButton>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-mono tabular-nums text-[#5A645E] dark:text-[#98A29D]">
                            {item.budgetHalalas > 0
                              ? `${item.percentUsed}% of ${formatMoney(item.budgetHalalas, ccy, { hidden })}`
                              : 'No limit'}
                          </span>
                          <LiquidGlassButton
                            variant="glass"
                            size="sm"
                            onClick={() => {
                              setEditingCatBudgetId(item.category.id);
                              setCatBudgetInput(
                                item.budgetHalalas > 0 ? formatHalalasInput(item.budgetHalalas) : ''
                              );
                            }}
                            className="!min-h-[36px] !px-3"
                          >
                            Set
                          </LiquidGlassButton>
                        </div>
                      )}
                    </div>

                    {item.budgetHalalas > 0 && (
                      <div className="mt-2.5">
                        <LiquidGlassProgressBar
                          height="sm"
                          percent={item.percentUsed}
                          tone={isOver ? 'danger' : isWarn ? 'warning' : 'accent'}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </LiquidGlassCard>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <LiquidGlassCard variant="surface" className="p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold">Budget Rollover</h3>
                  <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
                    Carry unused spending budget forward into next month. Separate from your actual
                    wallet balance, which always carries forward.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.budget.rolloverEnabled}
                  onClick={() => updateBudget({ rolloverEnabled: !state.budget.rolloverEnabled })}
                  className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors cursor-pointer ${
                    state.budget.rolloverEnabled
                      ? 'bg-[#168049] dark:bg-[#22C55E]'
                      : 'bg-black/15 dark:bg-white/20'
                  }`}
                >
                  <span
                    className={`block h-6 w-6 rounded-full bg-white shadow-xs transition-transform ${
                      state.budget.rolloverEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </LiquidGlassCard>

            <LiquidGlassCard variant="surface" className="p-5">
              <h3 className="text-sm font-semibold">Warning Thresholds (%)</h3>
              <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
                Active: {activeThresholds.map((t) => `${t}%`).join(', ')}
              </p>
              <form onSubmit={handleSaveThresholds} className="mt-3 flex items-center gap-2">
                <input
                  type="text"
                  value={customThresholdsInput}
                  onChange={(e) => setCustomThresholdsInput(e.target.value)}
                  placeholder="50, 75, 90, 100"
                  className="flex-1 min-h-[40px] px-3 rounded-xl liquid-glass-input text-xs font-mono"
                />
                <LiquidGlassButton type="submit" variant="primary" size="sm">
                  Update
                </LiquidGlassButton>
              </form>
            </LiquidGlassCard>
          </div>
        </div>
      )}

      {subTab === 'categories' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {state.categories.map((cat) => {
            const txCount = state.transactions.filter((t) => t.categoryId === cat.id).length;
            const assignedBudget = state.budget.categoryBudgets[cat.id] ?? 0;
            return (
              <LiquidGlassCard
                key={cat.id}
                variant="surface"
                className={`!rounded-2xl p-4 ${cat.archived ? 'opacity-60' : ''}`}
              >
                <div className="flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-2xl liquid-glass-input flex items-center justify-center shrink-0">
                        <CategoryIcon icon={cat.icon} color={cat.color} size={18} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{cat.name}</p>
                        <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
                          {txCount} tx ·{' '}
                          {assignedBudget > 0
                            ? formatMoney(assignedBudget, ccy, { hidden })
                            : 'No budget'}
                          {cat.archived ? ' · Archived' : ''}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <LiquidGlassButton
                      variant="glass"
                      size="sm"
                      icon={<Edit3 size={13} />}
                      onClick={() => openEditCategory(cat)}
                      className="!min-h-[38px] !px-3"
                    >
                      Edit
                    </LiquidGlassButton>
                    <LiquidGlassButton
                      variant="glass"
                      size="sm"
                      icon={cat.archived ? <RotateCcw size={13} /> : <Archive size={13} />}
                      onClick={() =>
                        updateCategory(cat.id, {
                          name: cat.name,
                          icon: cat.icon,
                          color: cat.color,
                          archived: !cat.archived,
                        })
                      }
                      className="!min-h-[38px] !px-3"
                    >
                      {cat.archived ? 'Restore' : 'Archive'}
                    </LiquidGlassButton>
                    {state.categories.length > 1 && (
                      <LiquidGlassIconButton
                        size="sm"
                        variant="danger"
                        onClick={() => openDeleteCategory(cat)}
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 size={14} />
                      </LiquidGlassIconButton>
                    )}
                  </div>
                </div>
              </LiquidGlassCard>
            );
          })}
        </div>
      )}

      {subTab === 'reports' && <ReportsView />}

      <LiquidGlassSheet
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        maxWidthClass="max-w-md"
        title={editingCategory ? 'Edit Category' : 'New Category'}
      >
        <form onSubmit={handleCategorySubmit} className="space-y-4">
          <LiquidGlassInput
            label="Category Name *"
            type="text"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="e.g., Coffee, Books, Fitness"
          />

          <LiquidGlassInput
            label={`Monthly Budget (${ccy}) — Optional`}
            type="text"
            inputMode="decimal"
            value={catBudget}
            onChange={(e) => setCatBudget(e.target.value)}
            placeholder="0.00"
            className="font-mono tabular-nums"
          />

          <div>
            <p className="text-xs font-medium text-[#5A645E] dark:text-[#98A29D] mb-2">Icon</p>
            <div className="grid grid-cols-5 gap-2">
              {CATEGORY_ICON_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setCatIcon(opt.key)}
                  title={opt.label}
                  className={`min-h-[42px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                    catIcon === opt.key
                      ? 'border-[#168049] bg-[#168049]/12 dark:border-[#34D399] dark:bg-[#22C55E]/15'
                      : 'liquid-glass-input'
                  }`}
                >
                  <CategoryIcon icon={opt.key} color={catColor} size={17} />
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#5A645E] dark:text-[#98A29D] mb-2">Color</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLOR_OPTIONS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setCatColor(color)}
                  style={{ backgroundColor: color }}
                  className={`h-8 w-8 rounded-full transition-transform cursor-pointer ${
                    catColor === color ? 'ring-2 ring-offset-2 ring-[#111413] dark:ring-white scale-110' : ''
                  }`}
                  aria-label={`Select color ${color}`}
                />
              ))}
            </div>
          </div>

          {catError && <p className="text-xs text-red-600 dark:text-red-400">{catError}</p>}

          <div className="pt-2 flex justify-end gap-3">
            <LiquidGlassButton variant="glass" onClick={() => setCatModalOpen(false)}>
              Cancel
            </LiquidGlassButton>
            <LiquidGlassButton type="submit" variant="primary">
              Save Category
            </LiquidGlassButton>
          </div>
        </form>
      </LiquidGlassSheet>

      <LiquidGlassModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.name ?? ''}"?`}
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-xs text-[#5A645E] dark:text-[#98A29D] leading-relaxed">
              Any existing transactions or recurring rules using this category must be safely
              reassigned to another category before deletion.
            </p>

            <LiquidGlassSelect
              label="Reassign references to:"
              value={reassignTargetId}
              onChange={(e) => setReassignTargetId(e.target.value)}
            >
              {state.categories
                .filter((c) => c.id !== deleteTarget.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </LiquidGlassSelect>

            {deleteError && <p className="text-xs text-red-600 dark:text-red-400">{deleteError}</p>}

            <div className="flex justify-end gap-3 pt-2">
              <LiquidGlassButton variant="glass" onClick={() => setDeleteTarget(null)}>
                Cancel
              </LiquidGlassButton>
              <LiquidGlassButton variant="danger" onClick={handleConfirmDeleteCategory}>
                Reassign & Delete
              </LiquidGlassButton>
            </div>
          </div>
        )}
      </LiquidGlassModal>
    </div>
  );
};
