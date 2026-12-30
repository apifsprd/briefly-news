import { isAllowedPublisherArticleUrl } from './api/directory';
import { validateImageCandidate } from './feedParser';

export const DEFAULT_OG_IMAGE_PATH = '/og-default.png';
export const DEFAULT_SITE_TITLE = 'Briefly — Official RSS News';
export const DEFAULT_SITE_DESCRIPTION =
  'Briefly delivers news through ethical extraction, sourcing exclusively from official RSS feeds to ensure credibility.';

interface SharedStoryMeta {
  title: string;
  description: string;
  link: string;
  imageUrl?: string;
}

export function escapeHtmlAttr(value: string): string {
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

function validateHttpsImageUrl(raw: unknown): string | undefined {
  const candidate = validateImageCandidate(raw);
  if (!candidate) return undefined;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Invalid image URL
  }
  return undefined;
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

export function parseSharedStory(
  rawStory: string | null | undefined
): SharedStoryMeta | null {
  if (!rawStory || typeof rawStory !== 'string' || rawStory.length > 4096) {
    return null;
  }
  try {
    const decoded = decodeBase64UrlUtf8(rawStory);
    const parsed = JSON.parse(decoded) as Record<string, unknown>;
    const title =
      typeof parsed.t === 'string' ? parsed.t.trim().slice(0, 180) : '';
    const link = validateHttpUrl(parsed.u);
    if (!title || !link) return null;

    // Prevent OG spoofing: only allow shared stories whose article URL belongs
    // to an official publisher domain configured in rss.json / rss-id.json.
    if (!isAllowedPublisherArticleUrl(link)) {
      return null;
    }

    const description =
      typeof parsed.d === 'string' && parsed.d.trim()
        ? parsed.d.trim().slice(0, 280)
        : DEFAULT_SITE_DESCRIPTION;

    const imageUrl = validateHttpsImageUrl(parsed.i);

    return {
      title,
      description,
      link,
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

export function injectOpenGraphHtml(
  html: string,
  options: { origin: string; pageUrl: string; storyParam: string | null }
): string {
  const { origin, pageUrl, storyParam } = options;
  const defaultOgImage = origin
    ? `${origin}${DEFAULT_OG_IMAGE_PATH}`
    : DEFAULT_OG_IMAGE_PATH;

  const story = parseSharedStory(storyParam);

  const pageTitle = story ? `${story.title} — Briefly` : DEFAULT_SITE_TITLE;
  const ogTitle = story ? story.title : DEFAULT_SITE_TITLE;
  const ogDescription = story ? story.description : DEFAULT_SITE_DESCRIPTION;
  const ogType = story ? 'article' : 'website';
  const hasArticleImage = Boolean(story?.imageUrl);
  const ogImage = hasArticleImage ? story!.imageUrl! : defaultOgImage;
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
