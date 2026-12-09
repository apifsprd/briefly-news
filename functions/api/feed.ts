import rssGlobal from '../../public/rss.json';
import rssId from '../../public/rss-id.json';
import { parseXmlToArticles } from '../../shared/feedParser';
import {
  safeFetchWithRedirectGuard,
  validateExternalHttpUrl,
} from '../../shared/ssrfGuard';

interface Env {}

interface PagesContext<TEnv = Env> {
  request: Request;
  env: TEnv;
}

type PagesFunction<TEnv = Env> = (
  context: PagesContext<TEnv>
) => Promise<Response> | Response;

const ALLOWED_FEED_URLS = new Set<string>(
  [...(rssGlobal.categories || []), ...(rssId.categories || [])].flatMap(
    (category) => (category.feeds || []).map((feed) => feed.url.trim())
  )
);

const okHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
  'Cache-Control': 'public, max-age=60, s-maxage=60',
};

const errorHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

export const onRequestOptions: PagesFunction<Env> = async () => {
  return new Response(null, { status: 204, headers: okHeaders });
};

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const urlParams = new URL(context.request.url).searchParams;
  const feedUrl = (urlParams.get('url') || '').trim();
  const sourceId = urlParams.get('sourceId') || 'unknown';
  const sourceName = urlParams.get('sourceName') || 'Unknown Source';
  const categoryId = urlParams.get('categoryId') || 'general';
  const categoryName = urlParams.get('categoryName') || 'General';

  if (!feedUrl) {
    return new Response(
      JSON.stringify({ status: 'error', message: 'Missing feed URL parameter.' }),
      { status: 400, headers: errorHeaders }
    );
  }

  const validatedUrl = validateExternalHttpUrl(feedUrl);
  if (!validatedUrl) {
    return new Response(
      JSON.stringify({ status: 'error', message: 'Invalid feed URL.' }),
      { status: 400, headers: errorHeaders }
    );
  }

  if (ALLOWED_FEED_URLS.size > 0 && !ALLOWED_FEED_URLS.has(feedUrl)) {
    return new Response(
      JSON.stringify({
        status: 'error',
        message: 'Feed URL is not in the configured directory.',
      }),
      { status: 403, headers: errorHeaders }
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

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
      throw new Error(`Failed to fetch RSS: ${response.status}`);
    }

    const xmlData = await response.text();
    const items = parseXmlToArticles(xmlData, {
      sourceId,
      sourceName,
      categoryId,
      categoryName,
    });

    return new Response(
      JSON.stringify({ status: 'ok', items }),
      { status: 200, headers: okHeaders }
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unable to fetch feed.';
    return new Response(
      JSON.stringify({ status: 'error', message }),
      { status: 502, headers: errorHeaders }
    );
  } finally {
    clearTimeout(timeoutId);
  }
};
