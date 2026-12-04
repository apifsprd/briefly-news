interface Env {}

interface PagesContext<TEnv = Env> {
  request: Request;
  env: TEnv;
  next: () => Promise<Response>;
}

type PagesMiddleware<TEnv = Env> = (
  context: PagesContext<TEnv>
) => Promise<Response>;

const DEFAULT_OG_IMAGE_PATH = '/assets/aistudio/Briefly_5e3741af.png';
const DEFAULT_SITE_TITLE = 'Briefly — Official RSS News';
const DEFAULT_SITE_DESCRIPTION =
  'Briefly delivers news through ethical extraction, sourcing exclusively from official RSS feeds to ensure credibility.';

const STATIC_EXT_REGEX =
  /\.(?:js|mjs|css|png|jpe?g|webp|gif|svg|ico|json|xml|txt|woff2?|ttf|eot|map)$/i;

interface SharedStoryMeta {
  title: string;
  description: string;
  imageUrl?: string;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function validateHttpUrl(raw: unknown): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return undefined;
}

function validateImageUrl(raw: unknown): string | undefined {
  const url = validateHttpUrl(raw);
  if (!url) return undefined;
  const lower = url.toLowerCase();
  if (
    lower.includes('feedburner.com') ||
    lower.includes('doubleclick.net') ||
    lower.includes('1x1') ||
    lower.includes('/pixel') ||
    lower.includes('stat.') ||
    lower.endsWith('.svg')
  ) {
    return undefined;
  }
  return url;
}

function decodeBase64UrlUtf8(token: string): string {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLength);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function parseSharedStory(rawStory: string | null): SharedStoryMeta | null {
  if (!rawStory || rawStory.length > 4096) return null;
  try {
    const decoded = decodeBase64UrlUtf8(rawStory);
    const parsed = JSON.parse(decoded) as Record<string, unknown>;
    const title =
      typeof parsed.t === 'string' ? parsed.t.trim().slice(0, 180) : '';
    const link = validateHttpUrl(parsed.u);
    if (!title || !link) return null;

    const description =
      typeof parsed.d === 'string' && parsed.d.trim()
        ? parsed.d.trim().slice(0, 280)
        : DEFAULT_SITE_DESCRIPTION;

    const imageUrl = validateImageUrl(parsed.i);

    return {
      title,
      description,
      ...(imageUrl ? { imageUrl } : {}),
    };
  } catch {
    return null;
  }
}

function replaceMetaByAttr(
  html: string,
  attr: 'property' | 'name',
  key: string,
  content: string
): string {
  const safeContent = escapeHtmlAttr(content);
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(
    `<meta\\b[^>]*\\b${attr}=["']${escapedKey}["'][^>]*>`,
    'i'
  );
  const tag = `<meta ${attr}="${key}" content="${safeContent}" />`;
  if (regex.test(html)) {
    return html.replace(regex, tag);
  }
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

function removeMetaByAttr(
  html: string,
  attr: 'property' | 'name',
  key: string
): string {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(
    `\\s*<meta\\b[^>]*\\b${attr}=["']${escapedKey}["'][^>]*>`,
    'gi'
  );
  return html.replace(regex, '');
}

function injectOpenGraphHtml(html: string, requestUrl: URL): string {
  const origin = requestUrl.origin;
  const defaultOgImage = `${origin}${DEFAULT_OG_IMAGE_PATH}`;
  const pageUrl = requestUrl.toString();

  const story = parseSharedStory(requestUrl.searchParams.get('story'));

  const pageTitle = story ? `${story.title} — Briefly` : DEFAULT_SITE_TITLE;
  const ogTitle = story ? story.title : DEFAULT_SITE_TITLE;
  const ogDescription = story ? story.description : DEFAULT_SITE_DESCRIPTION;
  const ogType = story ? 'article' : 'website';
  const hasArticleImage = Boolean(story?.imageUrl);
  const ogImage = hasArticleImage
    ? `${origin}/api/og-image?url=${encodeURIComponent(story!.imageUrl!)}`
    : defaultOgImage;
  const ogImageAlt = hasArticleImage
    ? story!.title
    : 'Briefly — Your Daily Brief, Straight From The Sources.';

  let nextHtml = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlAttr(pageTitle)}</title>`
  );

  nextHtml = replaceMetaByAttr(nextHtml, 'name', 'description', ogDescription);
  nextHtml = replaceMetaByAttr(nextHtml, 'property', 'og:type', ogType);
  nextHtml = replaceMetaByAttr(nextHtml, 'property', 'og:site_name', 'Briefly');
  nextHtml = replaceMetaByAttr(nextHtml, 'property', 'og:title', ogTitle);
  nextHtml = replaceMetaByAttr(
    nextHtml,
    'property',
    'og:description',
    ogDescription
  );
  nextHtml = replaceMetaByAttr(nextHtml, 'property', 'og:url', pageUrl);
  nextHtml = replaceMetaByAttr(nextHtml, 'property', 'og:image', ogImage);
  nextHtml = replaceMetaByAttr(nextHtml, 'property', 'og:image:url', ogImage);

  if (ogImage.startsWith('https://')) {
    nextHtml = replaceMetaByAttr(
      nextHtml,
      'property',
      'og:image:secure_url',
      ogImage
    );
  } else {
    nextHtml = removeMetaByAttr(nextHtml, 'property', 'og:image:secure_url');
  }

  nextHtml = replaceMetaByAttr(
    nextHtml,
    'property',
    'og:image:alt',
    ogImageAlt
  );

  if (hasArticleImage) {
    nextHtml = removeMetaByAttr(nextHtml, 'property', 'og:image:type');
    nextHtml = removeMetaByAttr(nextHtml, 'property', 'og:image:width');
    nextHtml = removeMetaByAttr(nextHtml, 'property', 'og:image:height');
  } else {
    nextHtml = replaceMetaByAttr(
      nextHtml,
      'property',
      'og:image:type',
      'image/png'
    );
    nextHtml = replaceMetaByAttr(nextHtml, 'property', 'og:image:width', '1200');
    nextHtml = replaceMetaByAttr(nextHtml, 'property', 'og:image:height', '630');
  }

  nextHtml = replaceMetaByAttr(
    nextHtml,
    'name',
    'twitter:card',
    'summary_large_image'
  );
  nextHtml = replaceMetaByAttr(nextHtml, 'name', 'twitter:title', ogTitle);
  nextHtml = replaceMetaByAttr(
    nextHtml,
    'name',
    'twitter:description',
    ogDescription
  );
  nextHtml = replaceMetaByAttr(nextHtml, 'name', 'twitter:url', pageUrl);
  nextHtml = replaceMetaByAttr(nextHtml, 'name', 'twitter:image', ogImage);
  nextHtml = replaceMetaByAttr(
    nextHtml,
    'name',
    'twitter:image:alt',
    ogImageAlt
  );

  const canonicalTag = `<link rel="canonical" href="${escapeHtmlAttr(pageUrl)}" />`;
  if (/<link\b[^>]*rel=["']canonical["'][^>]*>/i.test(nextHtml)) {
    nextHtml = nextHtml.replace(
      /<link\b[^>]*rel=["']canonical["'][^>]*>/i,
      canonicalTag
    );
  } else {
    nextHtml = nextHtml.replace('</head>', `    ${canonicalTag}\n  </head>`);
  }

  return nextHtml;
}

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
  const updatedHtml = injectOpenGraphHtml(html, url);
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
