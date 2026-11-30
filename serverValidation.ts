export const MAX_SAFE_HALALAS = 1_000_000_000;
export const MAX_OCR_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MiB decoded binary limit

const ALLOWED_CURRENCIES = new Set(['SAR', 'AED', 'USD', 'EUR', 'GBP']);
const ALLOWED_ACCOUNT_TYPES = new Set(['checking', 'cash', 'savings']);
const ALLOWED_TX_TYPES = new Set([
  'income',
  'expense',
  'refund',
  'savings_contribution',
  'savings_withdrawal',
]);
const ALLOWED_OCR_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
]);

export class ValidationError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizePlainText(value: unknown, maxLen: number, preserveNewlines = false): string {
  if (typeof value !== 'string') return '';
  const pattern = preserveNewlines
    ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g
    : /[\u0000-\u001F\u007F]/g;
  return value.replace(pattern, ' ').trim().slice(0, maxLen);
}

export function isValidMonthKey(month: unknown): month is string {
  if (typeof month !== 'string') return false;
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return false;
  const year = Number(match[1]);
  const mon = Number(match[2]);
  return year >= 2000 && year <= 2100 && mon >= 1 && mon <= 12;
}

export function isValidCalendarDate(dateStr: unknown): dateStr is string {
  if (typeof dateStr !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function fmtMoney(halalas: number, currency: string): string {
  const sign = halalas < 0 ? '-' : '';
  const major = (Math.abs(Math.round(halalas)) / 100).toFixed(2);
  return `${sign}${major} ${currency}`;
}

function isSafeHalalas(value: unknown, allowZero = false, allowNegative = false): value is number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return false;
  if (Math.abs(value) > MAX_SAFE_HALALAS) return false;
  if (!allowNegative && value < 0) return false;
  if (!allowZero && value === 0) return false;
  return true;
}

/**
 * Recomputes financial figures server-side from client-submitted integer-halala ledger records.
 * Note: This validates structure, calendar dates, and bounds, and recomputes totals cleanly,
 * but does NOT independently verify transactions against any bank or server of record.
 */
export function validateAndSummarizeClientLedger(payload: unknown) {
  if (!isPlainObject(payload)) {
    throw new ValidationError('INVALID_LEDGER', 'A structured ledger payload is required.');
  }

  const currency =
    typeof payload.currency === 'string' && ALLOWED_CURRENCIES.has(payload.currency)
      ? payload.currency
      : 'SAR';

  const activeMonth = isValidMonthKey(payload.activeMonth)
    ? payload.activeMonth
    : new Date().toISOString().slice(0, 7);

  const [yStr, mStr] = activeMonth.split('-');
  const prevDt = new Date(Date.UTC(Number(yStr), Number(mStr) - 2, 1));
  const prevMonth = `${prevDt.getUTCFullYear()}-${String(prevDt.getUTCMonth() + 1).padStart(2, '0')}`;

  const accounts = Array.isArray(payload.accounts) ? payload.accounts.slice(0, 25) : [];
  let availableHalalas = 0;
  let savingsHalalas = 0;
  for (const acc of accounts) {
    if (!isPlainObject(acc)) continue;
    if (
      typeof acc.type !== 'string' ||
      !ALLOWED_ACCOUNT_TYPES.has(acc.type) ||
      !isSafeHalalas(acc.initialBalanceHalalas, true, true)
    ) {
      continue;
    }
    if (acc.type === 'savings') savingsHalalas += acc.initialBalanceHalalas;
    else availableHalalas += acc.initialBalanceHalalas;
  }

  const categories = Array.isArray(payload.categories) ? payload.categories.slice(0, 50) : [];
  const catNames = new Map<string, string>();
  for (const c of categories) {
    if (!isPlainObject(c)) continue;
    if (typeof c.id === 'string' && c.id.trim() && typeof c.name === 'string') {
      catNames.set(c.id.slice(0, 64), sanitizePlainText(c.name, 40) || 'Category');
    }
  }

  const txs = Array.isArray(payload.transactions) ? payload.transactions.slice(0, 1000) : [];

  let currIncome = 0;
  let currGrossExpense = 0;
  let currRefund = 0;
  let currSavingsNet = 0;
  let prevIncome = 0;
  let prevNetExpense = 0;
  const catSpent = new Map<string, number>();

  for (const tx of txs) {
    if (!isPlainObject(tx)) continue;
    if (
      typeof tx.type !== 'string' ||
      !ALLOWED_TX_TYPES.has(tx.type) ||
      !isSafeHalalas(tx.amountHalalas, false, false) ||
      !isValidCalendarDate(tx.date)
    ) {
      continue;
    }

    const amt = tx.amountHalalas;
    const categoryId = typeof tx.categoryId === 'string' ? tx.categoryId.slice(0, 64) : 'cat-other';

    if (tx.type === 'income') availableHalalas += amt;
    else if (tx.type === 'expense') availableHalalas -= amt;
    else if (tx.type === 'refund') availableHalalas += amt;
    else if (tx.type === 'savings_contribution') {
      availableHalalas -= amt;
      savingsHalalas += amt;
    } else if (tx.type === 'savings_withdrawal') {
      availableHalalas += amt;
      savingsHalalas -= amt;
    }

    const txMonth = tx.date.slice(0, 7);
    if (txMonth === activeMonth) {
      if (tx.type === 'income') currIncome += amt;
      else if (tx.type === 'expense') {
        currGrossExpense += amt;
        catSpent.set(categoryId, (catSpent.get(categoryId) ?? 0) + amt);
      } else if (tx.type === 'refund') {
        currRefund += amt;
        catSpent.set(categoryId, (catSpent.get(categoryId) ?? 0) - amt);
      } else if (tx.type === 'savings_contribution') {
        currSavingsNet += amt;
      } else if (tx.type === 'savings_withdrawal') {
        currSavingsNet -= amt;
      }
    } else if (txMonth === prevMonth) {
      if (tx.type === 'income') prevIncome += amt;
      else if (tx.type === 'expense') prevNetExpense += amt;
      else if (tx.type === 'refund') prevNetExpense -= amt;
    }
  }

  const budgetObj = isPlainObject(payload.budget) ? payload.budget : {};
  const categoryBudgetMap = new Map<string, number>();
  if (isPlainObject(budgetObj.categoryBudgets)) {
    for (const [k, v] of Object.entries(budgetObj.categoryBudgets)) {
      if (isSafeHalalas(v, true, false)) {
        categoryBudgetMap.set(k.slice(0, 64), v);
      }
    }
  }

  const rolloverMap = new Map<string, number>();
  if (isPlainObject(budgetObj.monthlyRolloverAdjustments)) {
    for (const [k, v] of Object.entries(budgetObj.monthlyRolloverAdjustments)) {
      if (isValidMonthKey(k) && isSafeHalalas(v, true, false)) {
        rolloverMap.set(k, v);
      }
    }
  }

  const currNetExpense = Math.max(0, currGrossExpense - currRefund);
  const budgetLimitBase = isSafeHalalas(budgetObj.monthlyOverallLimitHalalas, true, false)
    ? budgetObj.monthlyOverallLimitHalalas
    : 0;
  const rolloverBonus = Boolean(budgetObj.rolloverEnabled)
    ? rolloverMap.get(activeMonth) ?? 0
    : 0;
  const effectiveBudget = budgetLimitBase + rolloverBonus;

  const categoryBreakdown = Array.from(catSpent.entries())
    .map(([catId, spent]) => {
      const cleanSpent = Math.max(0, spent);
      const budgetAmt = categoryBudgetMap.get(catId) ?? 0;
      return {
        name: catNames.get(catId) ?? 'Other',
        spent: fmtMoney(cleanSpent, currency),
        budget: budgetAmt > 0 ? fmtMoney(budgetAmt, currency) : 'No limit',
        percentUsed: budgetAmt > 0 ? Math.round((cleanSpent / budgetAmt) * 100) : null,
      };
    })
    .filter((c) => c.spent !== fmtMoney(0, currency));

  const goals = Array.isArray(payload.goals)
    ? payload.goals
        .slice(0, 20)
        .filter((g): g is Record<string, unknown> => isPlainObject(g))
        .map((g) => ({
          name: sanitizePlainText(g.name, 50) || 'Goal',
          saved: fmtMoney(isSafeHalalas(g.savedAmountHalalas, true, false) ? g.savedAmountHalalas : 0, currency),
          target: fmtMoney(isSafeHalalas(g.targetAmountHalalas, true, false) ? g.targetAmountHalalas : 0, currency),
          completed: Boolean(g.completed),
        }))
    : [];

  return {
    dataOrigin: 'client_submitted_validated' as const,
    provenanceNote:
      'Totals were recomputed on the server from client-submitted ledger records after schema, calendar-date, and integer-bounds validation. Underlying transactions are not independently verified against any bank or authoritative server ledger.',
    currency,
    activeMonth,
    availableBalance: fmtMoney(availableHalalas, currency),
    savingsBalance: fmtMoney(Math.max(0, savingsHalalas), currency),
    currentMonth: {
      income: fmtMoney(currIncome, currency),
      expenses: fmtMoney(currNetExpense, currency),
      savingsTransfers: fmtMoney(currSavingsNet, currency),
      budgetLimit: fmtMoney(effectiveBudget, currency),
      remainingBudget: fmtMoney(effectiveBudget - currNetExpense, currency),
      categories: categoryBreakdown,
    },
    previousMonth: {
      month: prevMonth,
      income: fmtMoney(prevIncome, currency),
      expenses: fmtMoney(Math.max(0, prevNetExpense), currency),
    },
    goals,
  };
}

export function validateReceiptOcrInput(body: unknown): {
  cleanBase64: string;
  mimeType: string;
  categories: string[];
} {
  if (!isPlainObject(body)) {
    throw new ValidationError('INVALID_IMAGE', 'Request body must be a JSON object.');
  }

  const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
  if (!ALLOWED_OCR_MIMES.has(rawMime)) {
    throw new ValidationError(
      'INVALID_IMAGE',
      'Supported image formats are JPEG, PNG, WebP, and HEIC.'
    );
  }

  if (typeof body.imageBase64 !== 'string' || !body.imageBase64.trim()) {
    throw new ValidationError('INVALID_IMAGE', 'Image data is required.');
  }

  let cleanBase64 = body.imageBase64.trim();
  const dataUriPrefix = /^data:image\/[a-z0-9.+-]+;base64,/i;
  if (dataUriPrefix.test(cleanBase64)) {
    cleanBase64 = cleanBase64.replace(dataUriPrefix, '');
  }
  cleanBase64 = cleanBase64.replace(/\s+/g, '');

  if (cleanBase64.length > 5_600_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)) {
    throw new ValidationError(
      'INVALID_IMAGE',
      'Valid base64 image data under 4MB is required.'
    );
  }

  const decoded = Buffer.from(cleanBase64, 'base64');
  if (decoded.byteLength === 0 || decoded.byteLength > MAX_OCR_IMAGE_BYTES) {
    throw new ValidationError(
      'INVALID_IMAGE',
      'Decoded image must be non-empty and at most 4MB.'
    );
  }

  const rawCategories = Array.isArray(body.categories) ? body.categories : [];
  const cleanCategories = rawCategories
    .map((c) => sanitizePlainText(c, 40))
    .filter(Boolean)
    .slice(0, 20);

  return {
    cleanBase64,
    mimeType: rawMime === 'image/jpg' ? 'image/jpeg' : rawMime,
    categories:
      cleanCategories.length > 0
        ? cleanCategories
        : ['Food', 'Transportation', 'Entertainment', 'Shopping', 'Games', 'Subscriptions', 'School', 'Other'],
  };
}

export function sanitizeReceiptOcrOutput(rawText: string, allowedCategories: string[]) {
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: Record<string, unknown> = {};
  try {
    const jsonVal = JSON.parse(stripped || '{}');
    if (isPlainObject(jsonVal)) {
      parsed = jsonVal;
    }
  } catch {
    throw new ValidationError('OCR_PARSE_FAILED', 'Receipt extraction produced unreadable output.');
  }

  const rawTotal = parsed.totalSar;
  const totalSar =
    typeof rawTotal === 'number' && Number.isFinite(rawTotal) && rawTotal >= 0 && rawTotal <= 1_000_000
      ? Math.round(rawTotal * 100) / 100
      : 0;

  const rawConfidence = parsed.confidence;
  const confidence =
    typeof rawConfidence === 'number' && Number.isFinite(rawConfidence)
      ? Math.max(0, Math.min(1, rawConfidence))
      : 0.85;

  const suggestedRaw = sanitizePlainText(parsed.suggestedCategory, 40);
  const matchedCategory =
    allowedCategories.find((c) => c.toLowerCase() === suggestedRaw.toLowerCase()) ??
    (allowedCategories.includes('Other') ? 'Other' : allowedCategories[0] ?? 'Other');

  return {
    merchant: sanitizePlainText(parsed.merchant, 80),
    date: isValidCalendarDate(parsed.date) ? parsed.date : '',
    totalSar,
    suggestedCategory: matchedCategory,
    note: sanitizePlainText(parsed.note, 140),
    confidence,
  };
}

/**
 * Resolves Express `trust proxy` configuration safely:
 * Defaults to private/loopback/link-local proxy addresses (such as Cloud Run's Envoy sidecar
 * or internal GCP ingress) so direct internet callers cannot spoof X-Forwarded-For.
 */
export function resolveTrustProxySetting(
  rawEnv: string | undefined
): string | number | boolean {
  const trimmed = rawEnv?.trim();
  if (!trimmed) {
    return 'loopback, linklocal, uniquelocal';
  }
  if (trimmed === 'false' || trimmed === '0') {
    return false;
  }
  if (/^[1-5]$/.test(trimmed)) {
    return Number(trimmed);
  }
  // Allow safe named ranges or explicit CIDR/IP lists (reject wildcard 'true')
  if (trimmed !== 'true' && /^[a-zA-Z0-9.,:/\s_-]{1,200}$/.test(trimmed)) {
    return trimmed;
  }
  return 'loopback, linklocal, uniquelocal';
}

export function normalizeClientIp(rawIp: string | undefined): string {
  if (!rawIp || typeof rawIp !== 'string') return 'unknown';
  let ip = rawIp.trim();
  if (!ip) return 'unknown';
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  return ip.toLowerCase().slice(0, 64);
}

export interface RateBucketEntry {
  t: number;
  cost: number;
}

export function consumeRateLimit(
  buckets: Map<string, number[]>,
  ip: string,
  now: number,
  windowMs = 60_000,
  maxRequests = 20,
  maxTrackedIps = 2000
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  for (const [key, list] of buckets.entries()) {
    const active = list.filter((t) => now - t < windowMs);
    if (active.length === 0) {
      buckets.delete(key);
    } else if (active.length !== list.length) {
      buckets.set(key, active);
    }
  }

  const current = buckets.get(ip) ?? [];
  if (current.length >= maxRequests) {
    const oldest = current[0] ?? now;
    const retryMs = Math.max(1000, windowMs - (now - oldest));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryMs / 1000),
    };
  }

  if (!buckets.has(ip) && buckets.size >= maxTrackedIps) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey !== undefined) {
      buckets.delete(oldestKey);
    }
  }

  const next = [...current, now];
  buckets.set(ip, next);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - next.length),
    retryAfterSeconds: 0,
  };
}

function consumeCostBucket(
  buckets: Map<string, RateBucketEntry[]>,
  key: string,
  now: number,
  windowMs: number,
  maxCost: number,
  cost: number,
  maxTrackedKeys = 2000,
  commit = true
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  for (const [k, list] of buckets.entries()) {
    const active = list.filter((e) => now - e.t < windowMs);
    if (active.length === 0) {
      buckets.delete(k);
    } else if (active.length !== list.length) {
      buckets.set(k, active);
    }
  }

  const current = buckets.get(key) ?? [];
  const used = current.reduce((acc, e) => acc + e.cost, 0);
  if (used + cost > maxCost) {
    const oldest = current[0]?.t ?? now;
    const retryMs = Math.max(1000, windowMs - (now - oldest));
    return {
      allowed: false,
      remaining: Math.max(0, maxCost - used),
      retryAfterSeconds: Math.ceil(retryMs / 1000),
    };
  }

  if (commit) {
    if (!buckets.has(key) && buckets.size >= maxTrackedKeys) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) {
        buckets.delete(oldestKey);
      }
    }
    buckets.set(key, [...current, { t: now, cost }]);
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxCost - (used + cost)),
    retryAfterSeconds: 0,
  };
}

export function consumeTieredRateLimit(
  state: {
    burst: Map<string, RateBucketEntry[]>;
    hourly: Map<string, RateBucketEntry[]>;
  },
  ip: string,
  now: number,
  cost: number,
  opts: {
    burstWindowMs?: number;
    burstMaxCost?: number;
    hourlyWindowMs?: number;
    hourlyMaxCost?: number;
    maxTrackedIps?: number;
  } = {}
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const burstWindowMs = opts.burstWindowMs ?? 60_000;
  const burstMaxCost = opts.burstMaxCost ?? 20;
  const hourlyWindowMs = opts.hourlyWindowMs ?? 3_600_000;
  const hourlyMaxCost = opts.hourlyMaxCost ?? 120;
  const maxTrackedIps = opts.maxTrackedIps ?? 2000;

  const burstCheck = consumeCostBucket(
    state.burst,
    ip,
    now,
    burstWindowMs,
    burstMaxCost,
    cost,
    maxTrackedIps,
    false
  );
  if (!burstCheck.allowed) {
    return burstCheck;
  }

  const hourlyCheck = consumeCostBucket(
    state.hourly,
    ip,
    now,
    hourlyWindowMs,
    hourlyMaxCost,
    cost,
    maxTrackedIps,
    false
  );
  if (!hourlyCheck.allowed) {
    return hourlyCheck;
  }

  const committedBurst = consumeCostBucket(
    state.burst,
    ip,
    now,
    burstWindowMs,
    burstMaxCost,
    cost,
    maxTrackedIps,
    true
  );
  const committedHourly = consumeCostBucket(
    state.hourly,
    ip,
    now,
    hourlyWindowMs,
    hourlyMaxCost,
    cost,
    maxTrackedIps,
    true
  );

  return {
    allowed: true,
    remaining: Math.min(committedBurst.remaining, committedHourly.remaining),
    retryAfterSeconds: 0,
  };
}

export function redactSecretsForLog(input: unknown): string {
  const raw = input instanceof Error ? input.message : typeof input === 'string' ? input : 'Unknown error';
  return raw
    .replace(/([?&](?:key|api_key|token|secret|auth|password)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/\b(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]')
    .replace(/\bAIza[0-9A-Za-z_-]{12,}/g, '[REDACTED_KEY]')
    .replace(/\bsk-[0-9A-Za-z_-]{12,}/g, '[REDACTED_KEY]')
    .replace(/\bghp_[0-9A-Za-z]{12,}/g, '[REDACTED_TOKEN]')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, 240);
}

export function classifyGeminiError(error: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const errObj = isPlainObject(error) ? error : {};
  const rawStatus = typeof errObj.status === 'number' ? errObj.status : 0;
  const rawMsg = error instanceof Error ? error.message.toLowerCase() : '';

  if (rawMsg.includes('timeout') || rawMsg.includes('aborted')) {
    return {
      status: 504,
      code: 'GEMINI_TIMEOUT',
      message: 'AI service took too long to respond. Please try again.',
    };
  }
  if (rawStatus === 429 || rawMsg.includes('quota') || rawMsg.includes('rate limit')) {
    return {
      status: 429,
      code: 'UPSTREAM_RATE_LIMITED',
      message: 'AI service is temporarily busy. Please try again in a moment.',
    };
  }
  if (rawStatus === 401 || rawStatus === 403 || rawMsg.includes('api key') || rawMsg.includes('permission')) {
    return {
      status: 503,
      code: 'GEMINI_UNAVAILABLE',
      message: 'Live Gemini service credentials need attention.',
    };
  }
  if (rawStatus >= 400 && rawStatus < 500) {
    return {
      status: 502,
      code: 'GEMINI_REJECTED_REQUEST',
      message: 'Could not process that request with the AI service.',
    };
  }
  return {
    status: 502,
    code: 'GEMINI_REQUEST_FAILED',
    message: 'AI service is temporarily unavailable.',
  };
}

