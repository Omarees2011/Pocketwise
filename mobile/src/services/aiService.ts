import { buildMinimalLedgerForServer } from '../engine/calculations';
import { answerLocallyFromVerifiedData, extractReceiptLocally } from '../engine/localInsights';
import { sarToHalalas } from '../engine/money';
import { AssistantInsightCard, PocketwiseState } from '../types/finance';

export function getApiBaseUrl(): string {
  return (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
}

export interface AssistantQueryResult {
  text: string;
  source: 'gemini' | 'local';
  cards: AssistantInsightCard[];
  notice?: string;
}

export async function queryAssistant(
  question: string,
  state: PocketwiseState
): Promise<AssistantQueryResult> {
  const local = answerLocallyFromVerifiedData(question, state);
  const apiBase = getApiBaseUrl();

  if (!state.settings.aiDataSharingEnabled || !apiBase) {
    return {
      text: local.text,
      source: 'local',
      cards: local.cards,
      notice: !state.settings.aiDataSharingEnabled
        ? 'Answered locally on-device (Cloud AI disabled).'
        : 'Server URL not configured — answered locally from your on-device SQLite ledger.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${apiBase}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        question,
        history: state.assistantHistory.slice(-6).map((m) => ({
          role: m.role,
          text: m.text,
        })),
        ledger: buildMinimalLedgerForServer(state),
      }),
    });

    if (res.ok) {
      const data = await res.json();
      return {
        text: String(data.answer),
        source: 'gemini',
        cards: local.cards,
      };
    }

    const err = await res.json().catch(() => ({}));
    return {
      text: local.text,
      source: 'local',
      cards: local.cards,
      notice: `${err?.message ?? 'Cloud AI unavailable'} — answered locally from your on-device SQLite ledger.`,
    };
  } catch {
    return {
      text: local.text,
      source: 'local',
      cards: local.cards,
      notice: 'Offline or server unreachable — answered locally from your on-device SQLite ledger.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface ReceiptOcrResult {
  merchant: string;
  date: string;
  totalHalalas: number;
  suggestedCategoryId: string;
  note: string;
  confidence: number;
  source: 'gemini' | 'local';
  errorMessage?: string;
}

export async function extractReceiptOcr(
  opts: {
    base64?: string;
    mimeType?: string;
    hint?: string;
    today: string;
  },
  state: PocketwiseState
): Promise<ReceiptOcrResult> {
  const apiBase = getApiBaseUrl();
  const activeCategories = state.categories.filter((c) => !c.archived);

  if (opts.base64 && state.settings.aiDataSharingEnabled && apiBase) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${apiBase}/api/receipt-ocr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: opts.base64,
          mimeType: opts.mimeType || 'image/jpeg',
          categories: activeCategories.map((c) => c.name),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const matchedCat =
          activeCategories.find(
            (c) => c.name.toLowerCase() === String(data.suggestedCategory).toLowerCase()
          ) ?? activeCategories[0];
        return {
          merchant: data.merchant || 'Scanned Receipt',
          date:
            data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? data.date : opts.today,
          totalHalalas:
            typeof data.totalSar === 'number' && data.totalSar > 0
              ? sarToHalalas(data.totalSar)
              : 0,
          suggestedCategoryId: matchedCat?.id ?? 'cat-other',
          note: data.note || '',
          confidence: typeof data.confidence === 'number' ? data.confidence : 0.85,
          source: 'gemini',
        };
      }

      const err = await res.json().catch(() => ({}));
      const localFallback = extractReceiptLocally(opts.hint ?? 'receipt', opts.today);
      return {
        ...localFallback,
        source: 'local',
        errorMessage: err?.message ?? 'Cloud OCR unavailable — review fields manually.',
      };
    } catch {
      const localFallback = extractReceiptLocally(opts.hint ?? 'receipt', opts.today);
      return {
        ...localFallback,
        source: 'local',
        errorMessage: 'Offline mode — enter or verify receipt details manually.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  const local = extractReceiptLocally(opts.hint ?? 'receipt', opts.today);
  return {
    ...local,
    source: 'local',
  };
}
