import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import {
  derivePinVerifierAsync,
  generateSecureSaltHex,
  getPinLockoutRemainingSeconds,
  parsePinThrottleState,
  PIN_FREE_ATTEMPTS,
  PinThrottleState,
  recordFailedPinAttempt,
  validatePinFormat,
  verifyPinVerifierAsync,
} from './pinCrypto';

const KEYCHAIN_PIN_VERIFIER_KEY = 'pocketwise_keychain_pin_verifier_v2';
const KEYCHAIN_PIN_THROTTLE_KEY = 'pocketwise_keychain_pin_throttle_v1';
const LEGACY_PIN_VERIFIER_KEY_V1 = 'pocketwise_keychain_pin_verifier_v1';
const LEGACY_SALT_KEY_V1 = 'pocketwise_keychain_pin_salt_v1';

const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export interface PinVerificationResult {
  ok: boolean;
  throttled: boolean;
  retryAfterSeconds: number;
  failedAttempts: number;
  remainingBeforeCooldown: number;
  message?: string;
}

export function generateSecureId(prefix: string): string {
  const uuid = Crypto.randomUUID();
  return `${prefix}-${uuid}`;
}

export interface BiometricCapabilities {
  available: boolean;
  devicePasscodeAvailable: boolean;
  label: string;
}

export async function getBiometricCapabilities(): Promise<BiometricCapabilities> {
  try {
    const [hasHardware, isEnrolled, enrolledLevel, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);

    const devicePasscodeAvailable =
      enrolledLevel !== LocalAuthentication.SecurityLevel.NONE;

    if (!hasHardware || !isEnrolled) {
      return {
        available: false,
        devicePasscodeAvailable,
        label: 'Device Passcode',
      };
    }

    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      return { available: true, devicePasscodeAvailable, label: 'Face ID' };
    }
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      return { available: true, devicePasscodeAvailable, label: 'Touch ID' };
    }
    return { available: true, devicePasscodeAvailable, label: 'Biometrics' };
  } catch {
    return {
      available: false,
      devicePasscodeAvailable: false,
      label: 'Biometrics',
    };
  }
}

export async function getPinThrottleStatus(): Promise<{
  failedAttempts: number;
  retryAfterSeconds: number;
}> {
  try {
    const raw = await SecureStore.getItemAsync(
      KEYCHAIN_PIN_THROTTLE_KEY,
      SECURE_STORE_OPTIONS
    );
    const parsed = parsePinThrottleState(raw);
    return {
      failedAttempts: parsed.failedAttempts,
      retryAfterSeconds: getPinLockoutRemainingSeconds(parsed),
    };
  } catch {
    return { failedAttempts: 0, retryAfterSeconds: 0 };
  }
}

async function savePinThrottleState(state: PinThrottleState): Promise<void> {
  try {
    await SecureStore.setItemAsync(
      KEYCHAIN_PIN_THROTTLE_KEY,
      JSON.stringify(state),
      SECURE_STORE_OPTIONS
    );
  } catch {
    // Best-effort persistence in Keychain
  }
}

export async function clearPinThrottle(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(KEYCHAIN_PIN_THROTTLE_KEY, SECURE_STORE_OPTIONS);
  } catch {
    // Ignore cleanup errors
  }
}

export async function authenticateWithBiometrics(): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const cap = await getBiometricCapabilities();
    if (!cap.available && !cap.devicePasscodeAvailable) {
      return {
        success: false,
        error: 'Face ID / Touch ID and iOS Device Passcode are not configured on this device.',
      };
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Pocketwise',
      cancelLabel: 'Use Pocketwise PIN',
      disableDeviceFallback: false,
    });
    if (result.success) {
      await clearPinThrottle();
      return { success: true };
    }

    if (
      result.error === 'user_cancel' ||
      result.error === 'app_cancel' ||
      result.error === 'system_cancel'
    ) {
      return { success: false, error: 'Authentication cancelled.' };
    }
    if (result.error === 'lockout') {
      return {
        success: false,
        error: 'Too many failed biometric attempts. Use your Pocketwise PIN or Device Passcode.',
      };
    }
    return {
      success: false,
      error: 'Biometric verification did not succeed. Try again or enter your PIN.',
    };
  } catch {
    return { success: false, error: 'Unable to start device authentication prompt.' };
  }
}

export async function saveKeychainPin(pin: string): Promise<void> {
  if (!validatePinFormat(pin)) {
    throw new Error('Passcode must be 4 to 6 digits.');
  }
  const saltHex = generateSecureSaltHex((n) => Crypto.getRandomBytes(n));
  const verifier = await derivePinVerifierAsync(pin, saltHex);
  await SecureStore.setItemAsync(KEYCHAIN_PIN_VERIFIER_KEY, verifier, SECURE_STORE_OPTIONS);
  await clearPinThrottle();
  // Remove any legacy v1 entries if present
  await Promise.allSettled([
    SecureStore.deleteItemAsync(LEGACY_PIN_VERIFIER_KEY_V1, SECURE_STORE_OPTIONS),
    SecureStore.deleteItemAsync(LEGACY_SALT_KEY_V1, SECURE_STORE_OPTIONS),
  ]);
}

export async function verifyKeychainPin(pin: string): Promise<PinVerificationResult> {
  try {
    const now = Date.now();
    const rawThrottle = await SecureStore.getItemAsync(
      KEYCHAIN_PIN_THROTTLE_KEY,
      SECURE_STORE_OPTIONS
    );
    const throttleState = parsePinThrottleState(rawThrottle);
    const activeCooldown = getPinLockoutRemainingSeconds(throttleState, now);

    if (activeCooldown > 0) {
      return {
        ok: false,
        throttled: true,
        retryAfterSeconds: activeCooldown,
        failedAttempts: throttleState.failedAttempts,
        remainingBeforeCooldown: 0,
        message: `Too many incorrect attempts. Try again in ${activeCooldown}s.`,
      };
    }

    const stored = await SecureStore.getItemAsync(
      KEYCHAIN_PIN_VERIFIER_KEY,
      SECURE_STORE_OPTIONS
    );
    if (!stored) {
      return {
        ok: false,
        throttled: false,
        retryAfterSeconds: 0,
        failedAttempts: throttleState.failedAttempts,
        remainingBeforeCooldown: Math.max(0, PIN_FREE_ATTEMPTS - throttleState.failedAttempts),
        message: 'Keychain passcode is not available on this device.',
      };
    }

    const ok = await verifyPinVerifierAsync(pin, stored);
    if (ok) {
      await clearPinThrottle();
      return {
        ok: true,
        throttled: false,
        retryAfterSeconds: 0,
        failedAttempts: 0,
        remainingBeforeCooldown: PIN_FREE_ATTEMPTS,
      };
    }

    const nextThrottle = recordFailedPinAttempt(throttleState, now);
    await savePinThrottleState(nextThrottle);
    const retryAfterSeconds = getPinLockoutRemainingSeconds(nextThrottle, now);
    const remainingBeforeCooldown = Math.max(0, PIN_FREE_ATTEMPTS - nextThrottle.failedAttempts);

    return {
      ok: false,
      throttled: retryAfterSeconds > 0,
      retryAfterSeconds,
      failedAttempts: nextThrottle.failedAttempts,
      remainingBeforeCooldown,
      message:
        retryAfterSeconds > 0
          ? `Too many incorrect attempts. Locked for ${retryAfterSeconds}s.`
          : remainingBeforeCooldown <= 2
            ? `Incorrect passcode (${remainingBeforeCooldown} attempt${remainingBeforeCooldown === 1 ? '' : 's'} before cooldown).`
            : 'Incorrect passcode. Try again.',
    };
  } catch {
    return {
      ok: false,
      throttled: false,
      retryAfterSeconds: 0,
      failedAttempts: 0,
      remainingBeforeCooldown: PIN_FREE_ATTEMPTS,
      message: 'Unable to verify passcode.',
    };
  }
}

export async function hasKeychainPin(): Promise<boolean> {
  try {
    const stored = await SecureStore.getItemAsync(
      KEYCHAIN_PIN_VERIFIER_KEY,
      SECURE_STORE_OPTIONS
    );
    return Boolean(stored);
  } catch {
    return false;
  }
}

export async function clearKeychainPin(): Promise<void> {
  await Promise.allSettled([
    SecureStore.deleteItemAsync(KEYCHAIN_PIN_VERIFIER_KEY, SECURE_STORE_OPTIONS),
    SecureStore.deleteItemAsync(KEYCHAIN_PIN_THROTTLE_KEY, SECURE_STORE_OPTIONS),
    SecureStore.deleteItemAsync(LEGACY_PIN_VERIFIER_KEY_V1, SECURE_STORE_OPTIONS),
    SecureStore.deleteItemAsync(LEGACY_SALT_KEY_V1, SECURE_STORE_OPTIONS),
  ]);
}

