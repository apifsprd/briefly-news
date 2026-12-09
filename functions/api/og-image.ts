import { DEFAULT_OG_IMAGE_PATH } from '../../shared/ogMeta';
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

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

async function serveDefaultOgImage(requestUrl: string): Promise<Response> {
  const fallbackUrl = new URL(DEFAULT_OG_IMAGE_PATH, requestUrl);
  const res = await fetch(fallbackUrl.toString());
  const headers = new Headers();
  headers.set('Content-Type', 'image/png');
  headers.set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
  headers.set('Access-Control-Allow-Origin', '*');
  return new Response(res.body, { status: 200, headers });
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const reqUrl = new URL(context.request.url);
  const targetUrl = validateExternalHttpUrl(reqUrl.searchParams.get('url'));

  if (!targetUrl) {
    return serveDefaultOgImage(context.request.url);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);

  try {
    const upstream = await safeFetchWithRedirectGuard(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'image/jpeg,image/png,image/webp,image/gif;q=0.9,*/*;q=0.8',
      },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      return serveDefaultOgImage(context.request.url);
    }

    const rawType = (upstream.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase();

    if (!ALLOWED_IMAGE_TYPES.has(rawType)) {
      return serveDefaultOgImage(context.request.url);
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > MAX_IMAGE_BYTES) {
      return serveDefaultOgImage(context.request.url);
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      return serveDefaultOgImage(context.request.url);
    }

    const headers = new Headers();
    headers.set(
      'Content-Type',
      rawType === 'image/jpg' ? 'image/jpeg' : rawType
    );
    headers.set('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('X-Content-Type-Options', 'nosniff');

    return new Response(buffer, { status: 200, headers });
  } catch {
    return serveDefaultOgImage(context.request.url);
  } finally {
    clearTimeout(timeoutId);
  }
};
