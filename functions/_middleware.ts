import { injectOpenGraphHtml } from '../shared/ogMeta';

interface Env {}

interface PagesContext<TEnv = Env> {
  request: Request;
  env: TEnv;
  next: () => Promise<Response>;
}

type PagesMiddleware<TEnv = Env> = (
  context: PagesContext<TEnv>
) => Promise<Response>;

const STATIC_EXT_REGEX =
  /\.(?:js|mjs|css|png|jpe?g|webp|gif|svg|ico|json|xml|txt|woff2?|ttf|eot|map|webmanifest)$/i;

export const onRequest: PagesMiddleware<Env> = async (context) => {
  const { request } = context;
  const url = new URL(request.url);

  if (
    (request.method !== 'GET' && request.method !== 'HEAD') ||
    url.pathname.startsWith('/api/') ||
    STATIC_EXT_REGEX.test(url.pathname)
  ) {
    return context.next();
  }

  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';
  if (response.status !== 200 || !contentType.includes('text/html')) {
    return response;
  }

  const html = await response.text();
  const updatedHtml = injectOpenGraphHtml(html, {
    origin: url.origin,
    pageUrl: url.toString(),
    storyParam: url.searchParams.get('story'),
  });
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('etag');
  headers.set('Cache-Control', 'public, max-age=60, s-maxage=60');

  return new Response(request.method === 'HEAD' ? null : updatedHtml, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
