import React, { useEffect, useState } from 'react';
import { Fingerprint, Lock, Wallet } from 'lucide-react';
import { usePocketwise } from '../context/PocketwiseContext';
import { getWebPinThrottleStatus } from '../services/storage';
import { LiquidGlassButton, LiquidGlassCard, LiquidGlassInput } from './glass';

function formatCooldown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export const BiometricLockScreen: React.FC = () => {
  const { state, unlockApp, eraseAllData } = usePocketwise();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(() => getWebPinThrottleStatus().retryAfterSeconds);
  const [confirmReset, setConfirmReset] = useState(false);

  const hasPin = Boolean(state.settings.passcodeHash);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleBiometric = async () => {
    setError('');
    await unlockApp();
    setCooldownSeconds(0);
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownSeconds > 0) return;
    setError('');
    const res = await unlockApp(pin);
    if (!res.ok) {
      if (res.retryAfterSeconds > 0) {
        setCooldownSeconds(res.retryAfterSeconds);
      }
      setError(res.message ?? 'Incorrect passcode. Try again or use biometric unlock.');
      setPin('');
    } else {
      setCooldownSeconds(0);
    }
  };

  const displayedError =
    cooldownSeconds > 0
      ? `Too many incorrect attempts. Try again in ${formatCooldown(cooldownSeconds)}.`
      : error;

  return (
    <div className="min-h-screen liquid-ambient-bg text-[#111413] dark:text-[#F4F6F5] flex items-center justify-center p-4">
      <LiquidGlassCard variant="hero" reflection className="w-full max-w-sm p-8 text-center">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-[#168049]/12 dark:bg-[#22C55E]/16 text-[#168049] dark:text-[#34D399] flex items-center justify-center">
          <Lock size={22} />
        </div>

        <div className="mt-4 flex items-center justify-center gap-2">
          <Wallet size={16} className="text-[#5A645E] dark:text-[#98A29D]" />
          <span className="text-sm font-semibold">Pocketwise Locked</span>
        </div>

        <p className="mt-2 text-xs text-[#5A645E] dark:text-[#98A29D] leading-relaxed">
          Authenticate to view balances and transactions. App lock protects UI access with
          persistent failed-attempt throttling and does not encrypt browser localStorage.
        </p>

        <LiquidGlassButton
          variant="primary"
          size="lg"
          fullWidth
          icon={<Fingerprint size={18} />}
          onClick={handleBiometric}
          className="mt-6"
        >
          Unlock with Face ID / Touch ID
        </LiquidGlassButton>

        {hasPin && (
          <form onSubmit={handlePinSubmit} className="mt-5 pt-5 border-t border-black/[0.06] dark:border-white/[0.08]">
            <label className="block text-xs text-[#5A645E] dark:text-[#98A29D] mb-2">
              Or enter 4-digit passcode
            </label>
            <div className="flex gap-2">
              <LiquidGlassInput
                type="password"
                inputMode="numeric"
                maxLength={4}
                disabled={cooldownSeconds > 0}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder={cooldownSeconds > 0 ? `Wait ${formatCooldown(cooldownSeconds)}` : '••••'}
                containerClassName="flex-1"
                className="text-center font-mono tracking-widest"
              />
              <LiquidGlassButton type="submit" variant="glass" size="md" disabled={cooldownSeconds > 0}>
                {cooldownSeconds > 0 ? formatCooldown(cooldownSeconds) : 'Unlock'}
              </LiquidGlassButton>
            </div>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="mt-3 text-xs text-[#5A645E] dark:text-[#98A29D] underline cursor-pointer"
              >
                Forgot passcode? Reset workspace
              </button>
            ) : (
              <div className="mt-3 rounded-xl bg-red-500/10 p-3 text-xs space-y-2">
                <p className="text-red-700 dark:text-red-300 font-medium">
                  Erase all local workspace data and remove the passcode?
                </p>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={eraseAllData}
                    className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                  >
                    Erase & Reset
                  </button>
                </div>
              </div>
            )}
          </form>
        )}

        {displayedError && (
          <p className="mt-3 text-xs text-red-600 dark:text-red-400" role="alert">
            {displayedError}
          </p>
        )}
      </LiquidGlassCard>
    </div>
  );
};

