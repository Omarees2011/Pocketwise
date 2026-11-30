import { CurrencyCode, RecurringInterval } from '../types/finance';

export const CURRENCY_META: Record<
  CurrencyCode,
  { code: CurrencyCode; symbol: string; name: string; minorUnit: number }
> = {
  SAR: { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', minorUnit: 100 },
  AED: { code: 'AED', symbol: 'AED', name: 'UAE Dirham', minorUnit: 100 },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', minorUnit: 100 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', minorUnit: 100 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', minorUnit: 100 },
};

/**
 * Converts a decimal currency string (e.g., "24.50") directly to integer halalas
 * using string splitting rather than floating-point multiplication so values like
 * "19.99" never suffer IEEE-754 representation drift.
 */
export function parseAmountInput(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const whole = Number(match[1]);
  const fracStr = (match[2] ?? '').padEnd(2, '0');
  const frac = Number(fracStr);
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) return null;
  const halalas = whole * 100 + frac;
  if (!Number.isSafeInteger(halalas) || halalas <= 0) return null;
  return halalas;
}

export function parseNonNegativeAmountInput(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return 0;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const whole = Number(match[1]);
  const fracStr = (match[2] ?? '').padEnd(2, '0');
  const frac = Number(fracStr);
  const halalas = whole * 100 + frac;
  if (!Number.isSafeInteger(halalas) || halalas < 0) return null;
  return halalas;
}

export function sarToHalalas(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function halalasToSar(halalas: number): number {
  return Math.round(halalas) / 100;
}

export function formatMoney(
  halalas: number,
  currency: CurrencyCode = 'SAR',
  options?: { hidden?: boolean; showSign?: boolean }
): string {
  const meta = CURRENCY_META[currency];
  if (options?.hidden) {
    return currency === 'SAR' || currency === 'AED' ? `••••• ${currency}` : `${meta.symbol}•••••`;
  }

  const rounded = Math.round(halalas);
  const abs = Math.abs(rounded);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const formattedNumber = `${whole.toLocaleString('en-US')}.${frac}`;

  const sign = rounded < 0 ? '-' : options?.showSign && rounded > 0 ? '+' : '';
  if (currency === 'SAR' || currency === 'AED') {
    return `${sign}${formattedNumber} ${meta.code}`;
  }
  return `${sign}${meta.symbol}${formattedNumber}`;
}

export function formatHalalasInput(halalas: number): string {
  const rounded = Math.round(halalas);
  const abs = Math.abs(rounded);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${rounded < 0 ? '-' : ''}${whole}.${frac}`;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month1Based: number): number {
  if (month1Based === 2) return isLeapYear(year) ? 29 : 28;
  if ([4, 6, 9, 11].includes(month1Based)) return 30;
  return 31;
}

export function getTodayDateString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getCurrentMonthKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const totalMonths = Number(yStr) * 12 + (Number(mStr) - 1) + deltaMonths;
  const y = Math.floor(totalMonths / 12);
  const m = (totalMonths % 12) + 1;
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, 1));
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function formatGroupDateHeader(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Today';
  const yesterdayStr = addDaysToDateString(todayStr, -1);
  if (dateStr === yesterdayStr) return 'Yesterday';

  const [ty] = todayStr.split('-').map(Number);
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: y !== ty ? 'numeric' : undefined,
    timeZone: 'UTC',
  });
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const ry = dt.getUTCFullYear();
  const rm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const rd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

/**
 * Advances a YYYY-MM-DD date string by a recurring interval while clamping to
 * actual month lengths and leap years (e.g. Jan 31 + monthly -> Feb 28/29;
 * Feb 29 2024 + yearly -> Feb 28 2025).
 */
export function addIntervalToDateString(
  dateStr: string,
  interval: RecurringInterval,
  customDays?: number,
  anchorDayOfMonth?: number
): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (interval === 'daily') {
    return addDaysToDateString(dateStr, 1);
  }
  if (interval === 'weekly') {
    return addDaysToDateString(dateStr, 7);
  }
  if (interval === 'monthly') {
    const nextMonthKey = shiftMonthKey(`${y}-${String(m).padStart(2, '0')}`, 1);
    const [ny, nm] = nextMonthKey.split('-').map(Number);
    const desiredDay = anchorDayOfMonth ?? d;
    const clamped = Math.min(desiredDay, daysInMonth(ny, nm));
    return `${ny}-${String(nm).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
  }
  if (interval === 'yearly') {
    const ny = y + 1;
    const desiredDay = anchorDayOfMonth ?? d;
    const clamped = Math.min(desiredDay, daysInMonth(ny, m));
    return `${ny}-${String(m).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
  }
  const step = Math.max(1, Math.round(customDays ?? 14));
  return addDaysToDateString(dateStr, step);
}

export function daysBetweenDateStrings(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));
}

export function isValidDateString(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12) return false;
  return d >= 1 && d <= daysInMonth(y, m);
}
