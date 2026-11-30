import { Category, PocketwiseState, ReceiptRecord } from '../types/finance';
import {
  addDaysToDateString,
  daysInMonth,
  getCurrentMonthKey,
  getTodayDateString,
  shiftMonthKey,
} from './money';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-food', name: 'Food', icon: 'utensils', color: '#16A34A', archived: false, isDefault: true, sortOrder: 1 },
  { id: 'cat-transport', name: 'Transportation', icon: 'car', color: '#0EA5E9', archived: false, isDefault: true, sortOrder: 2 },
  { id: 'cat-entertainment', name: 'Entertainment', icon: 'film', color: '#8B5CF6', archived: false, isDefault: true, sortOrder: 3 },
  { id: 'cat-shopping', name: 'Shopping', icon: 'shopping-bag', color: '#F59E0B', archived: false, isDefault: true, sortOrder: 4 },
  { id: 'cat-games', name: 'Games', icon: 'gamepad', color: '#EC4899', archived: false, isDefault: true, sortOrder: 5 },
  { id: 'cat-subscriptions', name: 'Subscriptions', icon: 'repeat', color: '#6366F1', archived: false, isDefault: true, sortOrder: 6 },
  { id: 'cat-school', name: 'School', icon: 'graduation-cap', color: '#14B8A6', archived: false, isDefault: true, sortOrder: 7 },
  { id: 'cat-other', name: 'Other', icon: 'layers', color: '#64748B', archived: false, isDefault: true, sortOrder: 8 },
];

export interface SampleReceiptTemplate {
  id: string;
  label: string;
  merchant: string;
  amountHalalas: number;
  categoryId: string;
  note: string;
  items: { name: string; price: string }[];
}

export const SAMPLE_RECEIPT_TEMPLATES: SampleReceiptTemplate[] = [
  {
    id: 'sample-albaik',
    label: 'Al Baik Express',
    merchant: 'Al Baik Express',
    amountHalalas: 2450,
    categoryId: 'cat-food',
    note: 'Chicken meal & garlic sauce',
    items: [
      { name: '4pc Chicken Meal', price: '18.50 SAR' },
      { name: 'Garlic Sauce x2', price: '2.00 SAR' },
      { name: 'Fresh Juice', price: '4.00 SAR' },
    ],
  },
  {
    id: 'sample-jarir',
    label: 'Jarir Bookstore',
    merchant: 'Jarir Bookstore',
    amountHalalas: 3800,
    categoryId: 'cat-school',
    note: 'Study notebooks and highlighters',
    items: [
      { name: 'Grid Notebook A4', price: '22.00 SAR' },
      { name: 'Gel Pen Set', price: '16.00 SAR' },
    ],
  },
  {
    id: 'sample-tamimi',
    label: 'Tamimi Markets',
    merchant: 'Tamimi Markets',
    amountHalalas: 3175,
    categoryId: 'cat-food',
    note: 'Snacks and bottled water',
    items: [
      { name: 'Sparkling Water 6pk', price: '14.50 SAR' },
      { name: 'Mixed Nuts & Fruit', price: '17.25 SAR' },
    ],
  },
];

export function createEmptyState(options?: { onboardingCompleted?: boolean }): PocketwiseState {
  const today = getTodayDateString();
  const currentMonth = getCurrentMonthKey();

  return {
    version: 1,
    settings: {
      currency: 'SAR',
      theme: 'system',
      hideBalances: false,
      biometricLockEnabled: false,
      hasPinConfigured: false,
      aiDataSharingEnabled: false,
      aiConsentAsked: false,
      onboardingCompleted: options?.onboardingCompleted ?? false,
      isDemoMode: false,
      activeMonth: currentMonth,
      lastRolloverMonth: currentMonth,
      notifications: {
        budgetThresholds: true,
        recurringReminders: true,
        weeklyReports: true,
        savingsMilestones: true,
        monthlySummaries: true,
      },
    },
    accounts: [
      {
        id: 'acc-wallet',
        name: 'Pocket Wallet',
        type: 'cash',
        initialBalanceHalalas: 0,
        createdAt: today,
      },
      {
        id: 'acc-savings',
        name: 'Savings Vault',
        type: 'savings',
        initialBalanceHalalas: 0,
        createdAt: today,
      },
    ],
    incomeSources: [],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions: [],
    budget: {
      monthlyOverallLimitHalalas: 0,
      rolloverEnabled: false,
      thresholds: [50, 75, 90, 100],
      categoryBudgets: {},
      monthlyRolloverAdjustments: {},
    },
    goals: [],
    goalContributions: [],
    recurringRules: [],
    receipts: [],
    notifications: [],
    monthlySnapshots: [],
    assistantHistory: [],
  };
}

export function createDemoState(now: Date = new Date()): PocketwiseState {
  const today = getTodayDateString(now);
  const currentMonth = getCurrentMonthKey(now);
  const prevMonth = shiftMonthKey(currentMonth, -1);

  const clampDay = (monthKey: string, day: number) => {
    const [y, m] = monthKey.split('-').map(Number);
    const maxDay = daysInMonth(y, m);
    return `${monthKey}-${String(Math.min(day, maxDay)).padStart(2, '0')}`;
  };

  const currentDay = Number(today.slice(8, 10));
  const d1 = clampDay(currentMonth, 1);
  const d2 = currentDay >= 3 ? clampDay(currentMonth, 3) : today;
  const safeCurrentDate = (candidate: string) =>
    candidate.startsWith(currentMonth) ? candidate : d1;

  const receipt1: ReceiptRecord = {
    id: 'rcpt-demo-1',
    merchant: 'Al Baik Express',
    date: safeCurrentDate(addDaysToDateString(today, -1)),
    totalHalalas: 2450,
    suggestedCategoryId: 'cat-food',
    note: 'Chicken meal & garlic sauce (Sample receipt)',
    confidence: 0.96,
    createdAt: safeCurrentDate(addDaysToDateString(today, -1)),
  };

  const transactions = [
    {
      id: 'tx-prev-inc-1',
      type: 'income' as const,
      amountHalalas: 30000,
      description: 'Monthly Allowance (Example)',
      categoryId: 'cat-other',
      date: clampDay(prevMonth, 1),
      merchant: 'Family Allowance',
      note: 'Example 300 SAR monthly allowance',
      accountId: 'acc-wallet',
      createdAt: clampDay(prevMonth, 1),
      updatedAt: clampDay(prevMonth, 1),
    },
    {
      id: 'tx-prev-sav-1',
      type: 'savings_contribution' as const,
      amountHalalas: 9000,
      description: 'Monthly Savings Allocation',
      categoryId: 'cat-other',
      date: clampDay(prevMonth, 2),
      merchant: 'Savings Vault',
      note: 'Example 90 SAR savings transfer',
      accountId: 'acc-wallet',
      goalId: 'goal-ipad',
      createdAt: clampDay(prevMonth, 2),
      updatedAt: clampDay(prevMonth, 2),
    },
    {
      id: 'tx-prev-exp-1',
      type: 'expense' as const,
      amountHalalas: 7600,
      description: 'Campus Lunches & Coffee',
      categoryId: 'cat-food',
      date: clampDay(prevMonth, 8),
      merchant: 'Daily Brew & Bistro',
      accountId: 'acc-wallet',
      createdAt: clampDay(prevMonth, 8),
      updatedAt: clampDay(prevMonth, 8),
    },
    {
      id: 'tx-prev-exp-2',
      type: 'expense' as const,
      amountHalalas: 5800,
      description: 'Weekend Cinema & Arcade',
      categoryId: 'cat-entertainment',
      date: clampDay(prevMonth, 15),
      merchant: 'VOX Cinemas',
      accountId: 'acc-wallet',
      createdAt: clampDay(prevMonth, 15),
      updatedAt: clampDay(prevMonth, 15),
    },
    {
      id: 'tx-prev-exp-3',
      type: 'expense' as const,
      amountHalalas: 4600,
      description: 'Headphone Case & Cable',
      categoryId: 'cat-shopping',
      date: clampDay(prevMonth, 21),
      merchant: 'Jarir Bookstore',
      accountId: 'acc-wallet',
      createdAt: clampDay(prevMonth, 21),
      updatedAt: clampDay(prevMonth, 21),
    },
    {
      id: 'tx-prev-exp-4',
      type: 'expense' as const,
      amountHalalas: 3000,
      description: 'Ride & Campus Errands',
      categoryId: 'cat-other',
      date: clampDay(prevMonth, 25),
      merchant: 'Uber KSA',
      accountId: 'acc-wallet',
      createdAt: clampDay(prevMonth, 25),
      updatedAt: clampDay(prevMonth, 25),
    },
    {
      id: 'tx-curr-inc-1',
      type: 'income' as const,
      amountHalalas: 30000,
      description: 'Monthly Allowance (Example)',
      categoryId: 'cat-other',
      date: d1,
      merchant: 'Family Allowance',
      note: 'Editable example 300 SAR monthly income',
      accountId: 'acc-wallet',
      recurringRuleId: 'rec-allowance',
      recurringOccurrenceKey: `rec-allowance::${d1}`,
      createdAt: d1,
      updatedAt: d1,
    },
    {
      id: 'tx-curr-sav-1',
      type: 'savings_contribution' as const,
      amountHalalas: 9000,
      description: 'Monthly Savings Allocation',
      categoryId: 'cat-other',
      date: d2,
      merchant: 'Savings Vault',
      note: 'Example 90 SAR planned savings allocation',
      accountId: 'acc-wallet',
      goalId: 'goal-ipad',
      recurringRuleId: 'rec-savings',
      recurringOccurrenceKey: `rec-savings::${d2}`,
      createdAt: d2,
      updatedAt: d2,
    },
    {
      id: 'tx-curr-exp-1',
      type: 'expense' as const,
      amountHalalas: 2450,
      description: 'Al Baik Lunch',
      categoryId: 'cat-food',
      date: safeCurrentDate(addDaysToDateString(today, -1)),
      merchant: 'Al Baik Express',
      note: 'Chicken meal & garlic sauce',
      receiptId: receipt1.id,
      accountId: 'acc-wallet',
      createdAt: safeCurrentDate(addDaysToDateString(today, -1)),
      updatedAt: safeCurrentDate(addDaysToDateString(today, -1)),
    },
    {
      id: 'tx-curr-exp-2',
      type: 'expense' as const,
      amountHalalas: 1800,
      description: 'Iced Spanish Latte',
      categoryId: 'cat-food',
      date: safeCurrentDate(addDaysToDateString(today, -3)),
      merchant: 'Half Million Coffee',
      accountId: 'acc-wallet',
      createdAt: safeCurrentDate(addDaysToDateString(today, -3)),
      updatedAt: safeCurrentDate(addDaysToDateString(today, -3)),
    },
    {
      id: 'tx-curr-exp-3',
      type: 'expense' as const,
      amountHalalas: 4200,
      description: 'Movie Ticket & Popcorn',
      categoryId: 'cat-entertainment',
      date: safeCurrentDate(addDaysToDateString(today, -5)),
      merchant: 'VOX Cinemas',
      accountId: 'acc-wallet',
      createdAt: safeCurrentDate(addDaysToDateString(today, -5)),
      updatedAt: safeCurrentDate(addDaysToDateString(today, -5)),
    },
    {
      id: 'tx-curr-exp-4',
      type: 'expense' as const,
      amountHalalas: 2600,
      description: 'Desk Organizer & Pens',
      categoryId: 'cat-shopping',
      date: safeCurrentDate(addDaysToDateString(today, -7)),
      merchant: 'Jarir Bookstore',
      accountId: 'acc-wallet',
      createdAt: safeCurrentDate(addDaysToDateString(today, -7)),
      updatedAt: safeCurrentDate(addDaysToDateString(today, -7)),
    },
    {
      id: 'tx-curr-exp-5',
      type: 'expense' as const,
      amountHalalas: 1950,
      description: 'Snacks & Fruit',
      categoryId: 'cat-food',
      date: safeCurrentDate(addDaysToDateString(today, -9)),
      merchant: 'Tamimi Markets',
      accountId: 'acc-wallet',
      createdAt: safeCurrentDate(addDaysToDateString(today, -9)),
      updatedAt: safeCurrentDate(addDaysToDateString(today, -9)),
    },
    {
      id: 'tx-curr-exp-6',
      type: 'expense' as const,
      amountHalalas: 1750,
      description: 'Evening Ride',
      categoryId: 'cat-other',
      date: today,
      merchant: 'Careem',
      accountId: 'acc-wallet',
      createdAt: today,
      updatedAt: today,
    },
  ];

  const nextMonthFirst = clampDay(shiftMonthKey(currentMonth, 1), 1);
  const nextMonthSecond = clampDay(shiftMonthKey(currentMonth, 1), 2);
  const nextWeekSub = addDaysToDateString(today, 4);

  return {
    version: 1,
    settings: {
      currency: 'SAR',
      theme: 'system',
      hideBalances: false,
      biometricLockEnabled: false,
      hasPinConfigured: false,
      aiDataSharingEnabled: false,
      aiConsentAsked: false,
      onboardingCompleted: true,
      isDemoMode: true,
      activeMonth: currentMonth,
      lastRolloverMonth: currentMonth,
      notifications: {
        budgetThresholds: true,
        recurringReminders: true,
        weeklyReports: true,
        savingsMilestones: true,
        monthlySummaries: true,
      },
    },
    accounts: [
      {
        id: 'acc-wallet',
        name: 'Pocket Wallet',
        type: 'cash',
        initialBalanceHalalas: 0,
        createdAt: clampDay(prevMonth, 1),
      },
      {
        id: 'acc-bank',
        name: 'Debit Card',
        type: 'checking',
        initialBalanceHalalas: 0,
        createdAt: clampDay(prevMonth, 1),
      },
      {
        id: 'acc-savings',
        name: 'Savings Vault',
        type: 'savings',
        initialBalanceHalalas: 0,
        createdAt: clampDay(prevMonth, 1),
      },
    ],
    incomeSources: [
      {
        id: 'src-allowance',
        name: 'Monthly Allowance (Example)',
        defaultAmountHalalas: 30000,
        frequency: 'monthly',
        accountId: 'acc-wallet',
        isActive: true,
      },
    ],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions,
    budget: {
      monthlyOverallLimitHalalas: 21000,
      rolloverEnabled: false,
      thresholds: [50, 75, 90, 100],
      categoryBudgets: {
        'cat-food': 8000,
        'cat-entertainment': 6000,
        'cat-shopping': 4000,
        'cat-other': 3000,
      },
      monthlyRolloverAdjustments: {},
    },
    goals: [
      {
        id: 'goal-ipad',
        name: 'New iPad & Pencil',
        targetAmountHalalas: 150000,
        savedAmountHalalas: 18000,
        deadline: clampDay(shiftMonthKey(currentMonth, 10), 1),
        icon: 'sparkles',
        color: '#16A34A',
        completed: false,
        createdAt: clampDay(prevMonth, 1),
      },
      {
        id: 'goal-emergency',
        name: 'Emergency Buffer',
        targetAmountHalalas: 50000,
        savedAmountHalalas: 0,
        icon: 'heart',
        color: '#0EA5E9',
        completed: false,
        createdAt: clampDay(currentMonth, 1),
      },
    ],
    goalContributions: [
      {
        id: 'gc-prev-1',
        goalId: 'goal-ipad',
        type: 'contribution',
        amountHalalas: 9000,
        date: clampDay(prevMonth, 2),
        note: 'Example 90 SAR monthly allocation',
        transactionId: 'tx-prev-sav-1',
        createdAt: clampDay(prevMonth, 2),
      },
      {
        id: 'gc-curr-1',
        goalId: 'goal-ipad',
        type: 'contribution',
        amountHalalas: 9000,
        date: d2,
        note: 'Example 90 SAR monthly allocation',
        transactionId: 'tx-curr-sav-1',
        createdAt: d2,
      },
    ],
    recurringRules: [
      {
        id: 'rec-allowance',
        title: 'Monthly Allowance',
        type: 'income',
        amountHalalas: 30000,
        categoryId: 'cat-other',
        accountId: 'acc-wallet',
        merchant: 'Family Allowance',
        interval: 'monthly',
        nextDueDate: nextMonthFirst,
        paused: false,
        lastProcessedKey: `rec-allowance::${d1}`,
        createdAt: clampDay(prevMonth, 1),
      },
      {
        id: 'rec-savings',
        title: 'Monthly Savings Allocation',
        type: 'savings_contribution',
        amountHalalas: 9000,
        categoryId: 'cat-other',
        accountId: 'acc-wallet',
        goalId: 'goal-ipad',
        merchant: 'Savings Vault',
        interval: 'monthly',
        nextDueDate: nextMonthSecond,
        paused: false,
        lastProcessedKey: `rec-savings::${d2}`,
        createdAt: clampDay(prevMonth, 1),
      },
      {
        id: 'rec-cloud',
        title: 'Cloud Storage Plan',
        type: 'expense',
        amountHalalas: 1100,
        categoryId: 'cat-subscriptions',
        accountId: 'acc-bank',
        merchant: 'Apple iCloud+',
        interval: 'monthly',
        nextDueDate: nextWeekSub,
        paused: false,
        createdAt: clampDay(prevMonth, 10),
      },
    ],
    receipts: [receipt1],
    notifications: [
      {
        id: 'notif-food-75',
        kind: 'budget_threshold',
        title: 'Food budget reached 78%',
        message: 'You have spent 62.00 SAR of your 80.00 SAR Food example allocation this month.',
        date: today,
        read: false,
        dedupeKey: `budget::${currentMonth}::cat-food::75`,
      },
      {
        id: 'notif-prev-summary',
        kind: 'monthly_summary',
        title: 'Previous month summary ready',
        message: 'Last month you saved 90.00 SAR and stayed within your 210.00 SAR spending plan.',
        date: d1,
        read: true,
        dedupeKey: `summary::${prevMonth}`,
      },
    ],
    monthlySnapshots: [
      {
        month: prevMonth,
        incomeHalalas: 30000,
        expenseHalalas: 21000,
        refundHalalas: 0,
        netSavingsTransferHalalas: 9000,
        endingAvailableBalanceHalalas: 0,
        endingSavingsBalanceHalalas: 9000,
        budgetLimitHalalas: 21000,
        budgetRolloverCarriedHalalas: 0,
        generatedAt: d1,
      },
    ],
    assistantHistory: [],
  };
}
