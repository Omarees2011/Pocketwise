import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ToastItem } from '../components/ToastHost';
import { createDemoState, createEmptyState, DEFAULT_CATEGORIES } from '../data/demoData';
import {
  Account,
  AppSettings,
  AssistantMessage,
  BudgetConfig,
  Category,
  CategoryIconKey,
  CurrencyCode,
  IncomeSource,
  PocketwiseState,
  ReceiptRecord,
  RecurringRule,
  SavingsGoal,
  ThemePreference,
  Transaction,
  TransactionType,
} from '../types/finance';
import {
  AccountBalances,
  computeBalances,
  computeMonthlySummary,
  evaluateBudgetThresholdNotifications,
  MonthlySummary,
  processDueRecurringRules,
  runMonthlyRollover,
} from '../services/calculations';
import {
  clearStoredState,
  clearWebPinThrottle,
  generateSecureWebId,
  hashPasscode,
  loadState,
  saveState,
  verifyPasscodeWithThrottle,
  WebPinUnlockResult,
} from '../services/storage';
import { getCurrentMonthKey, getTodayDateString, shiftMonthKey } from '../utils/money';

export interface OnboardingPayload {
  mode: 'demo' | 'custom';
  currency: CurrencyCode;
  startingBalanceHalalas: number;
  incomeSourceName?: string;
  initialMonthlyIncomeHalalas?: number;
  selectedCategoryIds: string[];
  theme: ThemePreference;
  notifications: AppSettings['notifications'];
  biometricLockEnabled: boolean;
  passcode?: string;
}

export interface TransactionInput {
  type: TransactionType;
  amountHalalas: number;
  description: string;
  categoryId: string;
  date: string;
  merchant: string;
  note?: string;
  accountId: string;
  goalId?: string;
  receipt?: Omit<ReceiptRecord, 'id' | 'createdAt'>;
}

interface PocketwiseContextValue {
  state: PocketwiseState;
  balances: AccountBalances;
  activeMonthSummary: MonthlySummary;
  isLocked: boolean;
  unlockApp: (pin?: string) => Promise<WebPinUnlockResult>;
  lockApp: () => void;
  toasts: ToastItem[];
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  completeOnboarding: (payload: OnboardingPayload) => Promise<void>;
  setActiveMonth: (month: string) => void;
  toggleHideBalances: () => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  setBiometricLock: (enabled: boolean, pin?: string) => Promise<void>;
  addTransaction: (input: TransactionInput) => Transaction;
  updateTransaction: (id: string, input: TransactionInput) => void;
  deleteTransaction: (id: string) => void;
  addCategory: (input: {
    name: string;
    icon: CategoryIconKey;
    color: string;
    budgetHalalas?: number;
  }) => void;
  updateCategory: (
    id: string,
    input: {
      name: string;
      icon: CategoryIconKey;
      color: string;
      budgetHalalas?: number;
      archived?: boolean;
    }
  ) => void;
  reassignAndDeleteCategory: (sourceCategoryId: string, targetCategoryId: string | null) => {
    ok: boolean;
    reason?: string;
  };
  updateBudget: (partial: Partial<BudgetConfig>) => void;
  setCategoryBudget: (categoryId: string, halalas: number) => void;
  createGoal: (input: {
    name: string;
    targetAmountHalalas: number;
    deadline?: string;
    icon: CategoryIconKey;
    color: string;
  }) => void;
  updateGoal: (
    id: string,
    input: {
      name: string;
      targetAmountHalalas: number;
      deadline?: string;
      icon: CategoryIconKey;
      color: string;
      completed?: boolean;
    }
  ) => void;
  contributeToGoal: (input: {
    goalId: string;
    type: 'contribution' | 'withdrawal';
    amountHalalas: number;
    date: string;
    accountId: string;
    note?: string;
  }) => { ok: boolean; error?: string };
  deleteGoal: (id: string) => void;
  createRecurringRule: (input: Omit<RecurringRule, 'id' | 'createdAt' | 'paused'>) => void;
  updateRecurringRule: (id: string, input: Partial<RecurringRule>) => void;
  togglePauseRecurringRule: (id: string) => void;
  deleteRecurringRule: (id: string) => void;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  appendAssistantMessages: (messages: AssistantMessage[]) => void;
  clearAssistantHistory: () => void;
  simulateNextMonthRollover: () => void;
  resetDemoData: () => void;
  eraseAllData: () => void;
}

const PocketwiseContext = createContext<PocketwiseContextValue | null>(null);

function initializeState(): PocketwiseState {
  let loaded = loadState();
  if (loaded.settings.onboardingCompleted) {
    const currentMonth = getCurrentMonthKey();
    if (loaded.settings.lastRolloverMonth < currentMonth) {
      loaded = runMonthlyRollover(loaded, currentMonth).state;
    }
    loaded = processDueRecurringRules(loaded, getTodayDateString()).state;
    loaded = evaluateBudgetThresholdNotifications(loaded);
  }
  return loaded;
}

export const PocketwiseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PocketwiseState>(() => initializeState());
  const [isLocked, setIsLocked] = useState<boolean>(
    () => state.settings.onboardingCompleted && state.settings.biometricLockEnabled
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'success') => {
    const id = generateSecureWebId('toast');
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Persist to localStorage on every state update
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Apply light/dark theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const pref = state.settings.theme;
      const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldBeDark = pref === 'dark' || (pref === 'system' && systemDark);
      root.classList.toggle('dark', shouldBeDark);
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => applyTheme();
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, [state.settings.theme]);

  const balances = useMemo(() => computeBalances(state), [state]);
  const activeMonthSummary = useMemo(
    () => computeMonthlySummary(state, state.settings.activeMonth),
    [state]
  );

  const unlockApp = useCallback(
    async (pin?: string): Promise<WebPinUnlockResult> => {
      if (!state.settings.passcodeHash || !pin) {
        clearWebPinThrottle();
        setIsLocked(false);
        return {
          ok: true,
          throttled: false,
          retryAfterSeconds: 0,
          failedAttempts: 0,
        };
      }
      const res = await verifyPasscodeWithThrottle(pin, state.settings.passcodeHash);
      if (res.ok) {
        setIsLocked(false);
      }
      return res;
    },
    [state.settings.passcodeHash]
  );

  const lockApp = useCallback(() => {
    if (state.settings.biometricLockEnabled) {
      setIsLocked(true);
    }
  }, [state.settings.biometricLockEnabled]);

  const completeOnboarding = useCallback(
    async (payload: OnboardingPayload) => {
      clearWebPinThrottle();
      const passcodeHash = payload.passcode ? await hashPasscode(payload.passcode) : null;
      if (payload.mode === 'demo') {
        const demo = createDemoState();
        setState({
          ...demo,
          settings: {
            ...demo.settings,
            currency: payload.currency,
            theme: payload.theme,
            notifications: payload.notifications,
            biometricLockEnabled: payload.biometricLockEnabled,
            passcodeHash,
            onboardingCompleted: true,
          },
        });
        setIsLocked(false);
        pushToast('Loaded 300 SAR example demo account');
        return;
      }

      const today = getTodayDateString();
      const month = getCurrentMonthKey();
      const base = createEmptyState({ onboardingCompleted: true });
      const accounts: Account[] = [
        {
          id: 'acc-wallet',
          name: 'Pocket Wallet',
          type: 'cash',
          initialBalanceHalalas: payload.startingBalanceHalalas,
          createdAt: today,
        },
        {
          id: 'acc-savings',
          name: 'Savings Vault',
          type: 'savings',
          initialBalanceHalalas: 0,
          createdAt: today,
        },
      ];

      const categories = DEFAULT_CATEGORIES.map((cat) => ({
        ...cat,
        archived:
          cat.id !== 'cat-other' &&
          payload.selectedCategoryIds.length > 0 &&
          !payload.selectedCategoryIds.includes(cat.id),
      }));

      const transactions: Transaction[] = [];
      const incomeSources: IncomeSource[] = [];
      if (payload.incomeSourceName?.trim()) {
        const amt = payload.initialMonthlyIncomeHalalas ?? 0;
        incomeSources.push({
          id: `src-${Date.now()}`,
          name: payload.incomeSourceName.trim(),
          defaultAmountHalalas: amt,
          frequency: 'monthly',
          accountId: 'acc-wallet',
          isActive: true,
        });
        if (amt > 0) {
          transactions.push({
            id: `tx-init-inc-${Date.now()}`,
            type: 'income',
            amountHalalas: amt,
            description: payload.incomeSourceName.trim(),
            categoryId: 'cat-other',
            date: today,
            merchant: payload.incomeSourceName.trim(),
            note: 'Initial monthly income',
            accountId: 'acc-wallet',
            createdAt: today,
            updatedAt: today,
          });
        }
      }

      setState({
        ...base,
        settings: {
          ...base.settings,
          currency: payload.currency,
          theme: payload.theme,
          notifications: payload.notifications,
          biometricLockEnabled: payload.biometricLockEnabled,
          passcodeHash,
          onboardingCompleted: true,
          isDemoMode: false,
          activeMonth: month,
          lastRolloverMonth: month,
        },
        accounts,
        incomeSources,
        categories,
        transactions,
        budget: {
          ...base.budget,
          monthlyOverallLimitHalalas:
            payload.initialMonthlyIncomeHalalas && payload.initialMonthlyIncomeHalalas > 0
              ? payload.initialMonthlyIncomeHalalas
              : 0,
        },
      });
      setIsLocked(false);
      pushToast('Pocketwise workspace ready');
    },
    [pushToast]
  );

  const setActiveMonth = useCallback((month: string) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, activeMonth: month },
    }));
  }, []);

  const toggleHideBalances = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, hideBalances: !prev.settings.hideBalances },
    }));
  }, []);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
  }, []);

  const setBiometricLock = useCallback(
    async (enabled: boolean, pin?: string) => {
      clearWebPinThrottle();
      const passcodeHash = pin ? await hashPasscode(pin) : enabled ? state.settings.passcodeHash : null;
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          biometricLockEnabled: enabled,
          passcodeHash,
        },
      }));
      pushToast(enabled ? 'Biometric app lock enabled' : 'Biometric app lock disabled');
    },
    [pushToast, state.settings.passcodeHash]
  );

  const addTransaction = useCallback(
    (input: TransactionInput): Transaction => {
      const nowStr = getTodayDateString();
      let receiptId: string | undefined;
      let newReceipt: ReceiptRecord | undefined;

      if (input.receipt) {
        receiptId = generateSecureWebId('rcpt');
        newReceipt = {
          ...input.receipt,
          id: receiptId,
          createdAt: nowStr,
        };
      }

      const newTx: Transaction = {
        id: generateSecureWebId('tx'),
        type: input.type,
        amountHalalas: Math.round(input.amountHalalas),
        description: input.description.trim(),
        categoryId: input.categoryId,
        date: input.date,
        merchant: input.merchant.trim() || input.description.trim(),
        note: input.note?.trim() || undefined,
        receiptId,
        accountId: input.accountId,
        goalId: input.goalId,
        createdAt: nowStr,
        updatedAt: nowStr,
      };

      setState((prev) => {
        const nextGoals = prev.goals.map((g) => {
          if (g.id !== input.goalId) return g;
          const delta =
            input.type === 'savings_contribution'
              ? newTx.amountHalalas
              : input.type === 'savings_withdrawal'
                ? -newTx.amountHalalas
                : 0;
          const nextSaved = Math.max(0, g.savedAmountHalalas + delta);
          const completed = nextSaved >= g.targetAmountHalalas;
          return {
            ...g,
            savedAmountHalalas: nextSaved,
            completed,
            completedAt: completed ? g.completedAt ?? nowStr : undefined,
          };
        });

        const nextContributions = [...prev.goalContributions];
        if (
          input.goalId &&
          (input.type === 'savings_contribution' || input.type === 'savings_withdrawal')
        ) {
          nextContributions.unshift({
            id: `gc-${newTx.id}`,
            goalId: input.goalId,
            type: input.type === 'savings_contribution' ? 'contribution' : 'withdrawal',
            amountHalalas: newTx.amountHalalas,
            date: newTx.date,
            note: newTx.note,
            transactionId: newTx.id,
            createdAt: nowStr,
          });
        }

        const nextState: PocketwiseState = {
          ...prev,
          transactions: [newTx, ...prev.transactions].sort((a, b) =>
            b.date.localeCompare(a.date)
          ),
          receipts: newReceipt ? [newReceipt, ...prev.receipts] : prev.receipts,
          goals: nextGoals,
          goalContributions: nextContributions,
        };

        return evaluateBudgetThresholdNotifications(nextState);
      });

      pushToast('Transaction saved');
      return newTx;
    },
    [pushToast]
  );

  const updateTransaction = useCallback(
    (id: string, input: TransactionInput) => {
      const nowStr = getTodayDateString();
      setState((prev) => {
        const existing = prev.transactions.find((t) => t.id === id);
        if (!existing) return prev;

        // Reconcile any goal balance impact from old vs new transaction
        const goalDeltas: Record<string, number> = {};
        if (existing.goalId) {
          if (existing.type === 'savings_contribution') {
            goalDeltas[existing.goalId] = (goalDeltas[existing.goalId] ?? 0) - existing.amountHalalas;
          } else if (existing.type === 'savings_withdrawal') {
            goalDeltas[existing.goalId] = (goalDeltas[existing.goalId] ?? 0) + existing.amountHalalas;
          }
        }
        if (input.goalId) {
          if (input.type === 'savings_contribution') {
            goalDeltas[input.goalId] = (goalDeltas[input.goalId] ?? 0) + input.amountHalalas;
          } else if (input.type === 'savings_withdrawal') {
            goalDeltas[input.goalId] = (goalDeltas[input.goalId] ?? 0) - input.amountHalalas;
          }
        }

        const nextGoals = prev.goals.map((g) => {
          const delta = goalDeltas[g.id] ?? 0;
          if (delta === 0) return g;
          const nextSaved = Math.max(0, g.savedAmountHalalas + delta);
          return {
            ...g,
            savedAmountHalalas: nextSaved,
            completed: nextSaved >= g.targetAmountHalalas,
          };
        });

        const updatedTx: Transaction = {
          ...existing,
          type: input.type,
          amountHalalas: Math.round(input.amountHalalas),
          description: input.description.trim(),
          categoryId: input.categoryId,
          date: input.date,
          merchant: input.merchant.trim() || input.description.trim(),
          note: input.note?.trim() || undefined,
          accountId: input.accountId,
          goalId: input.goalId,
          updatedAt: nowStr,
        };

        const nextState: PocketwiseState = {
          ...prev,
          transactions: prev.transactions
            .map((t) => (t.id === id ? updatedTx : t))
            .sort((a, b) => b.date.localeCompare(a.date)),
          goals: nextGoals,
        };

        return evaluateBudgetThresholdNotifications(nextState);
      });
      pushToast('Transaction updated');
    },
    [pushToast]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      setState((prev) => {
        const existing = prev.transactions.find((t) => t.id === id);
        if (!existing) return prev;

        const nextGoals = prev.goals.map((g) => {
          if (g.id !== existing.goalId) return g;
          const reverse =
            existing.type === 'savings_contribution'
              ? -existing.amountHalalas
              : existing.type === 'savings_withdrawal'
                ? existing.amountHalalas
                : 0;
          const nextSaved = Math.max(0, g.savedAmountHalalas + reverse);
          return {
            ...g,
            savedAmountHalalas: nextSaved,
            completed: nextSaved >= g.targetAmountHalalas,
          };
        });

        return {
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== id),
          goalContributions: prev.goalContributions.filter((c) => c.transactionId !== id),
          goals: nextGoals,
        };
      });
      pushToast('Transaction deleted', 'info');
    },
    [pushToast]
  );

  const addCategory = useCallback(
    (input: { name: string; icon: CategoryIconKey; color: string; budgetHalalas?: number }) => {
      const id = generateSecureWebId('cat');
      setState((prev) => {
        const newCategory: Category = {
          id,
          name: input.name.trim(),
          icon: input.icon,
          color: input.color,
          archived: false,
          sortOrder: prev.categories.length + 1,
        };
        const nextBudgets = { ...prev.budget.categoryBudgets };
        if (input.budgetHalalas && input.budgetHalalas > 0) {
          nextBudgets[id] = Math.round(input.budgetHalalas);
        }
        return {
          ...prev,
          categories: [...prev.categories, newCategory],
          budget: { ...prev.budget, categoryBudgets: nextBudgets },
        };
      });
      pushToast('Category created');
    },
    [pushToast]
  );

  const updateCategory = useCallback(
    (
      id: string,
      input: {
        name: string;
        icon: CategoryIconKey;
        color: string;
        budgetHalalas?: number;
        archived?: boolean;
      }
    ) => {
      setState((prev) => {
        const nextBudgets = { ...prev.budget.categoryBudgets };
        if (typeof input.budgetHalalas === 'number') {
          if (input.budgetHalalas > 0) {
            nextBudgets[id] = Math.round(input.budgetHalalas);
          } else {
            delete nextBudgets[id];
          }
        }
        return {
          ...prev,
          categories: prev.categories.map((c) =>
            c.id === id
              ? {
                  ...c,
                  name: input.name.trim(),
                  icon: input.icon,
                  color: input.color,
                  archived: input.archived ?? c.archived,
                }
              : c
          ),
          budget: { ...prev.budget, categoryBudgets: nextBudgets },
        };
      });
      pushToast('Category updated');
    },
    [pushToast]
  );

  const reassignAndDeleteCategory = useCallback(
    (sourceCategoryId: string, targetCategoryId: string | null) => {
      const refCount = state.transactions.filter((t) => t.categoryId === sourceCategoryId).length;
      const ruleCount = state.recurringRules.filter((r) => r.categoryId === sourceCategoryId).length;
      if ((refCount > 0 || ruleCount > 0) && !targetCategoryId) {
        return {
          ok: false,
          reason: `This category is used by ${refCount} transaction(s) and ${ruleCount} recurring rule(s). Select a replacement category first.`,
        };
      }
      if (targetCategoryId === sourceCategoryId) {
        return { ok: false, reason: 'Choose a different replacement category.' };
      }

      setState((prev) => {
        const nextBudgets = { ...prev.budget.categoryBudgets };
        delete nextBudgets[sourceCategoryId];
        return {
          ...prev,
          transactions: targetCategoryId
            ? prev.transactions.map((t) =>
                t.categoryId === sourceCategoryId ? { ...t, categoryId: targetCategoryId } : t
              )
            : prev.transactions,
          recurringRules: targetCategoryId
            ? prev.recurringRules.map((r) =>
                r.categoryId === sourceCategoryId ? { ...r, categoryId: targetCategoryId } : r
              )
            : prev.recurringRules,
          categories: prev.categories.filter((c) => c.id !== sourceCategoryId),
          budget: { ...prev.budget, categoryBudgets: nextBudgets },
        };
      });
      pushToast('Category deleted safely', 'info');
      return { ok: true };
    },
    [pushToast, state.recurringRules, state.transactions]
  );

  const updateBudget = useCallback(
    (partial: Partial<BudgetConfig>) => {
      setState((prev) =>
        evaluateBudgetThresholdNotifications({
          ...prev,
          budget: { ...prev.budget, ...partial },
        })
      );
      pushToast('Budget settings saved');
    },
    [pushToast]
  );

  const setCategoryBudget = useCallback(
    (categoryId: string, halalas: number) => {
      setState((prev) => {
        const nextMap = { ...prev.budget.categoryBudgets };
        if (halalas > 0) {
          nextMap[categoryId] = Math.round(halalas);
        } else {
          delete nextMap[categoryId];
        }
        return evaluateBudgetThresholdNotifications({
          ...prev,
          budget: { ...prev.budget, categoryBudgets: nextMap },
        });
      });
      pushToast('Category budget updated');
    },
    [pushToast]
  );

  const createGoal = useCallback(
    (input: {
      name: string;
      targetAmountHalalas: number;
      deadline?: string;
      icon: CategoryIconKey;
      color: string;
    }) => {
      const today = getTodayDateString();
      const goal: SavingsGoal = {
        id: generateSecureWebId('goal'),
        name: input.name.trim(),
        targetAmountHalalas: Math.round(input.targetAmountHalalas),
        savedAmountHalalas: 0,
        deadline: input.deadline || undefined,
        icon: input.icon,
        color: input.color,
        completed: false,
        createdAt: today,
      };
      setState((prev) => ({ ...prev, goals: [goal, ...prev.goals] }));
      pushToast('Savings goal created');
    },
    [pushToast]
  );

  const updateGoal = useCallback(
    (
      id: string,
      input: {
        name: string;
        targetAmountHalalas: number;
        deadline?: string;
        icon: CategoryIconKey;
        color: string;
        completed?: boolean;
      }
    ) => {
      const today = getTodayDateString();
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== id) return g;
          const isCompleted =
            input.completed !== undefined
              ? input.completed
              : g.savedAmountHalalas >= input.targetAmountHalalas;
          return {
            ...g,
            name: input.name.trim(),
            targetAmountHalalas: Math.round(input.targetAmountHalalas),
            deadline: input.deadline || undefined,
            icon: input.icon,
            color: input.color,
            completed: isCompleted,
            completedAt: isCompleted ? g.completedAt ?? today : undefined,
          };
        }),
      }));
      pushToast('Savings goal updated');
    },
    [pushToast]
  );

  const contributeToGoal = useCallback(
    (input: {
      goalId: string;
      type: 'contribution' | 'withdrawal';
      amountHalalas: number;
      date: string;
      accountId: string;
      note?: string;
    }): { ok: boolean; error?: string } => {
      const goal = state.goals.find((g) => g.id === input.goalId);
      if (!goal) return { ok: false, error: 'Goal not found.' };
      if (input.amountHalalas <= 0) return { ok: false, error: 'Enter an amount greater than 0.' };
      if (input.type === 'withdrawal' && input.amountHalalas > goal.savedAmountHalalas) {
        return { ok: false, error: 'Withdrawal exceeds current saved balance for this goal.' };
      }

      const txType: TransactionType =
        input.type === 'contribution' ? 'savings_contribution' : 'savings_withdrawal';

      addTransaction({
        type: txType,
        amountHalalas: input.amountHalalas,
        description:
          input.type === 'contribution' ? `Saved for ${goal.name}` : `Withdrew from ${goal.name}`,
        categoryId: 'cat-other',
        date: input.date,
        merchant: 'Savings Vault',
        note: input.note,
        accountId: input.accountId,
        goalId: goal.id,
      });

      return { ok: true };
    },
    [addTransaction, state.goals]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
        goalContributions: prev.goalContributions.filter((c) => c.goalId !== id),
      }));
      pushToast('Savings goal deleted', 'info');
    },
    [pushToast]
  );

  const createRecurringRule = useCallback(
    (input: Omit<RecurringRule, 'id' | 'createdAt' | 'paused'>) => {
      const today = getTodayDateString();
      const rule: RecurringRule = {
        ...input,
        id: generateSecureWebId('rec'),
        paused: false,
        createdAt: today,
      };
      setState((prev) => {
        const next: PocketwiseState = {
          ...prev,
          recurringRules: [rule, ...prev.recurringRules],
        };
        return processDueRecurringRules(next, today).state;
      });
      pushToast('Recurring rule created');
    },
    [pushToast]
  );

  const updateRecurringRule = useCallback(
    (id: string, input: Partial<RecurringRule>) => {
      setState((prev) => ({
        ...prev,
        recurringRules: prev.recurringRules.map((r) => (r.id === id ? { ...r, ...input } : r)),
      }));
      pushToast('Recurring rule updated');
    },
    [pushToast]
  );

  const togglePauseRecurringRule = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        recurringRules: prev.recurringRules.map((r) =>
          r.id === id ? { ...r, paused: !r.paused } : r
        ),
      }));
      pushToast('Recurring schedule updated', 'info');
    },
    [pushToast]
  );

  const deleteRecurringRule = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        recurringRules: prev.recurringRules.filter((r) => r.id !== id),
      }));
      pushToast('Recurring rule deleted', 'info');
    },
    [pushToast]
  );

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const appendAssistantMessages = useCallback((messages: AssistantMessage[]) => {
    setState((prev) => ({
      ...prev,
      assistantHistory: [...prev.assistantHistory, ...messages].slice(-40),
    }));
  }, []);

  const clearAssistantHistory = useCallback(() => {
    setState((prev) => ({ ...prev, assistantHistory: [] }));
    pushToast('Conversation cleared', 'info');
  }, [pushToast]);

  const simulateNextMonthRollover = useCallback(() => {
    setState((prev) => {
      const nextMonth = shiftMonthKey(prev.settings.lastRolloverMonth, 1);
      const { state: rolled } = runMonthlyRollover(prev, nextMonth);
      return rolled;
    });
    pushToast('Rolled over to next month while preserving history');
  }, [pushToast]);

  const resetDemoData = useCallback(() => {
    const demo = createDemoState();
    setState(demo);
    setIsLocked(false);
    pushToast('Demo data reset to 300 SAR example');
  }, [pushToast]);

  const eraseAllData = useCallback(() => {
    clearStoredState();
    clearWebPinThrottle();
    const empty = createEmptyState({ onboardingCompleted: false });
    setState(empty);
    setIsLocked(false);
    pushToast('All local data erased', 'info');
  }, [pushToast]);

  const value: PocketwiseContextValue = {
    state,
    balances,
    activeMonthSummary,
    isLocked,
    unlockApp,
    lockApp,
    toasts,
    pushToast,
    dismissToast,
    completeOnboarding,
    setActiveMonth,
    toggleHideBalances,
    updateSettings,
    setBiometricLock,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addCategory,
    updateCategory,
    reassignAndDeleteCategory,
    updateBudget,
    setCategoryBudget,
    createGoal,
    updateGoal,
    contributeToGoal,
    deleteGoal,
    createRecurringRule,
    updateRecurringRule,
    togglePauseRecurringRule,
    deleteRecurringRule,
    markAllNotificationsRead,
    markNotificationRead,
    appendAssistantMessages,
    clearAssistantHistory,
    simulateNextMonthRollover,
    resetDemoData,
    eraseAllData,
  };

  return <PocketwiseContext.Provider value={value}>{children}</PocketwiseContext.Provider>;
};

export function usePocketwise(): PocketwiseContextValue {
  const ctx = useContext(PocketwiseContext);
  if (!ctx) throw new Error('usePocketwise must be used within PocketwiseProvider');
  return ctx;
}
