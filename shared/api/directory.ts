import rssGlobal from '../../public/rss.json';
import rssId from '../../public/rss-id.json';

export type RegionCode = 'ID' | 'GLOBAL';

export interface DirectoryFeedEntry {
  name: string;
  url: string;
}

export interface DirectoryCategory {
  id: string;
  name: string;
  feeds: DirectoryFeedEntry[];
}

export interface DirectorySchema {
  categories: DirectoryCategory[];
}

export interface DirectorySource {
  id: string;
  name: string;
  brandKey: string;
  categoryId: string;
  categoryName: string;
  url: string;
}

const MULTI_PART_TLDS = new Set([
  'co.id',
  'or.id',
  'go.id',
  'ac.id',
  'web.id',
  'my.id',
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'com.au',
  'net.au',
  'org.au',
  'com.sg',
  'com.my',
  'co.jp',
  'co.nz',
  'com.br',
]);

const PUBLISHER_DOMAIN_ALIASES: Record<string, string[]> = {
  'bbci.co.uk': ['bbc.co.uk', 'bbc.com'],
  'skynews.com': ['sky.com'],
  'fb.com': ['meta.com', 'facebook.com'],
  'rt-english.com': ['rt.com'],
  'yahoo.com': ['sports.yahoo.com'],
  'indiatimes.com': ['timesofindia.indiatimes.com'],
};

const BRAND_ALIASES: Record<string, string> = {
  'bbci.co.uk': 'bbc',
  'bbc.co.uk': 'bbc',
  'bbc.com': 'bbc',
  'skynews.com': 'sky',
  'sky.com': 'sky',
  'skysports.com': 'sky',
  'fb.com': 'meta',
  'meta.com': 'meta',
  'rt-english.com': 'rt',
  'rt.com': 'rt',
};

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function shortHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).slice(0, 5);
}

export function extractRootDomain(hostname: string): string {
  const lower = hostname.toLowerCase().replace(/\.$/, '');
  const parts = lower.split('.').filter(Boolean);
  if (parts.length <= 2) return lower;

  const lastTwo = parts.slice(-2).join('.');
  if (MULTI_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

export function extractBrandKey(feedUrl: string, fallbackName = ''): string {
  try {
    const host = new URL(feedUrl).hostname;
    const root = extractRootDomain(host);
    return BRAND_ALIASES[root] || root;
  } catch {
    return slugify(fallbackName) || 'unknown';
  }
}

export function buildSourceId(
  region: RegionCode,
  categoryId: string,
  feedName: string,
  feedUrl: string
): string {
  return `${region.toLowerCase()}-${categoryId}-${slugify(feedName)}-${shortHash(feedUrl)}`;
}

export function getDirectoryForRegion(region: RegionCode): DirectorySchema {
  return (region === 'ID' ? rssId : rssGlobal) as DirectorySchema;
}

export function getSourcesForRegion(region: RegionCode): DirectorySource[] {
  const dir = getDirectoryForRegion(region);
  const sources: DirectorySource[] = [];

  for (const cat of dir.categories || []) {
    for (const feed of cat.feeds || []) {
      const url = feed.url.trim();
      sources.push({
        id: buildSourceId(region, cat.id, feed.name, url),
        name: feed.name,
        brandKey: extractBrandKey(url, feed.name),
        categoryId: cat.id,
        categoryName: cat.name,
        url,
      });
    }
  }

  return sources;
}

/**
 * Curates front-page feeds across all categories using round-robin brand balancing:
 * - At most 1 feed per unique publisher brand inside each category.
 * - Prefers brands with lower usage across already-selected categories so no single
 *   publisher (e.g. Antara) dominates the front page.
 */
export function selectCuratedAllSources(
  region: RegionCode,
  perCategoryLimit = 2
): DirectorySource[] {
  const dir = getDirectoryForRegion(region);
  const allSources = getSourcesForRegion(region);
  const brandUsage = new Map<string, number>();
  const selected: DirectorySource[] = [];

  for (const category of dir.categories || []) {
    const categorySources = allSources.filter(
      (src) => src.categoryId === category.id
    );

    // One representative feed per unique brand in this category
    const uniqueBrandCandidates: DirectorySource[] = [];
    const seenBrandsInCat = new Set<string>();
    for (const src of categorySources) {
      if (seenBrandsInCat.has(src.brandKey)) continue;
      seenBrandsInCat.add(src.brandKey);
      uniqueBrandCandidates.push(src);
    }

    // Stable sort by lowest cross-category brand usage
    const ranked = uniqueBrandCandidates
      .map((src, idx) => ({
        src,
        idx,
        usage: brandUsage.get(src.brandKey) ?? 0,
      }))
      .sort((a, b) => a.usage - b.usage || a.idx - b.idx);

    const picked = ranked.slice(0, perCategoryLimit).map((item) => item.src);
    for (const src of picked) {
      brandUsage.set(src.brandKey, (brandUsage.get(src.brandKey) ?? 0) + 1);
      selected.push(src);
    }
  }

  return selected;
}

export function getSourcesForCategory(
  region: RegionCode,
  categoryId: string
): DirectorySource[] {
  if (categoryId === 'all') {
    return selectCuratedAllSources(region, 2);
  }
  return getSourcesForRegion(region).filter(
    (src) => src.categoryId === categoryId
  );
}

const ALLOWED_FEED_URLS = new Set<string>(
  [...(rssGlobal.categories || []), ...(rssId.categories || [])].flatMap(
    (category) => (category.feeds || []).map((feed) => feed.url.trim())
  )
);

const ALLOWED_PUBLISHER_ROOTS = new Set<string>();
for (const feedUrl of ALLOWED_FEED_URLS) {
  try {
    const root = extractRootDomain(new URL(feedUrl).hostname);
    ALLOWED_PUBLISHER_ROOTS.add(root);
    const aliases = PUBLISHER_DOMAIN_ALIASES[root];
    if (aliases) {
      for (const alias of aliases) {
        ALLOWED_PUBLISHER_ROOTS.add(extractRootDomain(alias));
      }
    }
  } catch {
    // Ignore malformed directory URL
  }
}

export function isAllowedFeedUrl(feedUrl: string): boolean {
  return ALLOWED_FEED_URLS.has(feedUrl.trim());
}

export function isAllowedPublisherArticleUrl(articleUrl: string): boolean {
  try {
    const parsed = new URL(articleUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const root = extractRootDomain(parsed.hostname);
    return ALLOWED_PUBLISHER_ROOTS.has(root);
  } catch {
    return false;
  }
}
