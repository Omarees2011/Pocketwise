import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Fingerprint, KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react-native';
import { usePocketwise } from '../context/PocketwiseContext';
import { getBiometricCapabilities, getPinThrottleStatus } from '../services/security';
import { usePocketwiseTheme } from '../theme/colors';
import {
  LiquidGlassBackdrop,
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassInput,
} from './glass';

function formatCooldown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export const BiometricLockView: React.FC = () => {
  const {
    state,
    unlockWithBiometrics,
    unlockWithPin,
    configureSecurityLock,
    eraseAllData,
  } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [biometricLabel, setBiometricLabel] = useState('Face ID');
  const [canUseDeviceAuth, setCanUseDeviceAuth] = useState(false);
  const [capsLoaded, setCapsLoaded] = useState(false);
  const autoPromptedRef = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const [cap, throttle] = await Promise.all([
        getBiometricCapabilities(),
        getPinThrottleStatus(),
      ]);
      if (!active) return;

      const deviceAuthReady = cap.available || cap.devicePasscodeAvailable;
      setCanUseDeviceAuth(deviceAuthReady);
      setBiometricLabel(cap.label);
      if (throttle.retryAfterSeconds > 0) {
        setCooldownSeconds(throttle.retryAfterSeconds);
      }
      setCapsLoaded(true);

      if (deviceAuthReady && !autoPromptedRef.current) {
        autoPromptedRef.current = true;
        const res = await unlockWithBiometrics();
        if (!res.success && res.error && active) {
          setError(res.error);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [unlockWithBiometrics]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleBiometric = async () => {
    setError(null);
    const res = await unlockWithBiometrics();
    if (res.success) {
      setCooldownSeconds(0);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (res.error) {
      setError(res.error);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  };

  const handlePinUnlock = async () => {
    if (cooldownSeconds > 0) return;
    setError(null);
    if (!/^\d{4,6}$/.test(pin)) {
      setError('Enter your 4 to 6 digit Pocketwise passcode.');
      return;
    }
    const res = await unlockWithPin(pin);
    if (res.ok) {
      setPin('');
      setCooldownSeconds(0);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setPin('');
      if (res.retryAfterSeconds > 0) {
        setCooldownSeconds(res.retryAfterSeconds);
      }
      setError(res.message ?? 'Incorrect passcode. Try again.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleForgotPinRecovery = () => {
    const recoveryHint = canUseDeviceAuth
      ? `If you remember your ${biometricLabel} or iOS Device Passcode, tap "Unlock with ${biometricLabel}" above to regain access without erasing data.\n\nOtherwise, resetting Pocketwise will permanently erase your local SQLite records and Keychain passcode.`
      : 'Resetting Pocketwise is the only recovery path when no device authentication is enrolled. It will permanently erase all local SQLite records, receipts, and Keychain passcode so you can start fresh.';

    Alert.alert('Forgot Pocketwise Passcode?', recoveryHint, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Erase All Local Data',
        style: 'destructive',
        onPress: () => {
          Alert.alert(
            'Confirm Permanent Reset',
            'This cannot be undone. Erase all local financial records and remove the passcode?',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Erase & Reset',
                style: 'destructive',
                onPress: () => {
                  void eraseAllData();
                },
              },
            ]
          );
        },
      },
    ]);
  };

  const noAuthMechanismAvailable =
    capsLoaded && !canUseDeviceAuth && !state.settings.hasPinConfigured;

  const displayedError =
    cooldownSeconds > 0
      ? `Too many incorrect attempts. Try again in ${formatCooldown(cooldownSeconds)}.${
          canUseDeviceAuth ? ` You can still unlock immediately with ${biometricLabel}.` : ''
        }`
      : error;

  return (
    <LiquidGlassBackdrop palette={palette}>
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.inner}
        >
          <LiquidGlassCard
            palette={palette}
            variant="hero"
            reflection
            style={styles.card}
            contentStyle={styles.cardContent}
          >
            <View style={[styles.iconCircle, { backgroundColor: palette.accentSoft }]}>
              <Lock size={28} color={palette.accent} />
            </View>
            <Text style={[styles.title, { color: palette.text }]}>Pocketwise Locked</Text>
            <Text style={[styles.subtitle, { color: palette.textMuted }]}>
              {canUseDeviceAuth
                ? `Authenticate with ${biometricLabel} or your Keychain passcode to view balances and activity.`
                : state.settings.hasPinConfigured
                  ? 'Enter your Keychain passcode to view balances and activity.'
                  : 'Device authentication and Keychain passcode are unavailable on this device.'}
            </Text>

            {canUseDeviceAuth ? (
              <LiquidGlassButton
                palette={palette}
                variant="primary"
                size="lg"
                label={`Unlock with ${biometricLabel}`}
                icon={<Fingerprint size={18} color={palette.accentText} />}
                onPress={handleBiometric}
                style={styles.fullWidth}
              />
            ) : null}

            {state.settings.hasPinConfigured ? (
              <View style={styles.pinBlock}>
                <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>
                  {canUseDeviceAuth ? 'Or enter Keychain passcode' : 'Keychain passcode'}
                </Text>
                <View style={styles.pinRow}>
                  <LiquidGlassInput
                    palette={palette}
                    value={pin}
                    onChangeText={(val) => {
                      setPin(val.replace(/\D/g, '').slice(0, 6));
                      setError(null);
                    }}
                    keyboardType="number-pad"
                    secureTextEntry
                    editable={cooldownSeconds <= 0}
                    placeholder={
                      cooldownSeconds > 0
                        ? `Wait ${formatCooldown(cooldownSeconds)}`
                        : '4-6 digit PIN'
                    }
                    maxLength={6}
                    containerStyle={styles.flex}
                    inputStyle={styles.pinInputText}
                    onSubmitEditing={handlePinUnlock}
                  />
                  <LiquidGlassButton
                    palette={palette}
                    variant="glass"
                    size="md"
                    label={cooldownSeconds > 0 ? formatCooldown(cooldownSeconds) : 'Unlock'}
                    disabled={cooldownSeconds > 0}
                    icon={<KeyRound size={16} color={palette.text} />}
                    onPress={handlePinUnlock}
                  />
                </View>

                <Pressable
                  onPress={handleForgotPinRecovery}
                  style={styles.recoveryBtn}
                  accessibilityRole="button"
                >
                  <Text style={[styles.recoveryText, { color: palette.textMuted }]}>
                    Forgot passcode? Erase & reset local data
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {noAuthMechanismAvailable ? (
              <View style={styles.pinBlock}>
                <LiquidGlassButton
                  palette={palette}
                  variant="primary"
                  size="lg"
                  label="Reset Unavailable Lock & Continue"
                  icon={<ShieldAlert size={17} color={palette.accentText} />}
                  onPress={() => void configureSecurityLock(false)}
                />
              </View>
            ) : null}

            {displayedError ? (
              <View style={[styles.errorBox, { backgroundColor: palette.dangerSoft }]}>
                <Text style={[styles.errorText, { color: palette.danger }]}>
                  {displayedError}
                </Text>
              </View>
            ) : null}

            <View style={styles.disclosureRow}>
              <ShieldCheck size={14} color={palette.textMuted} />
              <Text style={[styles.disclosureText, { color: palette.textMuted }]}>
                App lock protects access via iOS Face ID / Touch ID and PBKDF2-HMAC-SHA256 Keychain storage with persistent failed-attempt throttling. It does not encrypt the local SQLite database file itself.
              </Text>
            </View>
          </LiquidGlassCard>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LiquidGlassBackdrop>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  inner: {
    width: '100%',
    alignItems: 'center',
  },
  flex: {
    flex: 1,
  },
  fullWidth: {
    width: '100%',
    marginTop: 4,
  },
  card: {
    width: '100%',
    maxWidth: 420,
  },
  cardContent: {
    padding: 24,
    alignItems: 'center',
    gap: 14,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  pinBlock: {
    width: '100%',
    gap: 8,
    marginTop: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  pinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pinInputText: {
    letterSpacing: 3,
    fontVariant: ['tabular-nums'],
  },
  errorBox: {
    width: '100%',
    borderRadius: 12,
    padding: 10,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  disclosureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 4,
  },
  disclosureText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
  },
  recoveryBtn: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginTop: 2,
  },
  recoveryText: {
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});

