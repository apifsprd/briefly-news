export type TakeawayRegion = 'ID' | 'GLOBAL';

export const TAKEAWAY_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const TAKEAWAY_TTL_SECONDS = 30 * 60; // 1800s
export const TAKEAWAY_MAX_ARTICLES = 15;
export const TAKEAWAY_MAX_TITLE_CHARS = 140;
export const TAKEAWAY_MAX_SOURCE_CHARS = 50;
export const TAKEAWAY_MAX_SNIPPET_CHARS = 180;

export interface CompactArticleInput {
  title: string;
  sourceName: string;
  snippet: string;
  link?: string;
  categoryName?: string;
  pubDate?: string;
  imageUrl?: string;
}

export interface TakeawayCitation {
  title: string;
  link: string;
  sourceName: string;
  categoryName: string;
  pubDate: string;
  description: string;
  imageUrl?: string;
}

export interface TakeawayBullet {
  text: string;
  citations: TakeawayCitation[];
}

export interface CategoryTakeawayData {
  cacheKey: string;
  fingerprint: string;
  region: TakeawayRegion;
  categoryId: string;
  categoryName: string;
  headlineSummary: string;
  bullets: TakeawayBullet[];
  articleCount: number;
  generatedAt: string;
  expiresAt: string;
  cached: boolean;
}

export interface TakeawayApiRequest {
  region: TakeawayRegion;
  categoryId: string;
}

export interface TakeawayApiResponse {
  status: 'ok' | 'error';
  message?: string;
  code?: string;
  takeaway?: CategoryTakeawayData;
}

export function sanitizeCompactText(value: string, maxChars: number): string {
  const cleaned = value
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxChars) {
    return cleaned;
  }

  return `${cleaned.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

export function compactArticlesForTakeaway(
  items: Array<{
    title?: string;
    sourceName?: string;
    description?: string;
    snippet?: string;
    link?: string;
    categoryName?: string;
    pubDate?: string;
    imageUrl?: string;
  }>,
  maxArticles = TAKEAWAY_MAX_ARTICLES
): CompactArticleInput[] {
  const compacted: CompactArticleInput[] = [];
  const seenTitles = new Set<string>();

  for (const item of items) {
    if (compacted.length >= maxArticles) break;
    const title = sanitizeCompactText(
      String(item.title || ''),
      TAKEAWAY_MAX_TITLE_CHARS
    );
    if (!title) continue;

    const normalizedTitle = title.toLowerCase();
    if (seenTitles.has(normalizedTitle)) continue;
    seenTitles.add(normalizedTitle);

    const sourceName =
      sanitizeCompactText(
        String(item.sourceName || 'News'),
        TAKEAWAY_MAX_SOURCE_CHARS
      ) || 'News';

    const rawSnippet = item.snippet ?? item.description ?? '';
    const snippet = sanitizeCompactText(
      String(rawSnippet),
      TAKEAWAY_MAX_SNIPPET_CHARS
    );

    compacted.push({
      title,
      sourceName,
      snippet,
      ...(typeof item.link === 'string' && item.link ? { link: item.link } : {}),
      ...(typeof item.categoryName === 'string' && item.categoryName
        ? { categoryName: item.categoryName }
        : {}),
      ...(typeof item.pubDate === 'string' ? { pubDate: item.pubDate } : {}),
      ...(typeof item.imageUrl === 'string' && item.imageUrl
        ? { imageUrl: item.imageUrl }
        : {}),
    });
  }

  return compacted;
}

function fnv1aHash(input: string, seed = 0x811c9dc5): string {
  let hash = seed;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function computeTakeawayFingerprint(
  region: TakeawayRegion,
  categoryId: string,
  articles: CompactArticleInput[]
): string {
  const payload = [
    region,
    categoryId.trim().toLowerCase(),
    ...articles.map(
      (a) => `${a.sourceName.toLowerCase()}::${a.title.toLowerCase()}`
    ),
  ].join('|');

  const h1 = fnv1aHash(payload, 0x811c9dc5);
  const h2 = fnv1aHash(payload.split('').reverse().join(''), 0x9e3779b1);
  return `${h1}${h2}`;
}
