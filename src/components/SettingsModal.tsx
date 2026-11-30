import React, { useState } from 'react';
import {
  Bell,
  CalendarClock,
  Download,
  EyeOff,
  Fingerprint,
  Layers,
  Lock,
  Moon,
  RotateCcw,
  Shield,
  Sun,
  Trash2,
} from 'lucide-react';
import { usePocketwise } from '../context/PocketwiseContext';
import { buildTransactionsCsv } from '../services/calculations';
import { CurrencyCode, ThemePreference } from '../types/finance';
import { CURRENCY_META } from '../utils/money';
import { ConfirmDialog } from './ConfirmDialog';
import { LiquidGlassButton, LiquidGlassInput, LiquidGlassSheet } from './glass';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose }) => {
  const {
    state,
    updateSettings,
    setBiometricLock,
    lockApp,
    simulateNextMonthRollover,
    resetDemoData,
    eraseAllData,
    pushToast,
  } = usePocketwise();

  const [pinInput, setPinInput] = useState('');
  const [confirmAction, setConfirmAction] = useState<'reset_demo' | 'erase_all' | null>(null);

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    downloadFile(
      JSON.stringify(state, null, 2),
      `pocketwise-backup-${state.settings.activeMonth}.json`,
      'application/json'
    );
    pushToast('JSON backup exported');
  };

  const handleExportCsv = () => {
    const csv = buildTransactionsCsv(state, state.transactions);
    downloadFile(csv, `pocketwise-transactions-${state.settings.activeMonth}.csv`, 'text/csv');
    pushToast('CSV exported');
  };

  const handleEnableBiometric = async (nextEnabled: boolean) => {
    if (nextEnabled && pinInput && !/^\d{4}$/.test(pinInput)) {
      pushToast('Optional passcode must be 4 digits', 'error');
      return;
    }
    await setBiometricLock(nextEnabled, pinInput || undefined);
    setPinInput('');
  };

  return (
    <>
      <LiquidGlassSheet
        open={open}
        onClose={onClose}
        maxWidthClass="max-w-xl"
        title="Settings & Privacy"
        subtitle="Preferences, notifications, local data, and security"
      >
        <div className="space-y-6">
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-[#5A645E] dark:text-[#98A29D]">
              Appearance & Currency
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'system', label: 'System', icon: Layers },
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                ] as { id: ThemePreference; label: string; icon: React.ComponentType<{ size?: number }> }[]
              ).map((t) => {
                const Icon = t.icon;
                const active = state.settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateSettings({ theme: t.id })}
                    className={`min-h-[44px] px-3 rounded-2xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#111413] text-white border-[#111413] dark:bg-[#F4F6F5] dark:text-[#111413] dark:border-[#F4F6F5]'
                        : 'liquid-glass-input'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between rounded-2xl liquid-glass-subtle px-4 py-3">
              <span className="text-sm font-medium">Primary Currency</span>
              <select
                value={state.settings.currency}
                onChange={(e) => updateSettings({ currency: e.target.value as CurrencyCode })}
                className="min-h-[40px] px-3 rounded-xl liquid-glass-input text-sm font-medium"
              >
                {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((c) => (
                  <option key={c} value={c}>
                    {c} — {CURRENCY_META[c].name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-[#5A645E] dark:text-[#98A29D]">
              Privacy & Security
            </h3>
            <div className="rounded-2xl liquid-glass-subtle divide-y divide-black/[0.06] dark:divide-white/[0.08] px-4">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <EyeOff size={17} className="text-[#5A645E] dark:text-[#98A29D]" />
                  <div>
                    <p className="text-sm font-medium">Hide Sensitive Balances</p>
                    <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
                      Mask balance numbers across screens.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.settings.hideBalances}
                  onClick={() => updateSettings({ hideBalances: !state.settings.hideBalances })}
                  className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors cursor-pointer ${
                    state.settings.hideBalances
                      ? 'bg-[#168049] dark:bg-[#22C55E]'
                      : 'bg-black/15 dark:bg-white/20'
                  }`}
                >
                  <span
                    className={`block h-6 w-6 rounded-full bg-white transition-transform ${
                      state.settings.hideBalances ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Shield size={17} className="text-[#5A645E] dark:text-[#98A29D]" />
                  <div>
                    <p className="text-sm font-medium">AI Cloud Insights</p>
                    <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
                      When off, AI Assistant runs strictly on local device data.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.settings.aiDataSharingEnabled}
                  onClick={() =>
                    updateSettings({ aiDataSharingEnabled: !state.settings.aiDataSharingEnabled })
                  }
                  className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors cursor-pointer ${
                    state.settings.aiDataSharingEnabled
                      ? 'bg-[#168049] dark:bg-[#22C55E]'
                      : 'bg-black/15 dark:bg-white/20'
                  }`}
                >
                  <span
                    className={`block h-6 w-6 rounded-full bg-white transition-transform ${
                      state.settings.aiDataSharingEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="py-3.5 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Fingerprint size={17} className="text-[#168049] dark:text-[#34D399]" />
                    <div>
                      <p className="text-sm font-medium">Biometric App Lock</p>
                      <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
                        Require Face ID / Touch ID or passcode to open.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.biometricLockEnabled}
                    onClick={() =>
                      void handleEnableBiometric(!state.settings.biometricLockEnabled)
                    }
                    className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors cursor-pointer ${
                      state.settings.biometricLockEnabled
                        ? 'bg-[#168049] dark:bg-[#22C55E]'
                        : 'bg-black/15 dark:bg-white/20'
                    }`}
                  >
                    <span
                      className={`block h-6 w-6 rounded-full bg-white transition-transform ${
                        state.settings.biometricLockEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {!state.settings.biometricLockEnabled && (
                  <LiquidGlassInput
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="Optional 4-digit PIN"
                    className="!min-h-[40px] text-xs font-mono"
                  />
                )}

                {state.settings.biometricLockEnabled && (
                  <LiquidGlassButton
                    variant="glass"
                    size="sm"
                    icon={<Lock size={14} />}
                    onClick={() => {
                      onClose();
                      lockApp();
                    }}
                  >
                    Lock App Now
                  </LiquidGlassButton>
                )}

                <p className="text-xs text-[#5A645E] dark:text-[#98A29D] leading-relaxed">
                  Security note: Biometric authentication protects app access on your device, and
                  does not automatically encrypt the local storage or SQLite database.
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-[#5A645E] dark:text-[#98A29D]">
              Notification Preferences
            </h3>
            <div className="rounded-2xl liquid-glass-subtle divide-y divide-black/[0.06] dark:divide-white/[0.08] px-4">
              {(
                [
                  { key: 'budgetThresholds', label: 'Budget threshold alerts' },
                  { key: 'recurringReminders', label: 'Recurring transaction reminders' },
                  { key: 'weeklyReports', label: 'Weekly spending reports' },
                  { key: 'savingsMilestones', label: 'Savings goal milestones' },
                  { key: 'monthlySummaries', label: 'Monthly rollover summaries' },
                ] as const
              ).map((item) => (
                <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <Bell size={15} className="text-[#5A645E] dark:text-[#98A29D]" />
                    <span className="text-sm">{item.label}</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.notifications[item.key]}
                    onClick={() =>
                      updateSettings({
                        notifications: {
                          ...state.settings.notifications,
                          [item.key]: !state.settings.notifications[item.key],
                        },
                      })
                    }
                    className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors cursor-pointer ${
                      state.settings.notifications[item.key]
                        ? 'bg-[#168049] dark:bg-[#22C55E]'
                        : 'bg-black/15 dark:bg-white/20'
                    }`}
                  >
                    <span
                      className={`block h-6 w-6 rounded-full bg-white transition-transform ${
                        state.settings.notifications[item.key] ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-[#5A645E] dark:text-[#98A29D]">
              Data & Monthly Rollover
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <LiquidGlassButton variant="glass" size="md" icon={<Download size={15} />} onClick={handleExportCsv}>
                Export CSV
              </LiquidGlassButton>
              <LiquidGlassButton variant="glass" size="md" icon={<Download size={15} />} onClick={handleExportJson}>
                Export JSON Backup
              </LiquidGlassButton>
              <LiquidGlassButton variant="glass" size="md" icon={<CalendarClock size={15} />} onClick={simulateNextMonthRollover}>
                Run Next Month Rollover
              </LiquidGlassButton>
              <LiquidGlassButton variant="glass" size="md" icon={<RotateCcw size={15} />} onClick={() => setConfirmAction('reset_demo')}>
                Reset 300 SAR Demo Data
              </LiquidGlassButton>
            </div>

            <button
              type="button"
              onClick={() => setConfirmAction('erase_all')}
              className="w-full min-h-[44px] px-4 rounded-2xl bg-red-500/10 hover:bg-red-500/15 text-red-600 dark:text-red-400 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 size={15} />
              Delete All Local Data & Restart Onboarding
            </button>
          </section>
        </div>
      </LiquidGlassSheet>

      <ConfirmDialog
        open={confirmAction === 'reset_demo'}
        title="Reset to 300 SAR Example Demo?"
        description="This replaces your current transactions and budgets with the reconciled 300 SAR example demo account."
        confirmLabel="Reset Demo Data"
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          resetDemoData();
          setConfirmAction(null);
          onClose();
        }}
      />

      <ConfirmDialog
        open={confirmAction === 'erase_all'}
        title="Erase All Pocketwise Data?"
        description="This permanently deletes all local transactions, budgets, goals, and settings from this device."
        confirmLabel="Erase Everything"
        destructive
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          eraseAllData();
          setConfirmAction(null);
          onClose();
        }}
      />
    </>
  );
};
