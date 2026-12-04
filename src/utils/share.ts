import { ArticleItem } from '../types/rss';

export const DEFAULT_OG_IMAGE_PATH = '/assets/aistudio/Briefly_5e3741af.png';
export const DEFAULT_SITE_TITLE = 'Briefly — Official RSS News';
export const DEFAULT_SITE_DESCRIPTION =
  'Briefly delivers news through ethical extraction, sourcing exclusively from official RSS feeds to ensure credibility.';

interface CompactSharedPayload {
  t: string;
  d?: string;
  u: string;
  i?: string;
  s?: string;
  c?: string;
  p?: string;
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let idx = 0; idx < bytes.length; idx += 1) {
    binary += String.fromCharCode(bytes[idx]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): string {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLength);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let idx = 0; idx < binary.length; idx += 1) {
    bytes[idx] = binary.charCodeAt(idx);
  }
  return new TextDecoder().decode(bytes);
}

export function sanitizeHttpUrl(raw?: string): string | undefined {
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

export function encodeSharedArticle(article: ArticleItem): string {
  const payload: CompactSharedPayload = {
    t: article.title.slice(0, 140),
    d: article.description.slice(0, 160),
    u: article.link,
    ...(sanitizeHttpUrl(article.imageUrl)
      ? { i: sanitizeHttpUrl(article.imageUrl) }
      : {}),
    s: article.sourceName.slice(0, 60),
    c: article.categoryName.slice(0, 40),
    p: article.pubDate,
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeSharedArticle(token: string): ArticleItem | null {
  if (!token || token.length > 4096) return null;
  try {
    const raw = fromBase64Url(token);
    const parsed = JSON.parse(raw) as Partial<CompactSharedPayload>;
    const title = typeof parsed.t === 'string' ? parsed.t.trim() : '';
    const link = sanitizeHttpUrl(parsed.u);
    if (!title || !link) return null;

    const description =
      typeof parsed.d === 'string' && parsed.d.trim()
        ? parsed.d.trim()
        : DEFAULT_SITE_DESCRIPTION;
    const imageUrl = sanitizeHttpUrl(parsed.i);
    const sourceName =
      typeof parsed.s === 'string' && parsed.s.trim()
        ? parsed.s.trim()
        : 'Official RSS Feed';
    const categoryName =
      typeof parsed.c === 'string' && parsed.c.trim()
        ? parsed.c.trim()
        : 'News';
    const rawDate =
      typeof parsed.p === 'string' && !Number.isNaN(Date.parse(parsed.p))
        ? parsed.p
        : new Date().toISOString();
    const timestamp = Date.parse(rawDate);

    return {
      id: `shared-${link.slice(0, 32)}`,
      title,
      link,
      description,
      ...(imageUrl ? { imageUrl } : {}),
      pubDate: new Date(timestamp).toISOString(),
      timestamp,
      sourceId: 'shared',
      sourceName,
      categoryId: 'shared',
      categoryName,
    };
  } catch {
    return null;
  }
}

export function getAppOrigin(): string {
  if (typeof window === 'undefined') return '';
  return window.location.origin;
}

export function buildArticleShareUrl(
  article: ArticleItem,
  origin = getAppOrigin()
): string {
  const token = encodeSharedArticle(article);
  const base = origin ? `${origin}/` : '/';
  return `${base}?story=${encodeURIComponent(token)}`;
}

export function buildSiteShareUrl(origin = getAppOrigin()): string {
  return origin ? `${origin}/` : '/';
}

export function resolveOgImageUrl(
  articleImageUrl?: string,
  origin = getAppOrigin()
): string {
  const validArticleImg = sanitizeHttpUrl(articleImageUrl);
  if (validArticleImg) return validArticleImg;
  return origin ? `${origin}${DEFAULT_OG_IMAGE_PATH}` : DEFAULT_OG_IMAGE_PATH;
}

function setMetaTag(
  attr: 'property' | 'name',
  key: string,
  content: string
): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[${attr}="${key}"]`
  );
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function syncDocumentMetaTags(article: ArticleItem | null): void {
  if (typeof document === 'undefined') return;
  const origin = getAppOrigin();
  const defaultImage = `${origin}${DEFAULT_OG_IMAGE_PATH}`;

  if (article) {
    const validImage = sanitizeHttpUrl(article.imageUrl);
    const ogImage = validImage || defaultImage;
    const shareUrl = buildArticleShareUrl(article, origin);
    const description = article.description || DEFAULT_SITE_DESCRIPTION;

    document.title = `${article.title} — Briefly`;
    setMetaTag('name', 'description', description);
    setMetaTag('property', 'og:type', 'article');
    setMetaTag('property', 'og:title', article.title);
    setMetaTag('property', 'og:description', description);
    setMetaTag('property', 'og:image', ogImage);
    setMetaTag('property', 'og:image:url', ogImage);
    if (ogImage.startsWith('https://')) {
      setMetaTag('property', 'og:image:secure_url', ogImage);
    }
    setMetaTag('property', 'og:image:alt', validImage ? article.title : 'Briefly — Your Daily Brief, Straight From The Sources.');
    setMetaTag('property', 'og:url', shareUrl);
    setMetaTag('name', 'twitter:title', article.title);
    setMetaTag('name', 'twitter:description', description);
    setMetaTag('name', 'twitter:url', shareUrl);
    setMetaTag('name', 'twitter:image', ogImage);
    setMetaTag('name', 'twitter:image:alt', validImage ? article.title : 'Briefly — Your Daily Brief, Straight From The Sources.');
  } else {
    const homeUrl = buildSiteShareUrl(origin);
    document.title = DEFAULT_SITE_TITLE;
    setMetaTag('name', 'description', DEFAULT_SITE_DESCRIPTION);
    setMetaTag('property', 'og:type', 'website');
    setMetaTag('property', 'og:title', DEFAULT_SITE_TITLE);
    setMetaTag('property', 'og:description', DEFAULT_SITE_DESCRIPTION);
    setMetaTag('property', 'og:image', defaultImage);
    setMetaTag('property', 'og:image:url', defaultImage);
    if (defaultImage.startsWith('https://')) {
      setMetaTag('property', 'og:image:secure_url', defaultImage);
    }
    setMetaTag('property', 'og:image:alt', 'Briefly — Your Daily Brief, Straight From The Sources.');
    setMetaTag('property', 'og:url', homeUrl);
    setMetaTag('name', 'twitter:title', DEFAULT_SITE_TITLE);
    setMetaTag('name', 'twitter:description', DEFAULT_SITE_DESCRIPTION);
    setMetaTag('name', 'twitter:url', homeUrl);
    setMetaTag('name', 'twitter:image', defaultImage);
    setMetaTag('name', 'twitter:image:alt', 'Briefly — Your Daily Brief, Straight From The Sources.');
  }
}
