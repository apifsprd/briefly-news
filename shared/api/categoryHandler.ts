import { deduplicateArticles, NormalizedArticle } from '../feedParser';
import {
  getDirectoryForRegion,
  getSourcesForCategory,
  RegionCode,
} from './directory';
import { fetchFeedArticlesFromUpstream } from './feedHandler';
import {
  buildSyntheticCacheUrl,
  readStatelessCache,
  writeStatelessCache,
} from './httpCache';

export const CATEGORY_CHUNK_SIZE = 15;
export const CATEGORY_CACHE_TTL_SECONDS = 300; // 5 minutes

export interface CategoryChunkPayload {
  status: 'ok';
  region: RegionCode;
  categoryId: string;
  chunk: number;
  totalChunks: number;
  totalSources: number;
  articles: Array<NormalizedArticle & { region: RegionCode }>;
  failedSources: string[];
  cachedAt: string;
}

const okHeaders = {
  'Content-Type': 'application/json',
  'Cache-Control': `public, max-age=${CATEGORY_CACHE_TTL_SECONDS}, s-maxage=${CATEGORY_CACHE_TTL_SECONDS}`,
};

const errorHeaders = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

export function isValidCategoryForRegion(
  region: RegionCode,
  categoryId: string
): boolean {
  if (categoryId === 'all') return true;
  const dir = getDirectoryForRegion(region);
  return (dir.categories || []).some((cat) => cat.id === categoryId);
}

export function getCategoryDisplayName(
  region: RegionCode,
  categoryId: string
): string {
  if (categoryId === 'all') {
    return region === 'ID' ? 'Ringkasan Utama' : 'Daily Brief';
  }
  const dir = getDirectoryForRegion(region);
  return (
    (dir.categories || []).find((cat) => cat.id === categoryId)?.name ||
    categoryId
  );
}

export async function fetchCategoryChunk(params: {
  region: RegionCode;
  categoryId: string;
  chunk: number;
  requestUrl: string;
  forceRefresh?: boolean;
}): Promise<{ payload: CategoryChunkPayload; cacheHit: boolean }> {
  const { region, categoryId, chunk, requestUrl, forceRefresh } = params;
  const allSources = getSourcesForCategory(region, categoryId);
  const totalSources = allSources.length;
  const totalChunks = Math.max(
    1,
    Math.ceil(totalSources / CATEGORY_CHUNK_SIZE)
  );
  const safeChunk = Math.max(0, Math.min(chunk, totalChunks - 1));

  const cacheKeyUrl = buildSyntheticCacheUrl(
    requestUrl,
    `/v1/category/${region}/${encodeURIComponent(categoryId)}/${safeChunk}`
  );

  if (!forceRefresh) {
    const cached = await readStatelessCache(cacheKeyUrl);
    if (cached) {
      try {
        const parsed = (await cached.json()) as CategoryChunkPayload;
        if (parsed && parsed.status === 'ok' && Array.isArray(parsed.articles)) {
          return { payload: parsed, cacheHit: true };
        }
      } catch {
        // Fall through to live fetch
      }
    }
  }

  const start = safeChunk * CATEGORY_CHUNK_SIZE;
  const chunkSources = allSources.slice(start, start + CATEGORY_CHUNK_SIZE);

  const settled = await Promise.allSettled(
    chunkSources.map((src) =>
      fetchFeedArticlesFromUpstream({
        url: src.url,
        sourceId: src.id,
        sourceName: src.name,
        categoryId: src.categoryId,
        categoryName: src.categoryName,
        timeoutMs: 7000,
      })
    )
  );

  const rawArticles: Array<NormalizedArticle & { region: RegionCode }> = [];
  const failedSources: string[] = [];

  settled.forEach((result, idx) => {
    if (result.status === 'fulfilled') {
      for (const item of result.value) {
        rawArticles.push({ ...item, region });
      }
    } else {
      failedSources.push(chunkSources[idx].name);
    }
  });

  const articles = deduplicateArticles(rawArticles);
  const payload: CategoryChunkPayload = {
    status: 'ok',
    region,
    categoryId,
    chunk: safeChunk,
    totalChunks,
    totalSources,
    articles,
    failedSources,
    cachedAt: new Date().toISOString(),
  };

  if (articles.length > 0) {
    await writeStatelessCache(
      cacheKeyUrl,
      JSON.stringify(payload),
      CATEGORY_CACHE_TTL_SECONDS
    );
  }

  return { payload, cacheHit: false };
}

/**
 * Fetches server-side articles for a category (or curated Front Page 'all'),
 * reusing the 5-minute stateless category cache. Used by /api/takeaways so the
 * server never trusts client-supplied article arrays.
 */
export async function fetchCategoryArticlesForTakeaway(params: {
  region: RegionCode;
  categoryId: string;
  requestUrl: string;
}): Promise<Array<NormalizedArticle & { region: RegionCode }>> {
  const { region, categoryId, requestUrl } = params;
  const first = await fetchCategoryChunk({
    region,
    categoryId,
    chunk: 0,
    requestUrl,
  });

  const combined = [...first.payload.articles];

  // For 'all' (Daily Brief), fetch chunk 1 as well (if present) so all desks are represented
  // while staying comfortably under Cloudflare Workers' 50-subrequest limit.
  if (categoryId === 'all' && first.payload.totalChunks > 1) {
    const second = await fetchCategoryChunk({
      region,
      categoryId,
      chunk: 1,
      requestUrl,
    });
    combined.push(...second.payload.articles);
  }

  const deduped = deduplicateArticles(combined);

  // For 'all' Daily Brief, pick at least 1 newest story per category for cross-desk coverage
  if (categoryId === 'all') {
    const dir = getDirectoryForRegion(region);
    const picked: Array<NormalizedArticle & { region: RegionCode }> = [];
    const seenIds = new Set<string>();

    for (const cat of dir.categories || []) {
      const newest = deduped.find(
        (a) => a.categoryId === cat.id && !seenIds.has(a.id)
      );
      if (newest) {
        picked.push(newest);
        seenIds.add(newest.id);
      }
    }

    for (const art of deduped) {
      if (picked.length >= 15) break;
      if (seenIds.has(art.id)) continue;
      picked.push(art);
      seenIds.add(art.id);
    }

    return picked.sort((a, b) => b.timestamp - a.timestamp);
  }

  return deduped;
}

export async function handleCategoryRequest(
  request: Request
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  const url = new URL(request.url);
  const regionParam = (url.searchParams.get('region') || '').toUpperCase();
  const region: RegionCode | null =
    regionParam === 'ID' ? 'ID' : regionParam === 'GLOBAL' ? 'GLOBAL' : null;
  const categoryId = (url.searchParams.get('category') || '').trim();
  const chunkRaw = Number(url.searchParams.get('chunk') || '0');
  const chunk =
    Number.isInteger(chunkRaw) && chunkRaw >= 0 ? chunkRaw : 0;
  const forceRefresh = url.searchParams.get('refresh') === '1';

  if (!region || !categoryId || !isValidCategoryForRegion(region, categoryId)) {
    return new Response(
      JSON.stringify({
        status: 'error',
        message: 'Invalid region or category parameter.',
      }),
      { status: 400, headers: errorHeaders }
    );
  }

  try {
    const { payload, cacheHit } = await fetchCategoryChunk({
      region,
      categoryId,
      chunk,
      requestUrl: request.url,
      forceRefresh,
    });

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        ...okHeaders,
        'X-Briefly-Cache': cacheHit ? 'HIT' : 'MISS',
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to aggregate category feeds.';
    return new Response(JSON.stringify({ status: 'error', message }), {
      status: 502,
      headers: errorHeaders,
    });
  }
}
