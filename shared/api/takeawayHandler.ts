import { generateCategoryTakeawayFromArticles } from '../../server/takeawayService';
import {
  CategoryTakeawayData,
  TAKEAWAY_TTL_SECONDS,
  TakeawayApiRequest,
} from '../takeaways';
import {
  fetchCategoryArticlesForTakeaway,
  getCategoryDisplayName,
  isValidCategoryForRegion,
} from './categoryHandler';
import {
  buildSyntheticCacheUrl,
  readStatelessCache,
  writeStatelessCache,
} from './httpCache';

export interface TakeawayHandlerEnv {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  APP_URL?: string;
}

const jsonHeaders = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  Vary: 'Origin',
};

function normalizeOrigin(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

function isLocalhostOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  } catch {
    return false;
  }
}

export function isSameOriginRequest(
  request: Request,
  configuredAppUrl?: string
): boolean {
  const expectedOrigins = new Set<string>();
  const reqOrigin = normalizeOrigin(request.url);
  if (reqOrigin) expectedOrigins.add(reqOrigin);

  const envOrigin = normalizeOrigin(configuredAppUrl);
  if (envOrigin) expectedOrigins.add(envOrigin);

  const headerOrigin = normalizeOrigin(request.headers.get('origin'));
  const refererOrigin = normalizeOrigin(request.headers.get('referer'));
  const callerOrigin = headerOrigin || refererOrigin;

  if (!callerOrigin) {
    return false;
  }

  if (expectedOrigins.has(callerOrigin)) {
    return true;
  }

  // Allow localhost <-> 127.0.0.1 alias during local development
  if (
    reqOrigin &&
    isLocalhostOrigin(reqOrigin) &&
    isLocalhostOrigin(callerOrigin)
  ) {
    return true;
  }

  return false;
}

export async function handleTakeawayRequest(
  request: Request,
  env?: TakeawayHandlerEnv
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 405, headers: jsonHeaders });
  }

  if (request.method !== 'POST') {
    return new Response(
      JSON.stringify({
        status: 'error',
        code: 'METHOD_NOT_ALLOWED',
        message: 'Only POST is allowed for takeaway generation.',
      }),
      { status: 405, headers: jsonHeaders }
    );
  }

  const configuredAppUrl =
    env?.APP_URL ||
    (typeof process !== 'undefined' ? process.env?.APP_URL : undefined);

  if (!isSameOriginRequest(request, configuredAppUrl)) {
    return new Response(
      JSON.stringify({
        status: 'error',
        code: 'FORBIDDEN_ORIGIN',
        message: 'Cross-origin requests are not allowed for AI takeaways.',
      }),
      { status: 403, headers: jsonHeaders }
    );
  }

  let body: Partial<TakeawayApiRequest>;
  try {
    body = (await request.json()) as Partial<TakeawayApiRequest>;
  } catch {
    return new Response(
      JSON.stringify({
        status: 'error',
        code: 'INVALID_JSON',
        message: 'Invalid JSON request body.',
      }),
      { status: 400, headers: jsonHeaders }
    );
  }

  const region =
    body.region === 'GLOBAL' ? 'GLOBAL' : body.region === 'ID' ? 'ID' : null;
  const categoryId =
    typeof body.categoryId === 'string'
      ? body.categoryId.trim().slice(0, 64)
      : '';

  if (!region || !categoryId || !isValidCategoryForRegion(region, categoryId)) {
    return new Response(
      JSON.stringify({
        status: 'error',
        code: 'INVALID_REQUEST',
        message: 'A valid region and categoryId are required.',
      }),
      { status: 400, headers: jsonHeaders }
    );
  }

  // Stateless 30-minute shared cache (Cloudflare caches.default + Express memory)
  const cacheKeyUrl = buildSyntheticCacheUrl(
    request.url,
    `/v1/takeaways/${region}/${encodeURIComponent(categoryId)}`
  );

  const cachedResponse = await readStatelessCache(cacheKeyUrl);
  if (cachedResponse) {
    try {
      const cachedTakeaway = (await cachedResponse.json()) as CategoryTakeawayData;
      const expiresMs = Date.parse(cachedTakeaway.expiresAt);
      if (
        cachedTakeaway &&
        cachedTakeaway.headlineSummary &&
        Array.isArray(cachedTakeaway.bullets) &&
        cachedTakeaway.bullets.length > 0 &&
        Number.isFinite(expiresMs) &&
        expiresMs > Date.now()
      ) {
        return new Response(
          JSON.stringify({
            status: 'ok',
            takeaway: {
              ...cachedTakeaway,
              cached: true,
            },
          }),
          {
            status: 200,
            headers: { ...jsonHeaders, 'X-Briefly-Cache': 'HIT' },
          }
        );
      }
    } catch {
      // Fall through to regenerate
    }
  }

  try {
    // Always source articles server-side from configured official RSS feeds
    const articles = await fetchCategoryArticlesForTakeaway({
      region,
      categoryId,
      requestUrl: request.url,
    });

    const categoryName = getCategoryDisplayName(region, categoryId);
    const takeaway = await generateCategoryTakeawayFromArticles({
      region,
      categoryId,
      categoryName,
      articles,
      apiKey: env?.GEMINI_API_KEY,
      model: env?.GEMINI_MODEL,
    });

    await writeStatelessCache(
      cacheKeyUrl,
      JSON.stringify(takeaway),
      TAKEAWAY_TTL_SECONDS
    );

    return new Response(
      JSON.stringify({
        status: 'ok',
        takeaway,
      }),
      {
        status: 200,
        headers: { ...jsonHeaders, 'X-Briefly-Cache': 'MISS' },
      }
    );
  } catch (error: unknown) {
    const errObj = error as {
      statusCode?: number;
      errorCode?: string;
      message?: string;
    };
    const statusCode =
      typeof errObj?.statusCode === 'number' ? errObj.statusCode : 502;
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to generate category takeaway.';

    return new Response(
      JSON.stringify({
        status: 'error',
        code: errObj?.errorCode || 'TAKEAWAY_ERROR',
        message,
      }),
      { status: statusCode, headers: jsonHeaders }
    );
  }
}
