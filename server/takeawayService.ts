import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  CategoryTakeawayData,
  CompactArticleInput,
  compactArticlesForTakeaway,
  computeTakeawayFingerprint,
  TAKEAWAY_TTL_MS,
  TakeawayRegion,
} from '../shared/takeaways';

interface ServerTakeawayCacheEntry {
  expiresAtMs: number;
  data: Omit<CategoryTakeawayData, 'cached'>;
}

const MAX_SERVER_CACHE_ENTRIES = 160;
const serverTakeawayCache = new Map<string, ServerTakeawayCacheEntry>();
const inFlightTakeaways = new Map<
  string,
  Promise<Omit<CategoryTakeawayData, 'cached'>>
>();

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKeyUsed: string | null = null;

function resolveApiKey(overrideKey?: string): string {
  const fromOverride = (overrideKey || '').trim();
  if (fromOverride) return fromOverride;
  if (typeof process !== 'undefined' && process.env?.GEMINI_API_KEY) {
    return process.env.GEMINI_API_KEY.trim();
  }
  return '';
}

function getGeminiClient(overrideKey?: string): GoogleGenAI {
  const apiKey = resolveApiKey(overrideKey);
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Settings > Secrets (or Cloudflare Pages Environment Variables).'
    ) as Error & { statusCode?: number; errorCode?: string };
    err.statusCode = 503;
    err.errorCode = 'API_KEY_MISSING';
    throw err;
  }

  if (!cachedAiClient || cachedApiKeyUsed !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKeyUsed = apiKey;
  }

  return cachedAiClient;
}

function pruneExpiredCache(nowMs: number): void {
  for (const [key, entry] of serverTakeawayCache.entries()) {
    if (entry.expiresAtMs <= nowMs) {
      serverTakeawayCache.delete(key);
    }
  }

  if (serverTakeawayCache.size > MAX_SERVER_CACHE_ENTRIES) {
    const overflow = serverTakeawayCache.size - MAX_SERVER_CACHE_ENTRIES;
    let removed = 0;
    for (const key of serverTakeawayCache.keys()) {
      if (removed >= overflow) break;
      serverTakeawayCache.delete(key);
      removed += 1;
    }
  }
}

interface GeminiTakeawayJson {
  headlineSummary?: unknown;
  bullets?: unknown;
}

function buildCompactPrompt(
  region: TakeawayRegion,
  categoryName: string,
  articles: CompactArticleInput[]
): string {
  const lines = articles.map((article, idx) => {
    const snippetPart = article.snippet ? ` — ${article.snippet}` : '';
    return `${idx + 1}. [${article.sourceName}] ${article.title}${snippetPart}`;
  });

  const langHint = region === 'ID' ? 'Indonesian' : 'English';
  return `Category: ${categoryName} (${region}, ${langHint})\nLatest headlines:\n${lines.join('\n')}`;
}

function buildSystemInstruction(region: TakeawayRegion): string {
  if (region === 'ID') {
    return [
      'Anda adalah editor berita ringkas untuk pembaca sibuk.',
      'Buat ringkasan kategori hanya berdasarkan judul dan cuplikan berita yang diberikan, dalam Bahasa Indonesia yang baku, padat, dan netral.',
      'Output wajib berupa JSON sesuai skema:',
      '- headlineSummary: 1 kalimat pendek (maksimal 18 kata) yang merangkum benang merah berita.',
      '- bullets: tepat 3 hingga 5 poin ringkas (masing-masing maksimal 26 kata) yang menangkap perkembangan paling penting.',
      'Jangan mengarang fakta di luar teks yang diberikan, dan hindari kalimat pembuka atau penutup.',
    ].join(' ');
  }

  return [
    'You are a concise news desk editor.',
    'Synthesize the provided headlines and short snippets into an executive category briefing in crisp, neutral English.',
    'Return strict JSON matching the schema:',
    '- headlineSummary: 1 short sentence (max 18 words) capturing the overarching theme.',
    '- bullets: 3 to 5 concise takeaway points (max 26 words each) highlighting the most important developments.',
    'Only rely on the provided text. Do not invent facts or include filler commentary.',
  ].join(' ');
}

function normalizeGeminiPayload(rawText: string): {
  headlineSummary: string;
  bullets: string[];
} {
  const parsed = JSON.parse(rawText) as GeminiTakeawayJson;
  const headlineSummary =
    typeof parsed.headlineSummary === 'string'
      ? parsed.headlineSummary.replace(/\s+/g, ' ').trim()
      : '';

  const bullets = Array.isArray(parsed.bullets)
    ? parsed.bullets
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.replace(/\s+/g, ' ').trim())
        .filter((item) => item.length > 0)
        .slice(0, 5)
    : [];

  if (!headlineSummary || bullets.length === 0) {
    throw new Error('Model returned an incomplete takeaway structure.');
  }

  return { headlineSummary, bullets };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractUpstreamError(error: unknown): {
  statusCode: number;
  message: string;
  errorCode: string;
  retryable: boolean;
} {
  if (
    error &&
    typeof error === 'object' &&
    'statusCode' in error &&
    typeof (error as { statusCode?: unknown }).statusCode === 'number'
  ) {
    const custom = error as {
      statusCode: number;
      message?: string;
      errorCode?: string;
    };
    return {
      statusCode: custom.statusCode,
      message: custom.message || 'Unable to generate takeaway.',
      errorCode: custom.errorCode || 'TAKEAWAY_ERROR',
      retryable: false,
    };
  }

  const rawMessage =
    error instanceof Error ? error.message : 'Unable to generate AI takeaway.';
  const upper = rawMessage.toUpperCase();

  if (
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('429') ||
    upper.includes('QUOTA')
  ) {
    return {
      statusCode: 429,
      message:
        'AI quota temporarily reached. Please wait a moment or check your billing-enabled API key in Settings > Secrets.',
      errorCode: 'RESOURCE_EXHAUSTED',
      retryable: false,
    };
  }

  if (
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('403')
  ) {
    return {
      statusCode: 403,
      message:
        'Gemini API key was rejected. Please verify your key in Settings > Secrets.',
      errorCode: 'API_KEY_INVALID',
      retryable: false,
    };
  }

  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return {
      statusCode: 502,
      message: 'Configured Gemini model was not found.',
      errorCode: 'MODEL_NOT_FOUND',
      retryable: false,
    };
  }

  return {
    statusCode: 502,
    message: rawMessage,
    errorCode: 'UPSTREAM_ERROR',
    retryable: true,
  };
}

async function generateWithRetry(
  region: TakeawayRegion,
  categoryName: string,
  articles: CompactArticleInput[],
  apiKey?: string
): Promise<{ headlineSummary: string; bullets: string[] }> {
  const ai = getGeminiClient(apiKey);
  const prompt = buildCompactPrompt(region, categoryName, articles);
  const systemInstruction = buildSystemInstruction(region);

  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headlineSummary: {
                type: Type.STRING,
                description:
                  'One short sentence summarizing the key theme across the category.',
              },
              bullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  '3 to 5 concise bullet points summarizing the latest developments.',
              },
            },
            required: ['headlineSummary', 'bullets'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty response.');
      }

      return normalizeGeminiPayload(rawText);
    } catch (error) {
      lastError = error;
      const mapped = extractUpstreamError(error);
      if (!mapped.retryable || attempt >= maxAttempts) {
        const finalErr = new Error(mapped.message) as Error & {
          statusCode?: number;
          errorCode?: string;
        };
        finalErr.statusCode = mapped.statusCode;
        finalErr.errorCode = mapped.errorCode;
        throw finalErr;
      }
      await sleep(500 * attempt);
    }
  }

  throw lastError;
}

export async function getOrGenerateCategoryTakeaway(input: {
  region: TakeawayRegion;
  categoryId: string;
  categoryName: string;
  articles: Array<{
    title?: string;
    sourceName?: string;
    description?: string;
    snippet?: string;
  }>;
  forceRefresh?: boolean;
  apiKey?: string;
}): Promise<CategoryTakeawayData> {
  const compactArticles = compactArticlesForTakeaway(input.articles);
  if (compactArticles.length === 0) {
    const err = new Error(
      'At least one article headline is required to generate a takeaway.'
    ) as Error & { statusCode?: number; errorCode?: string };
    err.statusCode = 400;
    err.errorCode = 'EMPTY_ARTICLES';
    throw err;
  }

  const fingerprint = computeTakeawayFingerprint(
    input.region,
    input.categoryId,
    compactArticles
  );
  const cacheKey = `${input.region}:${input.categoryId}:${fingerprint}`;
  const nowMs = Date.now();

  if (!input.forceRefresh) {
    const cached = serverTakeawayCache.get(cacheKey);
    if (cached && cached.expiresAtMs > nowMs) {
      return {
        ...cached.data,
        cached: true,
      };
    }
  }

  const pending = inFlightTakeaways.get(cacheKey);
  if (pending) {
    const resolved = await pending;
    return {
      ...resolved,
      cached: true,
    };
  }

  const work = (async (): Promise<Omit<CategoryTakeawayData, 'cached'>> => {
    const result = await generateWithRetry(
      input.region,
      input.categoryName,
      compactArticles,
      input.apiKey
    );

    const generatedMs = Date.now();
    const expiresAtMs = generatedMs + TAKEAWAY_TTL_MS;
    const entry: Omit<CategoryTakeawayData, 'cached'> = {
      cacheKey,
      fingerprint,
      region: input.region,
      categoryId: input.categoryId,
      categoryName: input.categoryName,
      headlineSummary: result.headlineSummary,
      bullets: result.bullets,
      articleCount: compactArticles.length,
      generatedAt: new Date(generatedMs).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
    };

    pruneExpiredCache(generatedMs);
    serverTakeawayCache.set(cacheKey, { expiresAtMs, data: entry });
    return entry;
  })();

  inFlightTakeaways.set(cacheKey, work);
  try {
    const generated = await work;
    return {
      ...generated,
      cached: false,
    };
  } finally {
    inFlightTakeaways.delete(cacheKey);
  }
}
