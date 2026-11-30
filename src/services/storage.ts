import { createEmptyState } from '../data/demoData';
import { PocketwiseState } from '../types/finance';

const STORAGE_KEY = 'pocketwise_db_v1';

export function loadState(): PocketwiseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createEmptyState({ onboardingCompleted: false });
    }
    const parsed = JSON.parse(raw) as PocketwiseState;
    if (!parsed || typeof parsed !== 'object' || !parsed.settings || !Array.isArray(parsed.categories)) {
      return createEmptyState({ onboardingCompleted: false });
    }
    return parsed;
  } catch {
    return createEmptyState({ onboardingCompleted: false });
  }
}

export function saveState(state: PocketwiseState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearStoredState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

const PBKDF2_ITERATIONS = 100_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) return false;
  let diff = 0;
  for (let i = 0; i < aHex.length; i++) {
    diff |= aHex.charCodeAt(i) ^ bHex.charCodeAt(i);
  }
  return diff === 0;
}

export function generateSecureWebId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    globalThis.crypto.getRandomValues(bytes);
    return `${prefix}-${bytesToHex(bytes)}`;
  }
  throw new Error('Cryptographically secure random generator is unavailable.');
}

async function deriveWebPbkdf2(pin: string, salt: Uint8Array, iterations: number): Promise<string> {
  if (typeof globalThis.crypto?.subtle === 'undefined') {
    throw new Error('WebCrypto SubtleCrypto is required for secure passcode hashing.');
  }
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

export async function hashPasscode(pin: string): Promise<string> {
  if (typeof globalThis.crypto?.getRandomValues !== 'function') {
    throw new Error('WebCrypto getRandomValues is required.');
  }
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const dkHex = await deriveWebPbkdf2(pin, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${dkHex}`;
}

export async function verifyPasscode(pin: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    return false;
  }
  const iterations = Number(parts[1]);
  const saltHex = parts[2];
  const expectedHex = parts[3];
  if (
    !Number.isInteger(iterations) ||
    iterations < 10_000 ||
    !/^[0-9a-f]{32,}$/i.test(saltHex) ||
    !/^[0-9a-f]{64}$/i.test(expectedHex)
  ) {
    return false;
  }
  const dkHex = await deriveWebPbkdf2(pin, hexToBytes(saltHex), iterations);
  return timingSafeEqualHex(dkHex, expectedHex.toLowerCase());
}

const PIN_THROTTLE_KEY = 'pocketwise_pin_throttle_v1';
const WEB_PIN_FREE_ATTEMPTS = 4;

export interface WebPinThrottleState {
  failedAttempts: number;
  lockoutUntilMs: number | null;
}

export interface WebPinUnlockResult {
  ok: boolean;
  throttled: boolean;
  retryAfterSeconds: number;
  failedAttempts: number;
  message?: string;
}

function computeWebPinCooldownMs(failedAttempts: number): number {
  if (failedAttempts <= WEB_PIN_FREE_ATTEMPTS) return 0;
  const over = failedAttempts - WEB_PIN_FREE_ATTEMPTS;
  if (over === 1) return 30_000;
  if (over === 2) return 60_000;
  if (over === 3) return 300_000;
  return 900_000;
}

export function getWebPinThrottleStatus(nowMs: number = Date.now()): {
  failedAttempts: number;
  retryAfterSeconds: number;
} {
  try {
    const raw = localStorage.getItem(PIN_THROTTLE_KEY);
    if (!raw) return { failedAttempts: 0, retryAfterSeconds: 0 };
    const parsed = JSON.parse(raw) as Partial<WebPinThrottleState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' &&
      Number.isInteger(parsed.failedAttempts) &&
      parsed.failedAttempts >= 0
        ? parsed.failedAttempts
        : 0;
    const lockoutUntilMs =
      typeof parsed.lockoutUntilMs === 'number' &&
      Number.isFinite(parsed.lockoutUntilMs) &&
      parsed.lockoutUntilMs > nowMs
        ? parsed.lockoutUntilMs
        : null;
    return {
      failedAttempts,
      retryAfterSeconds: lockoutUntilMs ? Math.ceil((lockoutUntilMs - nowMs) / 1000) : 0,
    };
  } catch {
    return { failedAttempts: 0, retryAfterSeconds: 0 };
  }
}

export function clearWebPinThrottle(): void {
  try {
    localStorage.removeItem(PIN_THROTTLE_KEY);
  } catch {
    // Ignore
  }
}

export async function verifyPasscodeWithThrottle(
  pin: string,
  stored: string,
  nowMs: number = Date.now()
): Promise<WebPinUnlockResult> {
  const status = getWebPinThrottleStatus(nowMs);
  if (status.retryAfterSeconds > 0) {
    return {
      ok: false,
      throttled: true,
      retryAfterSeconds: status.retryAfterSeconds,
      failedAttempts: status.failedAttempts,
      message: `Too many incorrect attempts. Try again in ${status.retryAfterSeconds}s.`,
    };
  }

  const ok = await verifyPasscode(pin, stored);
  if (ok) {
    clearWebPinThrottle();
    return {
      ok: true,
      throttled: false,
      retryAfterSeconds: 0,
      failedAttempts: 0,
    };
  }

  const nextAttempts = status.failedAttempts + 1;
  const cooldownMs = computeWebPinCooldownMs(nextAttempts);
  const nextState: WebPinThrottleState = {
    failedAttempts: nextAttempts,
    lockoutUntilMs: cooldownMs > 0 ? nowMs + cooldownMs : null,
  };
  try {
    localStorage.setItem(PIN_THROTTLE_KEY, JSON.stringify(nextState));
  } catch {
    // Ignore storage quota issues
  }

  const retryAfterSeconds = cooldownMs > 0 ? Math.ceil(cooldownMs / 1000) : 0;
  const remaining = Math.max(0, WEB_PIN_FREE_ATTEMPTS - nextAttempts);
  return {
    ok: false,
    throttled: retryAfterSeconds > 0,
    retryAfterSeconds,
    failedAttempts: nextAttempts,
    message:
      retryAfterSeconds > 0
        ? `Too many incorrect attempts. Locked for ${retryAfterSeconds}s.`
        : remaining <= 2
          ? `Incorrect passcode (${remaining} attempt${remaining === 1 ? '' : 's'} before cooldown).`
          : 'Incorrect passcode. Try again or use biometric unlock.',
  };
}

