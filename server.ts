import 'dotenv/config';
import crypto from 'node:crypto';
import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  RateBucketEntry,
  ValidationError,
  classifyGeminiError,
  consumeTieredRateLimit,
  normalizeClientIp,
  redactSecretsForLog,
  resolveTrustProxySetting,
  sanitizePlainText,
  sanitizeReceiptOcrOutput,
  validateAndSummarizeClientLedger,
  validateReceiptOcrInput,
} from './serverValidation';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Validated Gemini model from @google/genai model registry
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_TIMEOUT_MS = 20_000;
const MAX_CONCURRENT_AI_REQUESTS = 8;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getConfiguredAppToken(): string | null {
  const token = process.env.POCKETWISE_APP_TOKEN?.trim();
  return token && token.length >= 16 ? token : null;
}

function getRedisRateLimitConfig(): { url: string; token: string } | null {
  const url = process.env.RATE_LIMIT_REDIS_URL?.trim().replace(/\/$/, '');
  const token = process.env.RATE_LIMIT_REDIS_TOKEN?.trim();
  if (!url || !token || !url.startsWith('https://')) {
    return null;
  }
  return { url, token };
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Gemini upstream request timeout')), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Multi-window cost-weighted per-IP limiter (fallback when external Redis is not configured)
const localRateState = {
  burst: new Map<string, RateBucketEntry[]>(),
  hourly: new Map<string, RateBucketEntry[]>(),
};
const RATE_BURST_WINDOW_MS = 60_000;
const RATE_BURST_MAX_COST = 20;
const RATE_HOURLY_WINDOW_MS = 3_600_000;
const RATE_HOURLY_MAX_COST = 120;

async function checkDistributedRedisRateLimit(
  ip: string,
  cost: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number } | null> {
  const redis = getRedisRateLimitConfig();
  if (!redis) return null;

  const ipDigest = crypto.createHash('sha256').update(ip).digest('hex').slice(0, 24);
  const nowSec = Math.floor(Date.now() / 1000);
  const minBucket = Math.floor(nowSec / 60);
  const hourBucket = Math.floor(nowSec / 3600);
  const minKey = `pw:rl:m:${ipDigest}:${minBucket}`;
  const hourKey = `pw:rl:h:${ipDigest}:${hourBucket}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${redis.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redis.token}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify([
        ['INCRBY', minKey, cost],
        ['EXPIRE', minKey, 120],
        ['INCRBY', hourKey, cost],
        ['EXPIRE', hourKey, 3700],
      ]),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: number }>;
    const minCount = Number(data?.[0]?.result ?? 0);
    const hourCount = Number(data?.[2]?.result ?? 0);
    if (!Number.isFinite(minCount) || !Number.isFinite(hourCount)) return null;

    if (minCount > RATE_BURST_MAX_COST) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, 60 - (nowSec % 60)),
      };
    }
    if (hourCount > RATE_HOURLY_MAX_COST) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, 3600 - (nowSec % 3600)),
      };
    }
    return {
      allowed: true,
      remaining: Math.max(0, Math.min(RATE_BURST_MAX_COST - minCount, RATE_HOURLY_MAX_COST - hourCount)),
      retryAfterSeconds: 0,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function createAiRateLimiter(cost: number) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const ip = normalizeClientIp(req.ip || req.socket.remoteAddress);
    const distributedResult = await checkDistributedRedisRateLimit(ip, cost);
    const result =
      distributedResult ??
      consumeTieredRateLimit(localRateState, ip, Date.now(), cost, {
        burstWindowMs: RATE_BURST_WINDOW_MS,
        burstMaxCost: RATE_BURST_MAX_COST,
        hourlyWindowMs: RATE_HOURLY_WINDOW_MS,
        hourlyMaxCost: RATE_HOURLY_MAX_COST,
      });

    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many AI requests. Please wait before trying again.',
      });
      return;
    }
    next();
  };
}

function requireAppTokenIfConfigured(req: Request, res: Response, next: NextFunction) {
  const expected = getConfiguredAppToken();
  if (!expected) {
    next();
    return;
  }
  const authHeader = req.get('authorization') ?? '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!provided) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Valid Bearer app token is required.',
    });
    return;
  }
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    res.status(403).json({
      error: 'FORBIDDEN',
      message: 'Invalid app token.',
    });
    return;
  }
  next();
}

function requireJsonContentType(req: Request, res: Response, next: NextFunction) {
  if (!req.is('application/json')) {
    res.status(415).json({
      error: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Content-Type must be application/json.',
    });
    return;
  }
  next();
}

let activeAiRequests = 0;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', resolveTrustProxySetting(process.env.TRUST_PROXY));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
      distributedRateLimitConfigured: Boolean(getRedisRateLimitConfig()),
      appTokenRequired: Boolean(getConfiguredAppToken()),
      model: GEMINI_MODEL,
    });
  });

  app.post(
    '/api/assistant',
    requireAppTokenIfConfigured,
    requireJsonContentType,
    express.json({ limit: '512kb' }),
    createAiRateLimiter(1),
    async (req: Request, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_UNAVAILABLE',
          message: 'Live Gemini service is not configured in this environment.',
        });
        return;
      }

      if (activeAiRequests >= MAX_CONCURRENT_AI_REQUESTS) {
        res.setHeader('Retry-After', '5');
        res.status(503).json({
          error: 'SERVICE_BUSY',
          message: 'AI service is temporarily at capacity. Please try again shortly.',
        });
        return;
      }

      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'INVALID_INPUT', message: 'Invalid JSON request body.' });
        return;
      }

      const cleanQuestion = sanitizePlainText(body.question, 1200, true);
      if (!cleanQuestion) {
        res.status(400).json({ error: 'INVALID_INPUT', message: 'Please enter a valid question.' });
        return;
      }

      let clientSubmittedSummary: ReturnType<typeof validateAndSummarizeClientLedger>;
      try {
        clientSubmittedSummary = validateAndSummarizeClientLedger(body.ledger);
      } catch (err) {
        if (err instanceof ValidationError) {
          res.status(400).json({ error: err.code, message: err.message });
          return;
        }
        res.status(400).json({ error: 'INVALID_LEDGER', message: 'Valid ledger data is required.' });
        return;
      }

      const safeHistory: { role: 'user' | 'assistant'; text: string }[] = Array.isArray(body.history)
        ? body.history
            .slice(-6)
            .filter(
              (item: unknown): item is { role: 'user' | 'assistant'; text: string } =>
                Boolean(item) &&
                typeof item === 'object' &&
                !Array.isArray(item) &&
                ((item as { role?: unknown }).role === 'user' ||
                  (item as { role?: unknown }).role === 'assistant') &&
                typeof (item as { text?: unknown }).text === 'string' &&
                (item as { text: string }).text.length <= 1500
            )
            .map((m: { role: 'user' | 'assistant'; text: string }) => ({
              role: m.role,
              text: sanitizePlainText(m.text, 1500, true),
            }))
            .filter((m: { role: 'user' | 'assistant'; text: string }) => Boolean(m.text))
        : [];

      const systemInstruction = `You are Pocketwise Assistant, a calm, concise personal finance assistant.
CRITICAL ACCURACY & PROVENANCE RULES:
1. You must ONLY cite figures explicitly present in the JSON summary below.
2. PROVENANCE: The JSON summary was recomputed on the server from CLIENT-SUBMITTED ledger records after schema, calendar-date, and bounds validation. The underlying transactions are NOT independently verified against any bank, card issuer, or authoritative server ledger. Never describe client-submitted transactions or totals as "independently verified" or "bank-verified".
3. NEVER invent, guess, or extrapolate transactions, merchants, dates, categories, or balances that are not in the summary.
4. All monetary values are already formatted in the user's currency. State exact amounts clearly.
5. Keep explanations warm, concise (2-5 short sentences or clean bullet points), and practical.
6. If asked about data missing from the summary, politely state what is available and what is missing.

CLIENT-SUBMITTED, SERVER-VALIDATED FINANCIAL SUMMARY:
${JSON.stringify(clientSubmittedSummary, null, 2)}`;

      const conversationTranscript = safeHistory
        .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
        .join('\n')
        .slice(0, 6000);

      const prompt = conversationTranscript
        ? `Previous conversation:\n${conversationTranscript}\n\nCurrent User Question: ${cleanQuestion}`
        : `User Question: ${cleanQuestion}`;

      activeAiRequests += 1;
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: prompt,
            config: {
              systemInstruction,
            },
          }),
          GEMINI_TIMEOUT_MS
        );

        const answer = response.text?.trim();
        if (!answer) {
          res.status(502).json({
            error: 'EMPTY_RESPONSE',
            message: 'Assistant returned an empty response.',
          });
          return;
        }

        res.json({
          answer,
          source: 'gemini',
          model: GEMINI_MODEL,
          ledgerOrigin: 'client_submitted_validated',
        });
      } catch (error) {
        const classified = classifyGeminiError(error);
        console.error(
          '[AI /api/assistant error]',
          classified.code,
          redactSecretsForLog(error)
        );
        res.status(classified.status).json({
          error: classified.code,
          message: classified.message,
        });
      } finally {
        activeAiRequests = Math.max(0, activeAiRequests - 1);
      }
    }
  );

  app.post(
    '/api/receipt-ocr',
    requireAppTokenIfConfigured,
    requireJsonContentType,
    express.json({ limit: '6mb' }),
    createAiRateLimiter(3),
    async (req: Request, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_UNAVAILABLE',
          message: 'Live Gemini OCR is not configured in this environment.',
        });
        return;
      }

      if (activeAiRequests >= MAX_CONCURRENT_AI_REQUESTS) {
        res.setHeader('Retry-After', '5');
        res.status(503).json({
          error: 'SERVICE_BUSY',
          message: 'AI OCR service is temporarily at capacity. Please try again shortly.',
        });
        return;
      }

      let ocrInput: ReturnType<typeof validateReceiptOcrInput>;
      try {
        ocrInput = validateReceiptOcrInput(req.body);
      } catch (err) {
        if (err instanceof ValidationError) {
          res.status(400).json({ error: err.code, message: err.message });
          return;
        }
        res.status(400).json({
          error: 'INVALID_IMAGE',
          message: 'Valid image data (JPEG/PNG/WebP/HEIC under 4MB) is required.',
        });
        return;
      }

      activeAiRequests += 1;
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: ocrInput.mimeType,
                    data: ocrInput.cleanBase64,
                  },
                },
                {
                  text: `Extract receipt fields from this image. Pick the closest category from: ${ocrInput.categories.join(', ')}. Return totalSar as a decimal number (e.g., 24.50) and date as YYYY-MM-DD if visible (otherwise empty string).`,
                },
              ],
            },
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  merchant: { type: Type.STRING },
                  date: { type: Type.STRING },
                  totalSar: { type: Type.NUMBER },
                  suggestedCategory: { type: Type.STRING },
                  note: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                },
              },
            },
          }),
          GEMINI_TIMEOUT_MS
        );

        const sanitized = sanitizeReceiptOcrOutput(response.text ?? '{}', ocrInput.categories);
        res.json({
          ...sanitized,
          source: 'gemini',
        });
      } catch (error) {
        if (error instanceof ValidationError) {
          res.status(502).json({ error: error.code, message: error.message });
          return;
        }
        const classified = classifyGeminiError(error);
        console.error(
          '[AI /api/receipt-ocr error]',
          classified.code,
          redactSecretsForLog(error)
        );
        res.status(classified.status).json({
          error: classified.code,
          message: classified.message,
        });
      } finally {
        activeAiRequests = Math.max(0, activeAiRequests - 1);
      }
    }
  );

  // JSON error handler for API payload parsing & size errors (prevents leaking HTML stack traces)
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const errObj = err as { type?: string; status?: number };
    if (errObj?.type === 'entity.too.large' || errObj?.status === 413) {
      res.status(413).json({
        error: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the allowed size limit.',
      });
      return;
    }
    if (err instanceof SyntaxError || errObj?.status === 400) {
      res.status(400).json({
        error: 'MALFORMED_JSON',
        message: 'Request body contains malformed JSON.',
      });
      return;
    }
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Unexpected server error.',
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pocketwise server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
