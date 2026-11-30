export type CurrencyCode = 'SAR' | 'AED' | 'USD' | 'EUR' | 'GBP';

export type ThemePreference = 'system' | 'light' | 'dark';

export type TabId = 'home' | 'activity' | 'budget' | 'goals' | 'assistant';

export type TransactionType =
  | 'income'
  | 'expense'
  | 'refund'
  | 'savings_contribution'
  | 'savings_withdrawal';

export type AccountType = 'checking' | 'cash' | 'savings';

export type RecurringInterval = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

export type CategoryIconKey =
  | 'utensils'
  | 'car'
  | 'film'
  | 'shopping-bag'
  | 'gamepad'
  | 'repeat'
  | 'graduation-cap'
  | 'layers'
  | 'coffee'
  | 'heart'
  | 'home'
  | 'gift'
  | 'sparkles'
  | 'briefcase'
  | 'smartphone';

export interface NotificationPreferences {
  budgetThresholds: boolean;
  recurringReminders: boolean;
  weeklyReports: boolean;
  savingsMilestones: boolean;
  monthlySummaries: boolean;
}

export interface AppSettings {
  currency: CurrencyCode;
  theme: ThemePreference;
  hideBalances: boolean;
  biometricLockEnabled: boolean;
  passcodeHash: string | null;
  aiDataSharingEnabled: boolean;
  onboardingCompleted: boolean;
  isDemoMode: boolean;
  activeMonth: string; // YYYY-MM
  lastRolloverMonth: string; // YYYY-MM
  notifications: NotificationPreferences;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initialBalanceHalalas: number;
  createdAt: string;
}

export interface IncomeSource {
  id: string;
  name: string;
  defaultAmountHalalas: number;
  frequency: RecurringInterval;
  accountId: string;
  isActive: boolean;
}

export interface Category {
  id: string;
  name: string;
  icon: CategoryIconKey;
  color: string;
  archived: boolean;
  isDefault?: boolean;
  sortOrder: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amountHalalas: number;
  description: string;
  categoryId: string;
  date: string; // YYYY-MM-DD
  merchant: string;
  note?: string;
  receiptId?: string;
  accountId: string;
  goalId?: string;
  recurringRuleId?: string;
  recurringOccurrenceKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetConfig {
  monthlyOverallLimitHalalas: number;
  rolloverEnabled: boolean;
  thresholds: number[]; // e.g., [50, 75, 90, 100]
  categoryBudgets: Record<string, number>; // categoryId -> halalas
  monthlyRolloverAdjustments: Record<string, number>; // YYYY-MM -> halalas
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmountHalalas: number;
  savedAmountHalalas: number;
  deadline?: string; // YYYY-MM-DD
  icon: CategoryIconKey;
  color: string;
  completed: boolean;
  createdAt: string;
  completedAt?: string;
}

export interface GoalContribution {
  id: string;
  goalId: string;
  type: 'contribution' | 'withdrawal';
  amountHalalas: number;
  date: string; // YYYY-MM-DD
  note?: string;
  transactionId: string;
  createdAt: string;
}

export interface RecurringRule {
  id: string;
  title: string;
  type: 'income' | 'expense' | 'savings_contribution';
  amountHalalas: number;
  categoryId: string;
  accountId: string;
  goalId?: string;
  merchant: string;
  interval: RecurringInterval;
  customIntervalDays?: number;
  nextDueDate: string; // YYYY-MM-DD
  paused: boolean;
  lastProcessedKey?: string;
  createdAt: string;
}

export interface ReceiptRecord {
  id: string;
  imageDataUrl?: string;
  merchant: string;
  date: string; // YYYY-MM-DD
  totalHalalas: number;
  suggestedCategoryId: string;
  note?: string;
  confidence: number;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  kind:
    | 'budget_threshold'
    | 'recurring'
    | 'weekly_report'
    | 'savings_milestone'
    | 'monthly_summary';
  title: string;
  message: string;
  date: string;
  read: boolean;
  dedupeKey: string;
}

export interface MonthlySnapshot {
  month: string; // YYYY-MM
  incomeHalalas: number;
  expenseHalalas: number;
  refundHalalas: number;
  netSavingsTransferHalalas: number;
  endingAvailableBalanceHalalas: number;
  endingSavingsBalanceHalalas: number;
  budgetLimitHalalas: number;
  budgetRolloverCarriedHalalas: number;
  generatedAt: string;
}

export interface AssistantInsightCard {
  label: string;
  value: string;
  detail: string;
  tone?: 'neutral' | 'positive' | 'warning';
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  source?: 'gemini' | 'local';
  cards?: AssistantInsightCard[];
}

export interface PocketwiseState {
  version: number;
  settings: AppSettings;
  accounts: Account[];
  incomeSources: IncomeSource[];
  categories: Category[];
  transactions: Transaction[];
  budget: BudgetConfig;
  goals: SavingsGoal[];
  goalContributions: GoalContribution[];
  recurringRules: RecurringRule[];
  receipts: ReceiptRecord[];
  notifications: AppNotification[];
  monthlySnapshots: MonthlySnapshot[];
  assistantHistory: AssistantMessage[];
}
