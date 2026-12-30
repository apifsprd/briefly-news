import { NormalizedArticle, parseXmlToArticles } from '../feedParser';
import {
  safeFetchWithRedirectGuard,
  validateExternalHttpUrl,
} from '../ssrfGuard';
import { isAllowedFeedUrl } from './directory';
import {
  buildSyntheticCacheUrl,
  readStatelessCache,
  writeStatelessCache,
} from './httpCache';

export const FEED_CACHE_TTL_SECONDS = 300; // 5 minutes
const FEED_FETCH_TIMEOUT_MS = 7500;

const okHeaders = {
  'Content-Type': 'application/json',
  'Cache-Control': `public, max-age=${FEED_CACHE_TTL_SECONDS}, s-maxage=${FEED_CACHE_TTL_SECONDS}`,
};

const errorHeaders = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

export async function fetchFeedArticlesFromUpstream(params: {
  url: string;
  sourceId: string;
  sourceName: string;
  categoryId: string;
  categoryName: string;
  timeoutMs?: number;
}): Promise<NormalizedArticle[]> {
  const validatedUrl = validateExternalHttpUrl(params.url);
  if (!validatedUrl) {
    throw new Error('Invalid external feed URL.');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    params.timeoutMs ?? FEED_FETCH_TIMEOUT_MS
  );

  try {
    const response = await safeFetchWithRedirectGuard(validatedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BrieflyReader/1.0)',
        Accept:
          'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Publisher responded with HTTP ${response.status}`);
    }

    const xmlData = await response.text();
    return parseXmlToArticles(xmlData, {
      sourceId: params.sourceId,
      sourceName: params.sourceName,
      categoryId: params.categoryId,
      categoryName: params.categoryName,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function handleFeedRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  const reqUrl = new URL(request.url);
  const urlParams = reqUrl.searchParams;
  const feedUrl = (urlParams.get('url') || '').trim();
  const sourceId = (urlParams.get('sourceId') || 'unknown').trim();
  const sourceName = (urlParams.get('sourceName') || 'Unknown Source').trim();
  const categoryId = (urlParams.get('categoryId') || 'general').trim();
  const categoryName = (urlParams.get('categoryName') || 'General').trim();
  const forceRefresh = urlParams.get('refresh') === '1';

  if (!feedUrl) {
    return new Response(
      JSON.stringify({
        status: 'error',
        message: 'Missing feed URL parameter.',
      }),
      { status: 400, headers: errorHeaders }
    );
  }

  const validatedUrl = validateExternalHttpUrl(feedUrl);
  if (!validatedUrl || !isAllowedFeedUrl(feedUrl)) {
    return new Response(
      JSON.stringify({
        status: 'error',
        message: 'Feed URL is not in the configured directory.',
      }),
      { status: 403, headers: errorHeaders }
    );
  }

  const cacheKeyUrl = buildSyntheticCacheUrl(
    request.url,
    `/v1/feed?url=${encodeURIComponent(feedUrl)}&sourceId=${encodeURIComponent(sourceId)}`
  );

  if (!forceRefresh) {
    const cached = await readStatelessCache(cacheKeyUrl);
    if (cached) {
      const body = await cached.text();
      return new Response(body, {
        status: 200,
        headers: { ...okHeaders, 'X-Briefly-Cache': 'HIT' },
      });
    }
  }

  try {
    const items = await fetchFeedArticlesFromUpstream({
      url: feedUrl,
      sourceId,
      sourceName,
      categoryId,
      categoryName,
    });

    const payload = JSON.stringify({ status: 'ok', items });
    await writeStatelessCache(cacheKeyUrl, payload, FEED_CACHE_TTL_SECONDS);

    return new Response(payload, {
      status: 200,
      headers: { ...okHeaders, 'X-Briefly-Cache': 'MISS' },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unable to fetch RSS feed.';
    return new Response(JSON.stringify({ status: 'error', message }), {
      status: 502,
      headers: errorHeaders,
    });
  }
}
