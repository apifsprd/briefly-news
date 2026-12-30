import { GoogleGenAI, Type } from '@google/genai';
import {
  CategoryTakeawayData,
  CompactArticleInput,
  compactArticlesForTakeaway,
  computeTakeawayFingerprint,
  TAKEAWAY_TTL_MS,
  TakeawayBullet,
  TakeawayCitation,
  TakeawayRegion,
} from '../shared/takeaways';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash-lite';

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

export function resolveGeminiModel(overrideModel?: string): string {
  const fromOverride = (overrideModel || '').trim();
  if (fromOverride) return fromOverride;
  if (typeof process !== 'undefined' && process.env?.GEMINI_MODEL) {
    const envModel = process.env.GEMINI_MODEL.trim();
    if (envModel) return envModel;
  }
  return DEFAULT_GEMINI_MODEL;
}

function getGeminiClient(overrideKey?: string): GoogleGenAI {
  const apiKey = resolveApiKey(overrideKey);
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in your environment variables.'
    ) as Error & { statusCode?: number; errorCode?: string };
    err.statusCode = 503;
    err.errorCode = 'API_KEY_MISSING';
    throw err;
  }

  if (!cachedAiClient || cachedApiKeyUsed !== apiKey) {
    cachedAiClient = new GoogleGenAI({ apiKey });
    cachedApiKeyUsed = apiKey;
  }

  return cachedAiClient;
}

interface RawGeminiBullet {
  text?: unknown;
  sourceIndices?: unknown;
}

interface GeminiTakeawayJson {
  headlineSummary?: unknown;
  bullets?: unknown;
}

function buildCompactPrompt(
  region: TakeawayRegion,
  categoryId: string,
  categoryName: string,
  articles: CompactArticleInput[]
): string {
  const lines = articles.map((article, idx) => {
    const deskPart =
      categoryId === 'all' && article.categoryName
        ? ` | ${article.categoryName}`
        : '';
    const snippetPart = article.snippet ? ` — ${article.snippet}` : '';
    return `[${idx + 1}] (${article.sourceName}${deskPart}) ${article.title}${snippetPart}`;
  });

  const langHint = region === 'ID' ? 'Indonesian' : 'English';
  const scopeLabel =
    categoryId === 'all'
      ? `Daily Brief across top desks (${region}, ${langHint})`
      : `Category: ${categoryName} (${region}, ${langHint})`;

  return `${scopeLabel}\nNumbered headlines:\n${lines.join('\n')}`;
}

function buildSystemInstruction(
  region: TakeawayRegion,
  categoryId: string
): string {
  const isDailyBrief = categoryId === 'all';

  if (region === 'ID') {
    return [
      'Anda adalah editor berita ringkas untuk pembaca sibuk.',
      isDailyBrief
        ? 'Buat Ringkasan Utama lintas rubrik hanya berdasarkan daftar berita bernomor yang diberikan, dalam Bahasa Indonesia yang baku, padat, dan netral.'
        : 'Buat ringkasan kategori hanya berdasarkan daftar berita bernomor yang diberikan, dalam Bahasa Indonesia yang baku, padat, dan netral.',
      'Output wajib berupa JSON sesuai skema:',
      '- headlineSummary: 1 kalimat pendek (maksimal 18 kata) yang merangkum benang merah berita.',
      '- bullets: tepat 3 hingga 5 objek poin dengan field text (maksimal 26 kata) dan sourceIndices (array angka 1 sampai N yang merujuk pada nomor berita pendukung poin tersebut, minimal 1 dan maksimal 2 nomor).',
      'Jangan mengarang fakta di luar teks yang diberikan, dan hindari kalimat pembuka atau penutup.',
    ].join(' ');
  }

  return [
    'You are a concise news desk editor.',
    isDailyBrief
      ? 'Synthesize the numbered cross-desk headlines into an executive Daily Brief in crisp, neutral English.'
      : 'Synthesize the numbered category headlines into an executive briefing in crisp, neutral English.',
    'Return strict JSON matching the schema:',
    '- headlineSummary: 1 short sentence (max 18 words) capturing the overarching theme.',
    '- bullets: 3 to 5 bullet objects, each with text (max 26 words) and sourceIndices (array of 1 to 2 integers from 1..N referencing the supporting numbered headlines).',
    'Only rely on the provided text. Do not invent facts or include filler commentary.',
  ].join(' ');
}

function toCitation(article: CompactArticleInput): TakeawayCitation | null {
  if (!article.link) return null;
  return {
    title: article.title,
    link: article.link,
    sourceName: article.sourceName,
    categoryName: article.categoryName || 'News',
    pubDate: article.pubDate || '',
    description: article.snippet || article.title,
    ...(article.imageUrl ? { imageUrl: article.imageUrl } : {}),
  };
}

function normalizeGeminiPayload(
  rawText: string,
  articles: CompactArticleInput[]
): {
  headlineSummary: string;
  bullets: TakeawayBullet[];
} {
  const parsed = JSON.parse(rawText) as GeminiTakeawayJson;
  const headlineSummary =
    typeof parsed.headlineSummary === 'string'
      ? parsed.headlineSummary.replace(/\s+/g, ' ').trim()
      : '';

  const bullets: TakeawayBullet[] = [];
  if (Array.isArray(parsed.bullets)) {
    for (const rawItem of parsed.bullets.slice(0, 5)) {
      if (typeof rawItem === 'string') {
        const text = rawItem.replace(/\s+/g, ' ').trim();
        if (text) bullets.push({ text, citations: [] });
        continue;
      }

      if (rawItem && typeof rawItem === 'object') {
        const obj = rawItem as RawGeminiBullet;
        const text =
          typeof obj.text === 'string'
            ? obj.text.replace(/\s+/g, ' ').trim()
            : '';
        if (!text) continue;

        const citations: TakeawayCitation[] = [];
        const seenLinks = new Set<string>();
        if (Array.isArray(obj.sourceIndices)) {
          for (const rawIdx of obj.sourceIndices) {
            const num = Number(rawIdx);
            if (!Number.isInteger(num) || num < 1 || num > articles.length) {
              continue;
            }
            const citation = toCitation(articles[num - 1]);
            if (!citation || seenLinks.has(citation.link)) continue;
            seenLinks.add(citation.link);
            citations.push(citation);
            if (citations.length >= 2) break;
          }
        }

        bullets.push({ text, citations });
      }
    }
  }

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
        'AI quota temporarily reached. Please wait a moment and try again.',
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
      message: 'Gemini API key was rejected. Please verify your server key.',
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
  categoryId: string,
  categoryName: string,
  articles: CompactArticleInput[],
  options?: { apiKey?: string; model?: string }
): Promise<{ headlineSummary: string; bullets: TakeawayBullet[] }> {
  const ai = getGeminiClient(options?.apiKey);
  const model = resolveGeminiModel(options?.model);
  const prompt = buildCompactPrompt(region, categoryId, categoryName, articles);
  const systemInstruction = buildSystemInstruction(region, categoryId);

  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headlineSummary: {
                type: Type.STRING,
                description:
                  'One short sentence summarizing the key theme across the provided headlines.',
              },
              bullets: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: {
                      type: Type.STRING,
                      description:
                        'Concise takeaway point (max 26 words) capturing a key development.',
                    },
                    sourceIndices: {
                      type: Type.ARRAY,
                      items: { type: Type.INTEGER },
                      description:
                        '1 to 2 1-based indices referencing the numbered source headlines that support this point.',
                    },
                  },
                  required: ['text', 'sourceIndices'],
                },
                description:
                  '3 to 5 concise bullet points with supporting source indices.',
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

      return normalizeGeminiPayload(rawText, articles);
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

export async function generateCategoryTakeawayFromArticles(input: {
  region: TakeawayRegion;
  categoryId: string;
  categoryName: string;
  articles: Array<{
    title?: string;
    sourceName?: string;
    description?: string;
    snippet?: string;
    link?: string;
    categoryName?: string;
    pubDate?: string;
    imageUrl?: string;
  }>;
  apiKey?: string;
  model?: string;
}): Promise<CategoryTakeawayData> {
  const compactArticles = compactArticlesForTakeaway(input.articles);
  if (compactArticles.length === 0) {
    const err = new Error(
      'No articles are currently available to summarize for this section.'
    ) as Error & { statusCode?: number; errorCode?: string };
    err.statusCode = 404;
    err.errorCode = 'EMPTY_ARTICLES';
    throw err;
  }

  const fingerprint = computeTakeawayFingerprint(
    input.region,
    input.categoryId,
    compactArticles
  );
  const cacheKey = `${input.region}:${input.categoryId}:${fingerprint}`;
  const inFlightKey = `${input.region}:${input.categoryId}`;

  const pending = inFlightTakeaways.get(inFlightKey);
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
      input.categoryId,
      input.categoryName,
      compactArticles,
      { apiKey: input.apiKey, model: input.model }
    );

    const generatedMs = Date.now();
    const expiresAtMs = generatedMs + TAKEAWAY_TTL_MS;
    return {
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
  })();

  inFlightTakeaways.set(inFlightKey, work);
  try {
    const generated = await work;
    return {
      ...generated,
      cached: false,
    };
  } finally {
    inFlightTakeaways.delete(inFlightKey);
  }
}
