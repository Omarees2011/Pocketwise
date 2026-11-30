import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

export const PIN_KDF_ALGORITHM = 'pbkdf2_sha256';
export const PIN_KDF_ITERATIONS = 100_000;
export const PIN_SALT_BYTES = 16;
export const PIN_DK_LEN = 32;

export function validatePinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

/**
 * Generates cryptographically secure random bytes using an injected CSPRNG
 * (e.g. expo-crypto's getRandomBytes) or WebCrypto getRandomValues.
 * Never falls back to Math.random().
 */
export function generateSecureSaltHex(
  getRandomBytesFn?: (byteCount: number) => Uint8Array
): string {
  let bytes: Uint8Array;
  if (typeof getRandomBytesFn === 'function') {
    bytes = getRandomBytesFn(PIN_SALT_BYTES);
  } else if (typeof globalThis.crypto?.getRandomValues === 'function') {
    bytes = new Uint8Array(PIN_SALT_BYTES);
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Cryptographically secure random generator is unavailable.');
  }

  if (bytes.length < PIN_SALT_BYTES) {
    throw new Error('Insufficient entropy generated for PIN salt.');
  }
  return bytesToHex(bytes);
}

export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function derivePinVerifierAsync(
  pin: string,
  saltHex: string,
  iterations: number = PIN_KDF_ITERATIONS
): Promise<string> {
  if (!validatePinFormat(pin)) {
    throw new Error('Passcode must be 4 to 6 digits.');
  }
  if (!/^[0-9a-f]+$/i.test(saltHex) || saltHex.length < PIN_SALT_BYTES * 2) {
    throw new Error('Invalid salt encoding.');
  }
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 1_000_000) {
    throw new Error('Invalid KDF iteration count.');
  }

  const dk = await pbkdf2Async(sha256, utf8ToBytes(pin), hexToBytes(saltHex), {
    c: iterations,
    dkLen: PIN_DK_LEN,
  });

  return `${PIN_KDF_ALGORITHM}$${iterations}$${saltHex.toLowerCase()}$${bytesToHex(dk)}`;
}

export async function verifyPinVerifierAsync(
  pin: string,
  storedVerifier: string
): Promise<boolean> {
  if (!validatePinFormat(pin) || typeof storedVerifier !== 'string') {
    return false;
  }

  const parts = storedVerifier.split('$');
  if (parts.length !== 4) return false;

  const [alg, iterStr, saltHex, expectedHex] = parts;
  if (alg !== PIN_KDF_ALGORITHM) return false;

  const iterations = Number(iterStr);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 1_000_000) {
    return false;
  }
  if (!/^[0-9a-f]+$/i.test(saltHex) || saltHex.length < PIN_SALT_BYTES * 2) {
    return false;
  }
  if (!/^[0-9a-f]+$/i.test(expectedHex) || expectedHex.length !== PIN_DK_LEN * 2) {
    return false;
  }

  const derived = await pbkdf2Async(sha256, utf8ToBytes(pin), hexToBytes(saltHex), {
    c: iterations,
    dkLen: PIN_DK_LEN,
  });
  const expected = hexToBytes(expectedHex);
  return timingSafeEqualBytes(derived, expected);
}

export interface PinThrottleState {
  failedAttempts: number;
  lockoutUntilMs: number | null;
}

export const PIN_FREE_ATTEMPTS = 4;

/**
 * Progressive cooldown schedule after 4 free failed attempts:
 * 5th failure -> 30s, 6th -> 60s, 7th -> 5m, 8th+ -> 15m cap.
 */
export function computePinCooldownMs(failedAttempts: number): number {
  if (failedAttempts <= PIN_FREE_ATTEMPTS) return 0;
  const over = failedAttempts - PIN_FREE_ATTEMPTS;
  if (over === 1) return 30_000;
  if (over === 2) return 60_000;
  if (over === 3) return 300_000;
  return 900_000;
}

export function resetPinThrottleState(): PinThrottleState {
  return { failedAttempts: 0, lockoutUntilMs: null };
}

export function parsePinThrottleState(raw: string | null | undefined): PinThrottleState {
  if (!raw) return resetPinThrottleState();
  try {
    const parsed = JSON.parse(raw) as Partial<PinThrottleState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' &&
      Number.isInteger(parsed.failedAttempts) &&
      parsed.failedAttempts >= 0 &&
      parsed.failedAttempts <= 10_000
        ? parsed.failedAttempts
        : 0;
    const lockoutUntilMs =
      typeof parsed.lockoutUntilMs === 'number' &&
      Number.isFinite(parsed.lockoutUntilMs) &&
      parsed.lockoutUntilMs > 0
        ? parsed.lockoutUntilMs
        : null;
    return { failedAttempts, lockoutUntilMs };
  } catch {
    return resetPinThrottleState();
  }
}

export function getPinLockoutRemainingSeconds(
  state: PinThrottleState,
  nowMs: number = Date.now()
): number {
  if (!state.lockoutUntilMs || nowMs >= state.lockoutUntilMs) return 0;
  return Math.ceil((state.lockoutUntilMs - nowMs) / 1000);
}

export function recordFailedPinAttempt(
  prev: PinThrottleState,
  nowMs: number = Date.now()
): PinThrottleState {
  const nextAttempts = prev.failedAttempts + 1;
  const cooldownMs = computePinCooldownMs(nextAttempts);
  return {
    failedAttempts: nextAttempts,
    lockoutUntilMs: cooldownMs > 0 ? nowMs + cooldownMs : null,
  };
}

