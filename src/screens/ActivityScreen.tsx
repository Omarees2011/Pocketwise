import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  Edit3,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  Trash2,
} from 'lucide-react';
import { CategoryIcon } from '../components/CategoryIcon';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassIconButton,
  LiquidGlassInput,
  LiquidGlassSegmentedControl,
  LiquidGlassSelect,
  LiquidGlassSheet,
} from '../components/glass';
import { usePocketwise } from '../context/PocketwiseContext';
import { RecurringInterval, RecurringRule, Transaction, TransactionType } from '../types/finance';
import {
  formatGroupDateHeader,
  formatHalalasInput,
  formatMoney,
  formatShortDate,
  getTodayDateString,
  parseAmountInput,
} from '../utils/money';

interface ActivityScreenProps {
  onOpenTransactionModal: (type: TransactionType, editing?: Transaction | null) => void;
  onOpenScanner: () => void;
}

type ActivitySubTab = 'transactions' | 'recurring';
type SortMode = 'newest' | 'oldest' | 'highest' | 'lowest';

export const ActivityScreen: React.FC<ActivityScreenProps> = ({
  onOpenTransactionModal,
  onOpenScanner,
}) => {
  const {
    state,
    createRecurringRule,
    updateRecurringRule,
    togglePauseRecurringRule,
    deleteRecurringRule,
  } = usePocketwise();

  const [subTab, setSubTab] = useState<ActivitySubTab>('transactions');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null);
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleType, setRuleType] = useState<'income' | 'expense' | 'savings_contribution'>('expense');
  const [ruleAmount, setRuleAmount] = useState('');
  const [ruleCategoryId, setRuleCategoryId] = useState('cat-subscriptions');
  const [ruleAccountId, setRuleAccountId] = useState('acc-wallet');
  const [ruleGoalId, setRuleGoalId] = useState('');
  const [ruleMerchant, setRuleMerchant] = useState('');
  const [ruleInterval, setRuleInterval] = useState<RecurringInterval>('monthly');
  const [ruleCustomDays, setRuleCustomDays] = useState('14');
  const [ruleNextDue, setRuleNextDue] = useState(getTodayDateString());
  const [ruleError, setRuleError] = useState('');
  const [confirmSignificantEdit, setConfirmSignificantEdit] = useState(false);
  const [deleteRuleTarget, setDeleteRuleTarget] = useState<RecurringRule | null>(null);

  const ccy = state.settings.currency;
  const hidden = state.settings.hideBalances;
  const today = getTodayDateString();

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = state.transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      if (q) {
        const catName = state.categories.find((c) => c.id === tx.categoryId)?.name ?? '';
        const haystack = `${tx.description} ${tx.merchant} ${tx.note ?? ''} ${catName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortMode === 'newest') return b.date.localeCompare(a.date);
      if (sortMode === 'oldest') return a.date.localeCompare(b.date);
      if (sortMode === 'highest') return b.amountHalalas - a.amountHalalas;
      return a.amountHalalas - b.amountHalalas;
    });
    return list;
  }, [categoryFilter, search, sortMode, state.categories, state.transactions, typeFilter]);

  const groupedByDate = useMemo(() => {
    const groups: { date: string; items: Transaction[] }[] = [];
    for (const tx of filteredTransactions) {
      const last = groups[groups.length - 1];
      if (last && last.date === tx.date) {
        last.items.push(tx);
      } else {
        groups.push({ date: tx.date, items: [tx] });
      }
    }
    return groups;
  }, [filteredTransactions]);

  const openNewRule = () => {
    setEditingRule(null);
    setRuleTitle('');
    setRuleType('expense');
    setRuleAmount('');
    setRuleCategoryId('cat-subscriptions');
    setRuleAccountId(state.accounts.find((a) => a.type !== 'savings')?.id ?? 'acc-wallet');
    setRuleGoalId(state.goals[0]?.id ?? '');
    setRuleMerchant('');
    setRuleInterval('monthly');
    setRuleCustomDays('14');
    setRuleNextDue(today);
    setRuleError('');
    setRuleModalOpen(true);
  };

  const openEditRule = (rule: RecurringRule) => {
    setEditingRule(rule);
    setRuleTitle(rule.title);
    setRuleType(rule.type);
    setRuleAmount(formatHalalasInput(rule.amountHalalas));
    setRuleCategoryId(rule.categoryId);
    setRuleAccountId(rule.accountId);
    setRuleGoalId(rule.goalId ?? '');
    setRuleMerchant(rule.merchant);
    setRuleInterval(rule.interval);
    setRuleCustomDays(String(rule.customIntervalDays ?? 14));
    setRuleNextDue(rule.nextDueDate);
    setRuleError('');
    setRuleModalOpen(true);
  };

  const commitRuleSave = () => {
    const halalas = parseAmountInput(ruleAmount);
    if (halalas === null) return;
    const payload = {
      title: ruleTitle.trim(),
      type: ruleType,
      amountHalalas: halalas,
      categoryId: ruleType === 'savings_contribution' ? 'cat-other' : ruleCategoryId,
      accountId: ruleAccountId,
      goalId: ruleType === 'savings_contribution' && ruleGoalId ? ruleGoalId : undefined,
      merchant: ruleMerchant.trim() || ruleTitle.trim(),
      interval: ruleInterval,
      customIntervalDays:
        ruleInterval === 'custom' ? Math.max(1, Number(ruleCustomDays) || 14) : undefined,
      nextDueDate: ruleNextDue,
    };

    if (editingRule) {
      updateRecurringRule(editingRule.id, payload);
    } else {
      createRecurringRule(payload);
    }
    setConfirmSignificantEdit(false);
    setRuleModalOpen(false);
  };

  const handleRuleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRuleError('');
    const halalas = parseAmountInput(ruleAmount);
    if (!ruleTitle.trim()) {
      setRuleError('Rule title is required.');
      return;
    }
    if (halalas === null || halalas <= 0) {
      setRuleError('Enter a valid positive amount.');
      return;
    }
    if (
      editingRule &&
      (editingRule.amountHalalas !== halalas ||
        editingRule.interval !== ruleInterval ||
        editingRule.type !== ruleType)
    ) {
      setConfirmSignificantEdit(true);
      return;
    }
    commitRuleSave();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Activity</h1>
          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
            Ledger history, filters, and recurring rules
          </p>
        </div>

        <div className="flex items-center gap-2">
          <LiquidGlassButton
            variant="glass"
            size="sm"
            icon={<Camera size={15} />}
            onClick={onOpenScanner}
          >
            Scan
          </LiquidGlassButton>
          <LiquidGlassButton
            variant="primary"
            size="sm"
            icon={<Plus size={15} />}
            onClick={() =>
              subTab === 'transactions' ? onOpenTransactionModal('expense') : openNewRule()
            }
          >
            {subTab === 'transactions' ? 'Add Transaction' : 'New Recurring Rule'}
          </LiquidGlassButton>
        </div>
      </div>

      <LiquidGlassSegmentedControl
        value={subTab}
        onChange={setSubTab}
        options={[
          { id: 'transactions', label: `Transactions (${state.transactions.length})` },
          { id: 'recurring', label: `Recurring (${state.recurringRules.length})` },
        ]}
      />

      {subTab === 'transactions' && (
        <>
          <LiquidGlassCard variant="elevated" className="!rounded-2xl p-4 space-y-3">
            <LiquidGlassInput
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search size={16} />}
              placeholder="Search merchant, description, category, or note..."
            />

            <div className="flex flex-wrap items-center gap-2">
              <LiquidGlassSelect
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
                aria-label="Filter by transaction type"
                className="!min-h-[40px] !text-xs !font-medium !rounded-xl"
              >
                <option value="all">All Types</option>
                <option value="expense">Expenses</option>
                <option value="income">Income</option>
                <option value="refund">Refunds</option>
                <option value="savings_contribution">Savings Deposits</option>
                <option value="savings_withdrawal">Savings Withdrawals</option>
              </LiquidGlassSelect>

              <LiquidGlassSelect
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="!min-h-[40px] !text-xs !font-medium !rounded-xl"
              >
                <option value="all">All Categories</option>
                {state.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </LiquidGlassSelect>

              <LiquidGlassSelect
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Sort transactions"
                className="!min-h-[40px] !text-xs !font-medium !rounded-xl"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="highest">Highest amount</option>
                <option value="lowest">Lowest amount</option>
              </LiquidGlassSelect>

              {(search || typeFilter !== 'all' || categoryFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setTypeFilter('all');
                    setCategoryFilter('all');
                  }}
                  className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-[#168049] dark:text-[#34D399] cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          </LiquidGlassCard>

          {groupedByDate.length === 0 ? (
            <LiquidGlassCard variant="surface" className="py-14 px-6 text-center">
              <p className="text-sm font-semibold">No matching transactions</p>
              <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
                Try adjusting your search or add a new transaction.
              </p>
            </LiquidGlassCard>
          ) : (
            <div className="space-y-4">
              {groupedByDate.map((group) => (
                <LiquidGlassCard key={group.date} variant="surface" className="p-4 sm:p-5">
                  <p className="text-xs font-semibold text-[#5A645E] dark:text-[#98A29D] mb-2">
                    {sortMode === 'highest' || sortMode === 'lowest'
                      ? formatShortDate(group.date)
                      : formatGroupDateHeader(group.date, today)}
                  </p>
                  <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {group.items.map((tx) => {
                      const cat = state.categories.find((c) => c.id === tx.categoryId);
                      const acc = state.accounts.find((a) => a.id === tx.accountId);
                      const isPositive = tx.type === 'income' || tx.type === 'refund';
                      const isSavings =
                        tx.type === 'savings_contribution' || tx.type === 'savings_withdrawal';
                      return (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => onOpenTransactionModal(tx.type, tx)}
                          className="w-full py-3.5 px-2 flex items-center justify-between gap-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] rounded-2xl transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-10 w-10 rounded-2xl liquid-glass-input flex items-center justify-center shrink-0">
                              {tx.type === 'income' ? (
                                <ArrowDownLeft size={18} className="text-[#168049] dark:text-[#34D399]" />
                              ) : isSavings ? (
                                <ArrowUpRight size={18} className="text-[#168049] dark:text-[#34D399]" />
                              ) : (
                                <CategoryIcon icon={cat?.icon ?? 'layers'} color={cat?.color} size={18} />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{tx.description}</p>
                              <p className="text-xs text-[#5A645E] dark:text-[#98A29D] truncate">
                                {tx.merchant} · {isSavings ? 'Savings Transfer' : cat?.name ?? 'Other'} ·{' '}
                                {acc?.name ?? 'Wallet'}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <p
                              className={`text-sm font-semibold font-mono tabular-nums ${
                                isPositive ? 'text-[#168049] dark:text-[#34D399]' : ''
                              }`}
                            >
                              {formatMoney(
                                tx.type === 'income' || tx.type === 'refund' || tx.type === 'savings_withdrawal'
                                  ? tx.amountHalalas
                                  : -tx.amountHalalas,
                                ccy,
                                { hidden, showSign: true }
                              )}
                            </p>
                            {tx.type === 'refund' && (
                              <p className="text-[11px] text-[#168049] dark:text-[#34D399]">Refund</p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </LiquidGlassCard>
              ))}
            </div>
          )}
        </>
      )}

      {subTab === 'recurring' && (
        <div className="space-y-3">
          {state.recurringRules.length === 0 ? (
            <LiquidGlassCard variant="surface" className="py-14 px-6 text-center">
              <Repeat size={24} className="mx-auto text-[#5A645E] dark:text-[#98A29D]" />
              <p className="mt-3 text-sm font-semibold">No recurring rules configured</p>
              <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
                Automate monthly allowances, subscriptions, or regular savings contributions.
              </p>
              <LiquidGlassButton variant="primary" size="sm" onClick={openNewRule} className="mt-4">
                Create First Rule
              </LiquidGlassButton>
            </LiquidGlassCard>
          ) : (
            state.recurringRules.map((rule) => {
              const cat = state.categories.find((c) => c.id === rule.categoryId);
              return (
                <LiquidGlassCard
                  key={rule.id}
                  variant="surface"
                  className={`!rounded-2xl p-4 ${rule.paused ? 'opacity-65' : ''}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-2xl liquid-glass-input flex items-center justify-center shrink-0">
                        <CategoryIcon icon={cat?.icon ?? 'repeat'} color={cat?.color} size={18} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{rule.title}</p>
                        <p className="text-xs text-[#5A645E] dark:text-[#98A29D] capitalize">
                          {rule.interval === 'custom'
                            ? `Every ${rule.customIntervalDays} days`
                            : rule.interval}{' '}
                          · Next {formatShortDate(rule.nextDueDate)} ·{' '}
                          {rule.paused ? 'Paused' : 'Active'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <span
                        className={`text-sm font-semibold font-mono tabular-nums ${
                          rule.type === 'income' ? 'text-[#168049] dark:text-[#34D399]' : ''
                        }`}
                      >
                        {formatMoney(
                          rule.type === 'income' ? rule.amountHalalas : -rule.amountHalalas,
                          ccy,
                          { hidden, showSign: true }
                        )}
                      </span>

                      <div className="flex items-center gap-1">
                        <LiquidGlassIconButton
                          size="sm"
                          onClick={() => togglePauseRecurringRule(rule.id)}
                          aria-label={rule.paused ? 'Resume rule' : 'Pause rule'}
                        >
                          {rule.paused ? <Play size={15} /> : <Pause size={15} />}
                        </LiquidGlassIconButton>
                        <LiquidGlassIconButton
                          size="sm"
                          onClick={() => openEditRule(rule)}
                          aria-label="Edit recurring rule"
                        >
                          <Edit3 size={15} />
                        </LiquidGlassIconButton>
                        <LiquidGlassIconButton
                          size="sm"
                          variant="danger"
                          onClick={() => setDeleteRuleTarget(rule)}
                          aria-label="Delete recurring rule"
                        >
                          <Trash2 size={15} />
                        </LiquidGlassIconButton>
                      </div>
                    </div>
                  </div>
                </LiquidGlassCard>
              );
            })
          )}
        </div>
      )}

      <LiquidGlassSheet
        open={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        title={editingRule ? 'Edit Recurring Rule' : 'New Recurring Rule'}
      >
        <form onSubmit={handleRuleSubmit} className="space-y-4">
          <LiquidGlassSegmentedControl
            fullWidth
            value={ruleType}
            onChange={setRuleType}
            options={[
              { id: 'expense', label: 'Expense' },
              { id: 'income', label: 'Income' },
              { id: 'savings_contribution', label: 'Savings' },
            ]}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LiquidGlassInput
              label="Title *"
              type="text"
              value={ruleTitle}
              onChange={(e) => setRuleTitle(e.target.value)}
              placeholder="e.g., Monthly Allowance"
            />
            <LiquidGlassInput
              label={`Amount (${ccy}) *`}
              type="text"
              inputMode="decimal"
              value={ruleAmount}
              onChange={(e) => setRuleAmount(e.target.value)}
              placeholder="0.00"
              className="font-mono tabular-nums"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LiquidGlassSelect
              label="Interval"
              value={ruleInterval}
              onChange={(e) => setRuleInterval(e.target.value as RecurringInterval)}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
              <option value="custom">Custom (Every N days)</option>
            </LiquidGlassSelect>

            {ruleInterval === 'custom' ? (
              <LiquidGlassInput
                label="Every N Days"
                type="number"
                min={1}
                value={ruleCustomDays}
                onChange={(e) => setRuleCustomDays(e.target.value)}
                className="font-mono"
              />
            ) : (
              <LiquidGlassInput
                label="Next Due Date"
                type="date"
                value={ruleNextDue}
                onChange={(e) => setRuleNextDue(e.target.value)}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ruleType === 'savings_contribution' ? (
              <LiquidGlassSelect
                label="Target Goal"
                value={ruleGoalId}
                onChange={(e) => setRuleGoalId(e.target.value)}
              >
                <option value="">General Savings Vault</option>
                {state.goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </LiquidGlassSelect>
            ) : (
              <LiquidGlassSelect
                label="Category"
                value={ruleCategoryId}
                onChange={(e) => setRuleCategoryId(e.target.value)}
              >
                {state.categories
                  .filter((c) => !c.archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </LiquidGlassSelect>
            )}

            <LiquidGlassInput
              label="Merchant / Source"
              type="text"
              value={ruleMerchant}
              onChange={(e) => setRuleMerchant(e.target.value)}
              placeholder="Optional"
            />
          </div>

          {ruleError && <p className="text-xs text-red-600 dark:text-red-400">{ruleError}</p>}

          <div className="pt-2 flex justify-end gap-3">
            <LiquidGlassButton variant="glass" onClick={() => setRuleModalOpen(false)}>
              Cancel
            </LiquidGlassButton>
            <LiquidGlassButton type="submit" variant="primary">
              Save Rule
            </LiquidGlassButton>
          </div>
        </form>
      </LiquidGlassSheet>

      <ConfirmDialog
        open={confirmSignificantEdit}
        title="Confirm Recurring Schedule Change"
        description="You modified the amount, type, or frequency of this recurring rule. Future scheduled occurrences will use the updated settings."
        confirmLabel="Apply Changes"
        onCancel={() => setConfirmSignificantEdit(false)}
        onConfirm={commitRuleSave}
      />

      <ConfirmDialog
        open={Boolean(deleteRuleTarget)}
        title="Delete Recurring Rule?"
        description={`Remove "${deleteRuleTarget?.title ?? ''}"? Previously recorded transactions will remain intact in your ledger.`}
        confirmLabel="Delete Rule"
        destructive
        onCancel={() => setDeleteRuleTarget(null)}
        onConfirm={() => {
          if (deleteRuleTarget) deleteRecurringRule(deleteRuleTarget.id);
          setDeleteRuleTarget(null);
        }}
      />
    </div>
  );
};
