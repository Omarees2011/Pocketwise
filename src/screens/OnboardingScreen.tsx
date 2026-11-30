import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  ChevronLeft,
  Fingerprint,
  Layers,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Wallet,
} from 'lucide-react';
import { CategoryIcon } from '../components/CategoryIcon';
import {
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassInput,
} from '../components/glass';
import { usePocketwise } from '../context/PocketwiseContext';
import { DEFAULT_CATEGORIES } from '../data/demoData';
import { AppSettings, CurrencyCode, ThemePreference } from '../types/finance';
import { CURRENCY_META, parseNonNegativeAmountInput } from '../utils/money';

export const OnboardingScreen: React.FC = () => {
  const { completeOnboarding } = usePocketwise();
  const [step, setStep] = useState<number>(0);

  const [currency, setCurrency] = useState<CurrencyCode>('SAR');
  const [startingBalance, setStartingBalance] = useState<string>('0');
  const [incomeSourceName, setIncomeSourceName] = useState<string>('Monthly Allowance');
  const [initialIncome, setInitialIncome] = useState<string>('300');
  const [includeInitialIncome, setIncludeInitialIncome] = useState<boolean>(true);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    DEFAULT_CATEGORIES.map((c) => c.id)
  );
  const [theme, setTheme] = useState<ThemePreference>('system');
  const [notifications, setNotifications] = useState<AppSettings['notifications']>({
    budgetThresholds: true,
    recurringReminders: true,
    weeklyReports: true,
    savingsMilestones: true,
    monthlySummaries: true,
  });
  const [biometricLockEnabled, setBiometricLockEnabled] = useState<boolean>(false);
  const [passcode, setPasscode] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const toggleCategory = (id: string) => {
    if (id === 'cat-other') return;
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleLoadDemo = async () => {
    setSubmitting(true);
    await completeOnboarding({
      mode: 'demo',
      currency,
      startingBalanceHalalas: 0,
      selectedCategoryIds: DEFAULT_CATEGORIES.map((c) => c.id),
      theme,
      notifications,
      biometricLockEnabled,
      passcode: biometricLockEnabled && passcode.length === 4 ? passcode : undefined,
    });
    setSubmitting(false);
  };

  const handleNext = () => {
    setError('');
    if (step === 1) {
      const startHalalas = parseNonNegativeAmountInput(startingBalance);
      if (startHalalas === null) {
        setError('Enter a valid starting balance (0 or more, up to 2 decimals).');
        return;
      }
      if (includeInitialIncome && initialIncome.trim()) {
        const incHalalas = parseNonNegativeAmountInput(initialIncome);
        if (incHalalas === null) {
          setError('Enter a valid monthly income amount or toggle it off.');
          return;
        }
      }
    }
    if (step === 3 && biometricLockEnabled && passcode && !/^\d{4}$/.test(passcode)) {
      setError('Passcode must be 4 digits or leave blank to use Face ID / Touch ID prompt only.');
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const handleFinishCustom = async () => {
    const startHalalas = parseNonNegativeAmountInput(startingBalance) ?? 0;
    const incomeHalalas =
      includeInitialIncome && initialIncome.trim()
        ? (parseNonNegativeAmountInput(initialIncome) ?? 0)
        : 0;
    setSubmitting(true);
    await completeOnboarding({
      mode: 'custom',
      currency,
      startingBalanceHalalas: startHalalas,
      incomeSourceName: includeInitialIncome ? incomeSourceName.trim() || 'Monthly Income' : undefined,
      initialMonthlyIncomeHalalas: incomeHalalas,
      selectedCategoryIds: selectedCategories,
      theme,
      notifications,
      biometricLockEnabled,
      passcode: biometricLockEnabled && /^\d{4}$/.test(passcode) ? passcode : undefined,
    });
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen liquid-ambient-bg text-[#111413] dark:text-[#F4F6F5] flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-2xl w-full mx-auto flex items-center justify-between pt-2 pb-6">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-2xl bg-[#168049] dark:bg-[#22C55E] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] flex items-center justify-center text-white dark:text-[#0B120E]">
            <Wallet size={18} />
          </div>
          <span className="text-base font-semibold tracking-tight">Pocketwise</span>
        </div>

        <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of 5`}>
          {[0, 1, 2, 3, 4].map((idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all duration-200 ${
                idx === step
                  ? 'w-6 bg-[#168049] dark:bg-[#34D399]'
                  : idx < step
                    ? 'w-2 bg-[#168049]/40 dark:bg-[#34D399]/40'
                    : 'w-2 bg-black/15 dark:bg-white/20'
              }`}
            />
          ))}
        </div>
      </div>

      <main className="max-w-2xl w-full mx-auto my-auto">
        <LiquidGlassCard variant="hero" reflection className="p-6 sm:p-10">
          {step === 0 && (
            <div>
              <p className="text-xs font-medium text-[#168049] dark:text-[#34D399] mb-2">
                Personal Finance Prototype
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-balance">
                Calm, clear control over every riyal you receive and spend.
              </h1>
              <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#5A645E] dark:text-[#98A29D]">
                Track pocket money, allowances, gifts, budgets, and savings goals in Saudi Riyal
                with exact halala math, receipt scanning, and local-first privacy.
              </p>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl liquid-glass-subtle p-4">
                  <Layers size={18} className="text-[#168049] dark:text-[#34D399]" />
                  <h2 className="mt-2.5 text-sm font-semibold">Budgets & Categories</h2>
                  <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
                    Keep spending limits separate from your actual wallet balance.
                  </p>
                </div>
                <div className="rounded-2xl liquid-glass-subtle p-4">
                  <Sparkles size={18} className="text-[#168049] dark:text-[#34D399]" />
                  <h2 className="mt-2.5 text-sm font-semibold">Savings & Insights</h2>
                  <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
                    Move money into goals without double-counting it as an expense.
                  </p>
                </div>
                <div className="rounded-2xl liquid-glass-subtle p-4">
                  <ShieldCheck size={18} className="text-[#168049] dark:text-[#34D399]" />
                  <h2 className="mt-2.5 text-sm font-semibold">Private by Design</h2>
                  <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
                    Stored locally on your device with optional biometric app lock.
                  </p>
                </div>
              </div>

              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <LiquidGlassButton
                  variant="primary"
                  size="lg"
                  onClick={() => setStep(1)}
                  className="flex-1"
                >
                  <span className="inline-flex items-center gap-2">
                    Set Up My Finances
                    <ArrowRight size={17} />
                  </span>
                </LiquidGlassButton>
                <LiquidGlassButton
                  variant="glass"
                  size="lg"
                  disabled={submitting}
                  onClick={handleLoadDemo}
                >
                  Explore 300 SAR Example Demo
                </LiquidGlassButton>
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                Currency, Balance & Income
              </h2>
              <p className="mt-1.5 text-sm text-[#5A645E] dark:text-[#98A29D]">
                Saudi Riyal (SAR) is selected by default. Initial income is completely optional.
              </p>

              <div className="mt-6 space-y-5">
                <div>
                  <label className="block text-xs font-medium text-[#5A645E] dark:text-[#98A29D] mb-2">
                    Primary Currency
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setCurrency(code)}
                        className={`min-h-[44px] px-3 py-2 rounded-2xl text-sm font-medium border transition-colors cursor-pointer ${
                          currency === code
                            ? 'bg-[#168049] text-white border-[#168049] dark:bg-[#22C55E] dark:text-[#0B120E] dark:border-[#22C55E]'
                            : 'liquid-glass-input text-[#111413] dark:text-[#F4F6F5]'
                        }`}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                </div>

                <LiquidGlassInput
                  id="onb-start-bal"
                  label={`Starting Wallet Balance (${currency})`}
                  type="text"
                  inputMode="decimal"
                  value={startingBalance}
                  onChange={(e) => setStartingBalance(e.target.value)}
                  placeholder="0.00"
                  className="text-base font-mono tabular-nums"
                />

                <div className="rounded-2xl liquid-glass-subtle p-4 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium">Add Initial Monthly Income (Optional)</p>
                      <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
                        300 SAR is shown as an editable example only.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={includeInitialIncome}
                      onClick={() => setIncludeInitialIncome((v) => !v)}
                      className={`h-7 w-12 rounded-full transition-colors p-0.5 cursor-pointer ${
                        includeInitialIncome
                          ? 'bg-[#168049] dark:bg-[#22C55E]'
                          : 'bg-black/15 dark:bg-white/20'
                      }`}
                    >
                      <span
                        className={`block h-6 w-6 rounded-full bg-white transition-transform ${
                          includeInitialIncome ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {includeInitialIncome && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <LiquidGlassInput
                        label="Income Source Name"
                        type="text"
                        value={incomeSourceName}
                        onChange={(e) => setIncomeSourceName(e.target.value)}
                        placeholder="e.g., Allowance, Gift, Freelance"
                      />
                      <LiquidGlassInput
                        label={`Example Amount (${currency})`}
                        type="text"
                        inputMode="decimal"
                        value={initialIncome}
                        onChange={(e) => setInitialIncome(e.target.value)}
                        placeholder="300"
                        className="font-mono tabular-nums"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                Categories & Appearance
              </h2>
              <p className="mt-1.5 text-sm text-[#5A645E] dark:text-[#98A29D]">
                Choose the spending categories you want active and your preferred theme.
              </p>

              <div className="mt-6">
                <p className="text-xs font-medium text-[#5A645E] dark:text-[#98A29D] mb-2.5">
                  Active Categories (editable anytime)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {DEFAULT_CATEGORIES.map((cat) => {
                    const active = selectedCategories.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        className={`min-h-[52px] px-3 py-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#168049]/12 dark:bg-[#22C55E]/15 border-[#168049]/50 dark:border-[#34D399]/50'
                            : 'liquid-glass-input opacity-60'
                        }`}
                      >
                        <CategoryIcon icon={cat.icon} color={cat.color} size={17} />
                        <span className="text-xs font-medium truncate">{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6">
                <p className="text-xs font-medium text-[#5A645E] dark:text-[#98A29D] mb-2.5">
                  Theme Preference
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: 'system' as const, label: 'Auto (System)', icon: Layers },
                    { id: 'light' as const, label: 'Light', icon: Sun },
                    { id: 'dark' as const, label: 'Dark', icon: Moon },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTheme(opt.id)}
                        className={`min-h-[46px] px-3 py-2 rounded-2xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          theme === opt.id
                            ? 'bg-[#111413] text-white border-[#111413] dark:bg-[#F4F6F5] dark:text-[#111413] dark:border-[#F4F6F5]'
                            : 'liquid-glass-input'
                        }`}
                      >
                        <Icon size={15} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                Notifications & Security
              </h2>
              <p className="mt-1.5 text-sm text-[#5A645E] dark:text-[#98A29D]">
                Pick the alerts you find helpful and optionally enable app lock.
              </p>

              <div className="mt-6 divide-y divide-black/[0.06] dark:divide-white/[0.08] rounded-2xl liquid-glass-subtle px-4">
                {[
                  { key: 'budgetThresholds' as const, title: 'Budget threshold alerts', desc: 'Notify at 50%, 75%, 90%, and 100%.' },
                  { key: 'recurringReminders' as const, title: 'Recurring schedule updates', desc: 'Confirm scheduled allowances & bills.' },
                  { key: 'savingsMilestones' as const, title: 'Savings goal milestones', desc: 'Celebrate progress toward your goals.' },
                  { key: 'monthlySummaries' as const, title: 'Monthly rollover summaries', desc: 'Recap income, spending, and savings.' },
                ].map((row) => (
                  <div key={row.key} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <Bell size={16} className="shrink-0 text-[#5A645E] dark:text-[#98A29D]" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{row.title}</p>
                        <p className="text-xs text-[#5A645E] dark:text-[#98A29D] truncate">{row.desc}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={notifications[row.key]}
                      onClick={() =>
                        setNotifications((prev) => ({ ...prev, [row.key]: !prev[row.key] }))
                      }
                      className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors cursor-pointer ${
                        notifications[row.key]
                          ? 'bg-[#168049] dark:bg-[#22C55E]'
                          : 'bg-black/15 dark:bg-white/20'
                      }`}
                    >
                      <span
                        className={`block h-6 w-6 rounded-full bg-white transition-transform ${
                          notifications[row.key] ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-2xl liquid-glass-subtle p-4 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Fingerprint size={20} className="text-[#168049] dark:text-[#34D399]" />
                    <div>
                      <p className="text-sm font-medium">Biometric App Lock (Optional)</p>
                      <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
                        Protects app access via Face ID / Touch ID on mobile.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={biometricLockEnabled}
                    onClick={() => setBiometricLockEnabled((v) => !v)}
                    className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors cursor-pointer ${
                      biometricLockEnabled
                        ? 'bg-[#168049] dark:bg-[#22C55E]'
                        : 'bg-black/15 dark:bg-white/20'
                    }`}
                  >
                    <span
                      className={`block h-6 w-6 rounded-full bg-white transition-transform ${
                        biometricLockEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {biometricLockEnabled && (
                  <LiquidGlassInput
                    label="Optional 4-Digit Backup Passcode (hashed locally)"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    containerClassName="w-40"
                    className="font-mono tracking-widest"
                  />
                )}

                <p className="text-xs text-[#5A645E] dark:text-[#98A29D] leading-relaxed">
                  Note: Biometric authentication protects app access when opening Pocketwise, and
                  does not automatically encrypt the underlying local storage database.
                </p>
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <div className="h-12 w-12 rounded-2xl bg-[#168049]/12 dark:bg-[#22C55E]/16 text-[#168049] dark:text-[#34D399] flex items-center justify-center mb-4">
                <Check size={24} />
              </div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                Ready to start tracking
              </h2>
              <p className="mt-1.5 text-sm text-[#5A645E] dark:text-[#98A29D]">
                Review your setup before opening your dashboard. Everything can be changed later in
                Settings.
              </p>

              <div className="mt-6 rounded-2xl liquid-glass-subtle p-4 divide-y divide-black/[0.06] dark:divide-white/[0.08] text-sm">
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#5A645E] dark:text-[#98A29D]">Primary currency</span>
                  <span className="font-medium">{currency}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#5A645E] dark:text-[#98A29D]">Starting balance</span>
                  <span className="font-mono tabular-nums font-medium">
                    {startingBalance || '0'} {currency}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#5A645E] dark:text-[#98A29D]">Initial monthly income</span>
                  <span className="font-mono tabular-nums font-medium">
                    {includeInitialIncome && initialIncome
                      ? `${initialIncome} ${currency} (${incomeSourceName || 'Income'})`
                      : 'Skipped (add anytime)'}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#5A645E] dark:text-[#98A29D]">Active categories</span>
                  <span className="font-medium">{selectedCategories.length} selected</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#5A645E] dark:text-[#98A29D]">Biometric lock</span>
                  <span className="font-medium">{biometricLockEnabled ? 'Enabled' : 'Off'}</span>
                </div>
              </div>

              <div className="mt-7 flex flex-col sm:flex-row gap-3">
                <LiquidGlassButton
                  variant="primary"
                  size="lg"
                  disabled={submitting}
                  onClick={handleFinishCustom}
                  className="flex-1"
                >
                  Open My Workspace
                </LiquidGlassButton>
                <LiquidGlassButton
                  variant="glass"
                  size="lg"
                  disabled={submitting}
                  onClick={handleLoadDemo}
                >
                  Load 300 SAR Example Instead
                </LiquidGlassButton>
              </div>
            </div>
          )}

          {error && (
            <p className="mt-4 text-xs font-medium text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}

          {step > 0 && step < 4 && (
            <div className="mt-8 flex items-center justify-between gap-3 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
              <LiquidGlassButton
                variant="ghost"
                icon={<ChevronLeft size={16} />}
                onClick={() => {
                  setError('');
                  setStep((s) => Math.max(0, s - 1));
                }}
              >
                Back
              </LiquidGlassButton>
              <LiquidGlassButton variant="primary" onClick={handleNext}>
                <span className="inline-flex items-center gap-1.5">
                  Continue
                  <ArrowRight size={16} />
                </span>
              </LiquidGlassButton>
            </div>
          )}
        </LiquidGlassCard>
      </main>

      <footer className="max-w-2xl w-full mx-auto text-center pt-6 pb-2">
        <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
          Pocketwise web prototype · Reference architecture for React Native & Expo
        </p>
      </footer>
    </div>
  );
};
