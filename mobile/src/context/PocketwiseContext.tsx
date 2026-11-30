import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { parseAndMigrateLegacyWebJson } from '../db/legacyImport';
import {
  loadPocketwiseState,
  persistFullState,
  reassignAndDeleteCategorySql,
} from '../db/repository';
import {
  AccountBalances,
  computeBalances,
  computeMonthlySummary,
  evaluateBudgetThresholdNotifications,
  MonthlySummary,
  processDueRecurringRules,
  runMonthlyRollover,
} from '../engine/calculations';
import { createDemoState, createEmptyState, DEFAULT_CATEGORIES } from '../engine/demoData';
import {
  getCurrentMonthKey,
  getTodayDateString,
  shiftMonthKey,
} from '../engine/money';
import {
  deleteAllReceiptFiles,
  persistReceiptImageLocally,
} from '../services/exportService';
import {
  requestNotificationPermissions,
  syncLocalNotificationSchedules,
} from '../services/notifications';
import {
  authenticateWithBiometrics,
  clearKeychainPin,
  generateSecureId,
  hasKeychainPin,
  PinVerificationResult,
  saveKeychainPin,
  verifyKeychainPin,
} from '../services/security';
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

export interface BannerToast {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface PocketwiseContextValue {
  state: PocketwiseState;
  isHydrating: boolean;
  balances: AccountBalances;
  activeMonthSummary: MonthlySummary;
  isLocked: boolean;
  toast: BannerToast | null;
  showToast: (message: string, tone?: BannerToast['tone']) => void;
  dismissToast: () => void;
  unlockWithBiometrics: () => Promise<{ success: boolean; error?: string }>;
  unlockWithPin: (pin: string) => Promise<PinVerificationResult>;
  lockApp: () => void;
  completeOnboarding: (payload: OnboardingPayload) => Promise<void>;
  setActiveMonth: (month: string) => void;
  toggleHideBalances: () => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  configureSecurityLock: (enabled: boolean, pin?: string) => Promise<void>;
  addTransaction: (input: TransactionInput) => Promise<Transaction>;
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
  reassignAndDeleteCategory: (
    sourceCategoryId: string,
    targetCategoryId: string | null
  ) => Promise<{ ok: boolean; reason?: string }>;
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
  }) => Promise<{ ok: boolean; error?: string }>;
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
  importLegacyWebBackup: (rawJson: string, mode: 'replace' | 'merge') => string;
  resetDemoData: () => void;
  eraseAllData: () => Promise<void>;
}

const PocketwiseContext = createContext<PocketwiseContextValue | null>(null);

export const PocketwiseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PocketwiseState>(() =>
    createEmptyState({ onboardingCompleted: false })
  );
  const [isHydrating, setIsHydrating] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [toast, setToast] = useState<BannerToast | null>(null);
  const writeChain = useRef<Promise<void>>(Promise.resolve());
  const hydratedRef = useRef(false);

  const showToast = useCallback((message: string, tone: BannerToast['tone'] = 'success') => {
    const id = `${Date.now()}`;
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3200);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const enqueuePersist = useCallback(
    (nextState: PocketwiseState) => {
      writeChain.current = writeChain.current
        .then(() => persistFullState(nextState))
        .catch((err) => {
          console.error(
            'Pocketwise SQLite persistence error:',
            err instanceof Error ? err.message : 'Unknown error'
          );
          showToast('Could not save changes to local SQLite database.', 'error');
        });
    },
    [showToast]
  );

  const commitState = useCallback(
    (updater: (prev: PocketwiseState) => PocketwiseState) => {
      setState((prev) => {
        const next = updater(prev);
        if (hydratedRef.current) {
          enqueuePersist(next);
        }
        return next;
      });
    },
    [enqueuePersist]
  );

  // Hydrate from SQLite on startup
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        let loaded = await loadPocketwiseState();
        const pinStored = await hasKeychainPin();
        if (loaded.settings.hasPinConfigured !== pinStored) {
          loaded = {
            ...loaded,
            settings: { ...loaded.settings, hasPinConfigured: pinStored },
          };
        }

        if (loaded.settings.onboardingCompleted) {
          const currentMonth = getCurrentMonthKey();
          if (loaded.settings.lastRolloverMonth < currentMonth) {
            loaded = runMonthlyRollover(loaded, currentMonth).state;
          }
          loaded = processDueRecurringRules(loaded, getTodayDateString()).state;
          loaded = evaluateBudgetThresholdNotifications(loaded);
          await persistFullState(loaded);
          void syncLocalNotificationSchedules(loaded);
        }

        if (!active) return;
        hydratedRef.current = true;
        setState(loaded);
        setIsLocked(
          loaded.settings.onboardingCompleted &&
            (loaded.settings.biometricLockEnabled || loaded.settings.hasPinConfigured)
        );
      } catch (err) {
        console.error(
          'Pocketwise SQLite hydration error:',
          err instanceof Error ? err.message : 'Unknown error'
        );
      } finally {
        if (active) setIsHydrating(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Lock immediately when backgrounded and on resume (ignores transient 'inactive' caused by Face ID prompt)
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const wasBackgroundedRef = useRef(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextAppState) => {
      const lockConfigured =
        hydratedRef.current &&
        state.settings.onboardingCompleted &&
        (state.settings.biometricLockEnabled || state.settings.hasPinConfigured);

      if (nextAppState === 'background') {
        wasBackgroundedRef.current = true;
        if (lockConfigured) {
          setIsLocked(true);
        }
      } else if (nextAppState === 'active' && wasBackgroundedRef.current) {
        wasBackgroundedRef.current = false;
        if (lockConfigured) {
          setIsLocked(true);
        }
      }
      appStateRef.current = nextAppState;
    });
    return () => sub.remove();
  }, [
    state.settings.biometricLockEnabled,
    state.settings.hasPinConfigured,
    state.settings.onboardingCompleted,
  ]);

  const balances = useMemo(() => computeBalances(state), [state]);
  const activeMonthSummary = useMemo(
    () => computeMonthlySummary(state, state.settings.activeMonth),
    [state]
  );

  const unlockWithBiometrics = useCallback(async () => {
    const res = await authenticateWithBiometrics();
    if (res.success) setIsLocked(false);
    return res;
  }, []);

  const unlockWithPin = useCallback(async (pin: string) => {
    const result = await verifyKeychainPin(pin);
    if (result.ok) setIsLocked(false);
    return result;
  }, []);

  const lockApp = useCallback(() => {
    if (state.settings.biometricLockEnabled || state.settings.hasPinConfigured) {
      setIsLocked(true);
    }
  }, [state.settings.biometricLockEnabled, state.settings.hasPinConfigured]);

  const completeOnboarding = useCallback(
    async (payload: OnboardingPayload) => {
      let hasPin = false;
      if (payload.biometricLockEnabled && payload.passcode && /^\d{4,6}$/.test(payload.passcode)) {
        await saveKeychainPin(payload.passcode);
        hasPin = true;
      } else if (!payload.biometricLockEnabled) {
        await clearKeychainPin();
      }

      if (
        payload.notifications.budgetThresholds ||
        payload.notifications.recurringReminders ||
        payload.notifications.weeklyReports
      ) {
        void requestNotificationPermissions();
      }

      let nextState: PocketwiseState;
      if (payload.mode === 'demo') {
        const demo = createDemoState();
        nextState = {
          ...demo,
          settings: {
            ...demo.settings,
            currency: payload.currency,
            theme: payload.theme,
            notifications: payload.notifications,
            biometricLockEnabled: payload.biometricLockEnabled,
            hasPinConfigured: hasPin,
            onboardingCompleted: true,
          },
        };
      } else {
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

        nextState = {
          ...base,
          settings: {
            ...base.settings,
            currency: payload.currency,
            theme: payload.theme,
            notifications: payload.notifications,
            biometricLockEnabled: payload.biometricLockEnabled,
            hasPinConfigured: hasPin,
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
        };
      }

      commitState(() => nextState);
      setIsLocked(false);
      void syncLocalNotificationSchedules(nextState);
      showToast(
        payload.mode === 'demo' ? 'Loaded 300 SAR example demo' : 'Pocketwise SQLite ready'
      );
    },
    [commitState, showToast]
  );

  const setActiveMonth = useCallback(
    (month: string) => {
      commitState((prev) => ({
        ...prev,
        settings: { ...prev.settings, activeMonth: month },
      }));
    },
    [commitState]
  );

  const toggleHideBalances = useCallback(() => {
    commitState((prev) => ({
      ...prev,
      settings: { ...prev.settings, hideBalances: !prev.settings.hideBalances },
    }));
  }, [commitState]);

  const updateSettings = useCallback(
    (partial: Partial<AppSettings>) => {
      commitState((prev) => {
        const next = {
          ...prev,
          settings: { ...prev.settings, ...partial },
        };
        if (partial.notifications) {
          void syncLocalNotificationSchedules(next);
        }
        return next;
      });
    },
    [commitState]
  );

  const configureSecurityLock = useCallback(
    async (enabled: boolean, pin?: string) => {
      let hasPin = await hasKeychainPin();
      if (enabled && pin) {
        await saveKeychainPin(pin);
        hasPin = true;
      } else if (!enabled) {
        await clearKeychainPin();
        hasPin = false;
        setIsLocked(false);
      }
      commitState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          biometricLockEnabled: enabled,
          hasPinConfigured: hasPin,
        },
      }));
      showToast(
        enabled
          ? pin
            ? 'Face ID / Passcode lock updated'
            : 'Face ID / Passcode lock enabled'
          : 'App lock disabled'
      );
    },
    [commitState, showToast]
  );

  const addTransaction = useCallback(
    async (input: TransactionInput): Promise<Transaction> => {
      const nowStr = getTodayDateString();
      let receiptId: string | undefined;
      let newReceipt: ReceiptRecord | undefined;

      if (input.receipt) {
        receiptId = generateSecureId('rcpt');
        let persistedUri = input.receipt.imageUri;
        if (persistedUri && persistedUri.startsWith('file://')) {
          try {
            persistedUri = await persistReceiptImageLocally(persistedUri);
          } catch {
            // Retain original URI if copy fails
          }
        }
        newReceipt = {
          ...input.receipt,
          imageUri: persistedUri,
          id: receiptId,
          createdAt: nowStr,
        };
      }

      const newTx: Transaction = {
        id: generateSecureId('tx'),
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

      commitState((prev) => {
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

      showToast('Transaction saved');
      return newTx;
    },
    [commitState, showToast]
  );

  const updateTransaction = useCallback(
    (id: string, input: TransactionInput) => {
      const nowStr = getTodayDateString();
      commitState((prev) => {
        const existing = prev.transactions.find((t) => t.id === id);
        if (!existing) return prev;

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

        return evaluateBudgetThresholdNotifications({
          ...prev,
          transactions: prev.transactions
            .map((t) => (t.id === id ? updatedTx : t))
            .sort((a, b) => b.date.localeCompare(a.date)),
          goals: nextGoals,
        });
      });
      showToast('Transaction updated');
    },
    [commitState, showToast]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      commitState((prev) => {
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
      showToast('Transaction deleted', 'info');
    },
    [commitState, showToast]
  );

  const addCategory = useCallback(
    (input: { name: string; icon: CategoryIconKey; color: string; budgetHalalas?: number }) => {
      const id = generateSecureId('cat');
      commitState((prev) => {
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
      showToast('Category created');
    },
    [commitState, showToast]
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
      commitState((prev) => {
        const nextBudgets = { ...prev.budget.categoryBudgets };
        if (typeof input.budgetHalalas === 'number') {
          if (input.budgetHalalas > 0) nextBudgets[id] = Math.round(input.budgetHalalas);
          else delete nextBudgets[id];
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
      showToast('Category updated');
    },
    [commitState, showToast]
  );

  const reassignAndDeleteCategory = useCallback(
    async (sourceCategoryId: string, targetCategoryId: string | null) => {
      const refCount = state.transactions.filter((t) => t.categoryId === sourceCategoryId).length;
      const ruleCount = state.recurringRules.filter((r) => r.categoryId === sourceCategoryId).length;
      if ((refCount > 0 || ruleCount > 0) && !targetCategoryId) {
        return {
          ok: false,
          reason: `Referenced by ${refCount} transaction(s) and ${ruleCount} rule(s). Choose a replacement category.`,
        };
      }
      if (targetCategoryId === sourceCategoryId) {
        return { ok: false, reason: 'Choose a different replacement category.' };
      }

      if (targetCategoryId) {
        await reassignAndDeleteCategorySql(sourceCategoryId, targetCategoryId);
      }

      commitState((prev) => {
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

      showToast('Category safely deleted', 'info');
      return { ok: true };
    },
    [commitState, showToast, state.recurringRules, state.transactions]
  );

  const updateBudget = useCallback(
    (partial: Partial<BudgetConfig>) => {
      commitState((prev) =>
        evaluateBudgetThresholdNotifications({
          ...prev,
          budget: { ...prev.budget, ...partial },
        })
      );
      showToast('Budget updated');
    },
    [commitState, showToast]
  );

  const setCategoryBudget = useCallback(
    (categoryId: string, halalas: number) => {
      commitState((prev) => {
        const nextMap = { ...prev.budget.categoryBudgets };
        if (halalas > 0) nextMap[categoryId] = Math.round(halalas);
        else delete nextMap[categoryId];
        return evaluateBudgetThresholdNotifications({
          ...prev,
          budget: { ...prev.budget, categoryBudgets: nextMap },
        });
      });
      showToast('Category limit saved');
    },
    [commitState, showToast]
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
        id: generateSecureId('goal'),
        name: input.name.trim(),
        targetAmountHalalas: Math.round(input.targetAmountHalalas),
        savedAmountHalalas: 0,
        deadline: input.deadline || undefined,
        icon: input.icon,
        color: input.color,
        completed: false,
        createdAt: today,
      };
      commitState((prev) => ({ ...prev, goals: [goal, ...prev.goals] }));
      showToast('Savings goal created');
    },
    [commitState, showToast]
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
      commitState((prev) => ({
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
      showToast('Goal updated');
    },
    [commitState, showToast]
  );

  const contributeToGoal = useCallback(
    async (input: {
      goalId: string;
      type: 'contribution' | 'withdrawal';
      amountHalalas: number;
      date: string;
      accountId: string;
      note?: string;
    }) => {
      const goal = state.goals.find((g) => g.id === input.goalId);
      if (!goal) return { ok: false, error: 'Goal not found.' };
      if (input.amountHalalas <= 0) return { ok: false, error: 'Amount must be greater than 0.' };
      if (input.type === 'withdrawal' && input.amountHalalas > goal.savedAmountHalalas) {
        return { ok: false, error: 'Withdrawal exceeds saved balance for this goal.' };
      }

      await addTransaction({
        type: input.type === 'contribution' ? 'savings_contribution' : 'savings_withdrawal',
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
      commitState((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
        goalContributions: prev.goalContributions.filter((c) => c.goalId !== id),
        transactions: prev.transactions.map((t) =>
          t.goalId === id ? { ...t, goalId: undefined } : t
        ),
        recurringRules: prev.recurringRules.map((r) =>
          r.goalId === id ? { ...r, goalId: undefined } : r
        ),
      }));
      showToast('Goal deleted', 'info');
    },
    [commitState, showToast]
  );

  const createRecurringRule = useCallback(
    (input: Omit<RecurringRule, 'id' | 'createdAt' | 'paused'>) => {
      const today = getTodayDateString();
      const rule: RecurringRule = {
        ...input,
        id: generateSecureId('rec'),
        paused: false,
        createdAt: today,
      };
      commitState((prev) => {
        const next = processDueRecurringRules(
          { ...prev, recurringRules: [rule, ...prev.recurringRules] },
          today
        ).state;
        void syncLocalNotificationSchedules(next);
        return next;
      });
      showToast('Recurring rule created');
    },
    [commitState, showToast]
  );

  const updateRecurringRule = useCallback(
    (id: string, input: Partial<RecurringRule>) => {
      commitState((prev) => {
        const next = {
          ...prev,
          recurringRules: prev.recurringRules.map((r) => (r.id === id ? { ...r, ...input } : r)),
        };
        void syncLocalNotificationSchedules(next);
        return next;
      });
      showToast('Recurring rule updated');
    },
    [commitState, showToast]
  );

  const togglePauseRecurringRule = useCallback(
    (id: string) => {
      commitState((prev) => {
        const next = {
          ...prev,
          recurringRules: prev.recurringRules.map((r) =>
            r.id === id ? { ...r, paused: !r.paused } : r
          ),
        };
        void syncLocalNotificationSchedules(next);
        return next;
      });
      showToast('Recurring schedule updated', 'info');
    },
    [commitState, showToast]
  );

  const deleteRecurringRule = useCallback(
    (id: string) => {
      commitState((prev) => {
        const next = {
          ...prev,
          recurringRules: prev.recurringRules.filter((r) => r.id !== id),
        };
        void syncLocalNotificationSchedules(next);
        return next;
      });
      showToast('Recurring rule deleted', 'info');
    },
    [commitState, showToast]
  );

  const markAllNotificationsRead = useCallback(() => {
    commitState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, [commitState]);

  const markNotificationRead = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
    },
    [commitState]
  );

  const appendAssistantMessages = useCallback(
    (messages: AssistantMessage[]) => {
      commitState((prev) => ({
        ...prev,
        assistantHistory: [...prev.assistantHistory, ...messages].slice(-40),
      }));
    },
    [commitState]
  );

  const clearAssistantHistory = useCallback(() => {
    commitState((prev) => ({ ...prev, assistantHistory: [] }));
    showToast('Chat cleared', 'info');
  }, [commitState, showToast]);

  const simulateNextMonthRollover = useCallback(() => {
    commitState((prev) => {
      const nextMonth = shiftMonthKey(prev.settings.lastRolloverMonth, 1);
      return runMonthlyRollover(prev, nextMonth).state;
    });
    showToast('Rolled over to next month preserving history');
  }, [commitState, showToast]);

  const importLegacyWebBackup = useCallback(
    (rawJson: string, mode: 'replace' | 'merge') => {
      const res = parseAndMigrateLegacyWebJson(rawJson, state, mode);
      commitState(() => res.state);
      showToast(`Imported ${res.importedTransactions} transactions into SQLite`);
      return `Imported ${res.importedTransactions} transaction(s), ${res.importedCategories} category(ies), ${res.importedGoals} goal(s), and ${res.importedRules} recurring rule(s).`;
    },
    [commitState, showToast, state]
  );

  const resetDemoData = useCallback(() => {
    const demo = createDemoState();
    commitState(() => demo);
    setIsLocked(false);
    void syncLocalNotificationSchedules(demo);
    showToast('Reset to 300 SAR example demo');
  }, [commitState, showToast]);

  const eraseAllData = useCallback(async () => {
    await clearKeychainPin();
    await deleteAllReceiptFiles();
    const empty = createEmptyState({ onboardingCompleted: false });
    commitState(() => empty);
    setIsLocked(false);
    void syncLocalNotificationSchedules(empty);
    showToast('All local SQLite data erased', 'info');
  }, [commitState, showToast]);

  const value: PocketwiseContextValue = {
    state,
    isHydrating,
    balances,
    activeMonthSummary,
    isLocked,
    toast,
    showToast,
    dismissToast,
    unlockWithBiometrics,
    unlockWithPin,
    lockApp,
    completeOnboarding,
    setActiveMonth,
    toggleHideBalances,
    updateSettings,
    configureSecurityLock,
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
    importLegacyWebBackup,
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
