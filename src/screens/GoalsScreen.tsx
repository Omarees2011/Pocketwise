import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import {
  CATEGORY_COLOR_OPTIONS,
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
} from '../components/CategoryIcon';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassIconButton,
  LiquidGlassInput,
  LiquidGlassProgressBar,
  LiquidGlassSelect,
  LiquidGlassSheet,
} from '../components/glass';
import { usePocketwise } from '../context/PocketwiseContext';
import { estimateGoalCompletion } from '../services/calculations';
import { CategoryIconKey, SavingsGoal } from '../types/finance';
import {
  formatHalalasInput,
  formatMoney,
  formatShortDate,
  getTodayDateString,
  parseAmountInput,
} from '../utils/money';

export const GoalsScreen: React.FC = () => {
  const {
    state,
    balances,
    createGoal,
    updateGoal,
    contributeToGoal,
    deleteGoal,
  } = usePocketwise();

  const ccy = state.settings.currency;
  const hidden = state.settings.hideBalances;

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalDeadline, setGoalDeadline] = useState('');
  const [goalIcon, setGoalIcon] = useState<CategoryIconKey>('sparkles');
  const [goalColor, setGoalColor] = useState('#16A34A');
  const [goalError, setGoalError] = useState('');

  const [transferGoal, setTransferGoal] = useState<SavingsGoal | null>(null);
  const [transferType, setTransferType] = useState<'contribution' | 'withdrawal'>('contribution');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferAccountId, setTransferAccountId] = useState(
    state.accounts.find((a) => a.type !== 'savings')?.id ?? 'acc-wallet'
  );
  const [transferNote, setTransferNote] = useState('');
  const [transferError, setTransferError] = useState('');

  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavingsGoal | null>(null);

  const openNewGoal = () => {
    setEditingGoal(null);
    setGoalName('');
    setGoalTarget('');
    setGoalDeadline('');
    setGoalIcon('sparkles');
    setGoalColor('#16A34A');
    setGoalError('');
    setGoalModalOpen(true);
  };

  const openEditGoal = (g: SavingsGoal) => {
    setEditingGoal(g);
    setGoalName(g.name);
    setGoalTarget(formatHalalasInput(g.targetAmountHalalas));
    setGoalDeadline(g.deadline ?? '');
    setGoalIcon(g.icon);
    setGoalColor(g.color);
    setGoalError('');
    setGoalModalOpen(true);
  };

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGoalError('');
    if (!goalName.trim()) {
      setGoalError('Goal name is required.');
      return;
    }
    const targetHalalas = parseAmountInput(goalTarget);
    if (targetHalalas === null || targetHalalas <= 0) {
      setGoalError('Enter a valid target amount greater than 0.');
      return;
    }

    if (editingGoal) {
      updateGoal(editingGoal.id, {
        name: goalName.trim(),
        targetAmountHalalas: targetHalalas,
        deadline: goalDeadline || undefined,
        icon: goalIcon,
        color: goalColor,
      });
    } else {
      createGoal({
        name: goalName.trim(),
        targetAmountHalalas: targetHalalas,
        deadline: goalDeadline || undefined,
        icon: goalIcon,
        color: goalColor,
      });
    }
    setGoalModalOpen(false);
  };

  const openTransfer = (g: SavingsGoal, type: 'contribution' | 'withdrawal') => {
    setTransferGoal(g);
    setTransferType(type);
    setTransferAmount('');
    setTransferAccountId(state.accounts.find((a) => a.type !== 'savings')?.id ?? 'acc-wallet');
    setTransferNote('');
    setTransferError('');
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError('');
    if (!transferGoal) return;
    const halalas = parseAmountInput(transferAmount);
    if (halalas === null || halalas <= 0) {
      setTransferError('Enter a valid positive amount.');
      return;
    }

    const res = contributeToGoal({
      goalId: transferGoal.id,
      type: transferType,
      amountHalalas: halalas,
      date: getTodayDateString(),
      accountId: transferAccountId,
      note: transferNote.trim() || undefined,
    });
    if (!res.ok) {
      setTransferError(res.error ?? 'Could not complete transfer.');
      return;
    }
    setTransferGoal(null);
  };

  const totalGoalTarget = state.goals.reduce((s, g) => s + g.targetAmountHalalas, 0);
  const totalGoalSaved = state.goals.reduce((s, g) => s + g.savedAmountHalalas, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Savings Goals</h1>
          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
            Transfers move money between Available Balance and Savings without counting as expenses
          </p>
        </div>
        <LiquidGlassButton
          variant="primary"
          size="sm"
          icon={<Plus size={15} />}
          onClick={openNewGoal}
        >
          New Goal
        </LiquidGlassButton>
      </div>

      <LiquidGlassCard variant="hero" reflection className="p-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">Total Savings Balance</p>
            <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#168049] dark:text-[#34D399]">
              {formatMoney(balances.savingsBalanceHalalas, ccy, { hidden })}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">Allocated Across Goals</p>
            <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">
              {formatMoney(totalGoalSaved, ccy, { hidden })}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">Combined Goal Targets</p>
            <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">
              {formatMoney(totalGoalTarget, ccy, { hidden })}
            </p>
          </div>
        </div>
      </LiquidGlassCard>

      {state.goals.length === 0 ? (
        <LiquidGlassCard variant="surface" className="py-14 px-6 text-center">
          <Target size={26} className="mx-auto text-[#168049] dark:text-[#34D399]" />
          <p className="mt-3 text-sm font-semibold">No savings goals yet</p>
          <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D] max-w-sm mx-auto">
            Create a goal for electronics, gifts, travel, or an emergency buffer and track your
            progress toward it.
          </p>
          <LiquidGlassButton variant="primary" onClick={openNewGoal} className="mt-4">
            Create First Goal
          </LiquidGlassButton>
        </LiquidGlassCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {state.goals.map((goal) => {
            const est = estimateGoalCompletion(goal, state);
            const history = state.goalContributions.filter((c) => c.goalId === goal.id);
            const isExpanded = expandedGoalId === goal.id;

            return (
              <LiquidGlassCard
                key={goal.id}
                variant="surface"
                reflection
                className="p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col justify-between gap-4 h-full">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-11 w-11 rounded-2xl liquid-glass-input flex items-center justify-center shrink-0">
                          <CategoryIcon icon={goal.icon} color={goal.color} size={20} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h2 className="text-base font-semibold truncate">{goal.name}</h2>
                            {goal.completed && (
                              <CheckCircle2
                                size={16}
                                className="shrink-0 text-[#168049] dark:text-[#34D399]"
                              />
                            )}
                          </div>
                          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
                            {goal.deadline ? `Target date ${formatShortDate(goal.deadline)}` : 'No deadline'}
                            {est.estimatedDate && !goal.completed
                              ? ` · Est. ${formatShortDate(est.estimatedDate)}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <LiquidGlassIconButton
                          size="sm"
                          onClick={() => openEditGoal(goal)}
                          aria-label={`Edit ${goal.name}`}
                        >
                          <Edit3 size={14} />
                        </LiquidGlassIconButton>
                        <LiquidGlassIconButton
                          size="sm"
                          variant="danger"
                          onClick={() => setDeleteTarget(goal)}
                          aria-label={`Delete ${goal.name}`}
                        >
                          <Trash2 size={14} />
                        </LiquidGlassIconButton>
                      </div>
                    </div>

                    <div className="mt-4 flex items-baseline justify-between gap-2">
                      <span className="text-xl font-semibold font-mono tabular-nums text-[#168049] dark:text-[#34D399]">
                        {formatMoney(goal.savedAmountHalalas, ccy, { hidden })}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#5A645E] dark:text-[#98A29D]">
                        of {formatMoney(goal.targetAmountHalalas, ccy, { hidden })} ({est.progressPercent}%)
                      </span>
                    </div>

                    <div className="mt-2.5">
                      <LiquidGlassProgressBar
                        percent={est.progressPercent}
                        tone="custom"
                        customColor={goal.color}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A645E] dark:text-[#98A29D]">
                      <span className="font-mono tabular-nums">
                        {est.remainingHalalas > 0
                          ? `${formatMoney(est.remainingHalalas, ccy, { hidden })} remaining`
                          : 'Goal funded'}
                      </span>
                      {est.monthlyPaceHalalas > 0 && !goal.completed && (
                        <span className="font-mono tabular-nums">
                          Pace: {formatMoney(est.monthlyPaceHalalas, ccy, { hidden })}/mo
                          {est.estimatedMonths ? ` (~${est.estimatedMonths} mo)` : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <LiquidGlassButton
                        variant="primary"
                        size="sm"
                        icon={<ArrowUpRight size={14} />}
                        onClick={() => openTransfer(goal, 'contribution')}
                        className="flex-1"
                      >
                        Add Funds
                      </LiquidGlassButton>
                      <LiquidGlassButton
                        variant="glass"
                        size="sm"
                        disabled={goal.savedAmountHalalas <= 0}
                        icon={<ArrowDownLeft size={14} />}
                        onClick={() => openTransfer(goal, 'withdrawal')}
                      >
                        Withdraw
                      </LiquidGlassButton>
                      {!goal.completed && (
                        <LiquidGlassButton
                          variant="glass"
                          size="sm"
                          onClick={() =>
                            updateGoal(goal.id, {
                              name: goal.name,
                              targetAmountHalalas: goal.targetAmountHalalas,
                              deadline: goal.deadline,
                              icon: goal.icon,
                              color: goal.color,
                              completed: true,
                            })
                          }
                        >
                          Mark Done
                        </LiquidGlassButton>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedGoalId(isExpanded ? null : goal.id)}
                      className="w-full py-1 text-xs font-medium text-[#5A645E] dark:text-[#98A29D] flex items-center justify-between cursor-pointer"
                    >
                      <span>Contribution History ({history.length})</span>
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>

                    {isExpanded && (
                      <div className="rounded-2xl liquid-glass-input p-3 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                        {history.length === 0 ? (
                          <p className="text-xs text-[#5A645E] dark:text-[#98A29D] py-2 text-center">
                            No contributions yet.
                          </p>
                        ) : (
                          history.map((c) => (
                            <div key={c.id} className="py-2 flex items-center justify-between text-xs">
                              <div>
                                <p className="font-medium capitalize">{c.type}</p>
                                <p className="text-[#5A645E] dark:text-[#98A29D]">
                                  {formatShortDate(c.date)}
                                  {c.note ? ` · ${c.note}` : ''}
                                </p>
                              </div>
                              <span
                                className={`font-mono tabular-nums font-semibold ${
                                  c.type === 'contribution'
                                    ? 'text-[#168049] dark:text-[#34D399]'
                                    : ''
                                }`}
                              >
                                {formatMoney(
                                  c.type === 'contribution' ? c.amountHalalas : -c.amountHalalas,
                                  ccy,
                                  { hidden, showSign: true }
                                )}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </LiquidGlassCard>
            );
          })}
        </div>
      )}

      <LiquidGlassSheet
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        maxWidthClass="max-w-md"
        title={editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
      >
        <form onSubmit={handleGoalSubmit} className="space-y-4">
          <LiquidGlassInput
            label="Goal Name *"
            type="text"
            value={goalName}
            onChange={(e) => setGoalName(e.target.value)}
            placeholder="e.g., New iPad, Summer Trip"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LiquidGlassInput
              label={`Target Amount (${ccy}) *`}
              type="text"
              inputMode="decimal"
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
              placeholder="1500.00"
              className="font-mono tabular-nums"
            />
            <LiquidGlassInput
              label="Deadline (Optional)"
              type="date"
              value={goalDeadline}
              onChange={(e) => setGoalDeadline(e.target.value)}
            />
          </div>

          <div>
            <p className="text-xs font-medium text-[#5A645E] dark:text-[#98A29D] mb-2">Icon</p>
            <div className="grid grid-cols-5 gap-2">
              {CATEGORY_ICON_OPTIONS.slice(0, 10).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setGoalIcon(opt.key)}
                  className={`min-h-[42px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                    goalIcon === opt.key
                      ? 'border-[#168049] bg-[#168049]/12 dark:border-[#34D399]'
                      : 'liquid-glass-input'
                  }`}
                >
                  <CategoryIcon icon={opt.key} color={goalColor} size={17} />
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
                  onClick={() => setGoalColor(color)}
                  style={{ backgroundColor: color }}
                  className={`h-8 w-8 rounded-full cursor-pointer ${
                    goalColor === color ? 'ring-2 ring-offset-2 ring-[#111413] dark:ring-white' : ''
                  }`}
                  aria-label={`Select color ${color}`}
                />
              ))}
            </div>
          </div>

          {goalError && <p className="text-xs text-red-600 dark:text-red-400">{goalError}</p>}

          <div className="pt-2 flex justify-end gap-3">
            <LiquidGlassButton variant="glass" onClick={() => setGoalModalOpen(false)}>
              Cancel
            </LiquidGlassButton>
            <LiquidGlassButton type="submit" variant="primary">
              Save Goal
            </LiquidGlassButton>
          </div>
        </form>
      </LiquidGlassSheet>

      <LiquidGlassSheet
        open={Boolean(transferGoal)}
        onClose={() => setTransferGoal(null)}
        maxWidthClass="max-w-md"
        title={
          transferGoal
            ? transferType === 'contribution'
              ? `Add to ${transferGoal.name}`
              : `Withdraw from ${transferGoal.name}`
            : ''
        }
      >
        <form onSubmit={handleTransferSubmit} className="space-y-4">
          <LiquidGlassInput
            label={`Amount (${ccy})`}
            type="text"
            inputMode="decimal"
            value={transferAmount}
            onChange={(e) => setTransferAmount(e.target.value)}
            placeholder="50.00"
            autoFocus
            className="min-h-[48px] text-xl font-semibold font-mono tabular-nums"
          />

          <LiquidGlassSelect
            label={transferType === 'contribution' ? 'From Account' : 'To Account'}
            value={transferAccountId}
            onChange={(e) => setTransferAccountId(e.target.value)}
          >
            {state.accounts
              .filter((a) => a.type !== 'savings')
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </LiquidGlassSelect>

          <LiquidGlassInput
            label="Note (Optional)"
            type="text"
            value={transferNote}
            onChange={(e) => setTransferNote(e.target.value)}
            placeholder="Optional memo"
          />

          {transferError && (
            <p className="text-xs text-red-600 dark:text-red-400">{transferError}</p>
          )}

          <div className="pt-2 flex justify-end gap-3">
            <LiquidGlassButton variant="glass" onClick={() => setTransferGoal(null)}>
              Cancel
            </LiquidGlassButton>
            <LiquidGlassButton type="submit" variant="primary">
              Confirm Transfer
            </LiquidGlassButton>
          </div>
        </form>
      </LiquidGlassSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Savings Goal?"
        description={`Remove "${deleteTarget?.name ?? ''}"? Past transfer records remain in your transaction history so balances stay accurate.`}
        confirmLabel="Delete Goal"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteGoal(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
