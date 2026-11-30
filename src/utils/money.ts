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

export function sarToHalalas(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function halalasToSar(halalas: number): number {
  return Math.round(halalas) / 100;
}

export function parseAmountInput(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 100);
}

export function parseNonNegativeAmountInput(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

export function formatMoney(
  halalas: number,
  currency: CurrencyCode = 'SAR',
  options?: { hidden?: boolean; showSign?: boolean; compactDecimals?: boolean }
): string {
  if (options?.hidden) {
    return currency === 'SAR' || currency === 'AED' ? `••••• ${currency}` : `${CURRENCY_META[currency].symbol}•••••`;
  }

  const rounded = Math.round(halalas);
  const absSar = Math.abs(rounded) / 100;
  const isWhole = Math.abs(rounded) % 100 === 0;
  const formattedNumber = absSar.toLocaleString('en-US', {
    minimumFractionDigits: options?.compactDecimals && isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  });

  const sign = rounded < 0 ? '-' : options?.showSign && rounded > 0 ? '+' : '';
  const meta = CURRENCY_META[currency];
  if (currency === 'SAR' || currency === 'AED') {
    return `${sign}${formattedNumber} ${meta.code}`;
  }
  return `${sign}${meta.symbol}${formattedNumber}`;
}

export function formatHalalasInput(halalas: number): string {
  return (Math.round(halalas) / 100).toFixed(2);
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
  const d = new Date(Number(yStr), Number(mStr) - 1 + deltaMonths, 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatGroupDateHeader(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Today';
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const yesterdayDate = new Date(ty, tm - 1, td - 1);
  const yesterdayStr = getTodayDateString(yesterdayDate);
  if (dateStr === yesterdayStr) return 'Yesterday';

  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: dt.getFullYear() !== ty ? 'numeric' : undefined,
  });
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return getTodayDateString(dt);
}

export function addIntervalToDateString(
  dateStr: string,
  interval: RecurringInterval,
  customDays?: number
): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (interval === 'daily') {
    return getTodayDateString(new Date(y, m - 1, d + 1));
  }
  if (interval === 'weekly') {
    return getTodayDateString(new Date(y, m - 1, d + 7));
  }
  if (interval === 'monthly') {
    const targetMonth = new Date(y, m, 1);
    const maxDay = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
    return getTodayDateString(
      new Date(targetMonth.getFullYear(), targetMonth.getMonth(), Math.min(d, maxDay))
    );
  }
  if (interval === 'yearly') {
    const maxDay = new Date(y + 1, m, 0).getDate();
    return getTodayDateString(new Date(y + 1, m - 1, Math.min(d, maxDay)));
  }
  const step = Math.max(1, Math.round(customDays ?? 14));
  return getTodayDateString(new Date(y, m - 1, d + step));
}

export function daysBetweenDateStrings(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));
}
