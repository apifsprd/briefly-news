import {
  ArticleItem,
  FeedApiResponse,
  RegionCode,
  RSSCategory,
  RSSDirectorySchema,
  RSSSource,
} from '../types/rss';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function shortHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).slice(0, 5);
}

export async function fetchRSSDirectory(
  region: RegionCode = 'ID',
  signal?: AbortSignal
): Promise<{
  categories: RSSCategory[];
  sources: RSSSource[];
}> {
  const fileName = region === 'ID' ? 'rss-id.json' : 'rss.json';
  const response = await fetch(`/${fileName}`, { signal });

  if (!response.ok) {
    throw new Error(`Failed to load RSS directory for region ${region}`);
  }

  const data = (await response.json()) as RSSDirectorySchema;
  const categories = data.categories || [];
  const sources: RSSSource[] = [];

  for (const cat of categories) {
    for (const feed of cat.feeds) {
      sources.push({
        id: `${region.toLowerCase()}-${cat.id}-${slugify(feed.name)}-${shortHash(feed.url)}`,
        name: feed.name,
        categoryId: cat.id,
        categoryName: cat.name,
        url: feed.url,
      });
    }
  }

  return { categories, sources };
}

export async function fetchSourceArticles(
  source: RSSSource,
  forceRefresh = false,
  region?: RegionCode,
  signal?: AbortSignal
): Promise<ArticleItem[]> {
  const params = new URLSearchParams({
    url: source.url,
    sourceId: source.id,
    sourceName: source.name,
    categoryId: source.categoryId,
    categoryName: source.categoryName,
  });

  if (forceRefresh) {
    params.set('refresh', '1');
  }

  const response = await fetch(`/api/feed?${params.toString()}`, { signal });
  const contentType = response.headers.get('content-type') || '';

  if (!contentType.includes('application/json')) {
    throw new Error('API_UNAVAILABLE');
  }

  if (!response.ok) {
    throw new Error(`Unable to fetch ${source.name}`);
  }

  const payload = (await response.json()) as FeedApiResponse;
  if (payload.status !== 'ok' || !payload.items) {
    throw new Error(payload.message || `Unable to parse ${source.name}`);
  }

  return payload.items.map((item) => ({
    ...item,
    ...(region ? { region } : {}),
  }));
}

export function getCuratedAllSources(
  categories: RSSCategory[],
  allSources: RSSSource[],
  perCategoryLimit = 2
): RSSSource[] {
  const selected: RSSSource[] = [];
  for (const category of categories) {
    const matching = allSources
      .filter((src) => src.categoryId === category.id)
      .slice(0, perCategoryLimit);
    selected.push(...matching);
  }
  return selected;
}

const MAX_CONCURRENT_FETCHES = 8;

export async function fetchBatchSources(
  sources: RSSSource[],
  forceRefresh = false,
  region?: RegionCode,
  signal?: AbortSignal
): Promise<{
  articles: ArticleItem[];
  failedSources: string[];
  apiUnavailable: boolean;
}> {
  const results: Array<PromiseSettledResult<ArticleItem[]>> = new Array(
    sources.length
  );
  let cursor = 0;

  async function worker() {
    while (cursor < sources.length) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const index = cursor;
      cursor += 1;
      try {
        const value = await fetchSourceArticles(
          sources[index],
          forceRefresh,
          region,
          signal
        );
        results[index] = { status: 'fulfilled', value };
      } catch (reason) {
        if (reason instanceof DOMException && reason.name === 'AbortError') {
          throw reason;
        }
        results[index] = { status: 'rejected', reason };
      }
    }
  }

  const workerCount = Math.min(MAX_CONCURRENT_FETCHES, sources.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const articles: ArticleItem[] = [];
  const failedSources: string[] = [];
  let unavailableCount = 0;

  results.forEach((result, index) => {
    if (!result) return;
    if (result.status === 'fulfilled') {
      articles.push(...result.value);
    } else {
      failedSources.push(sources[index].name);
      if (
        result.reason instanceof Error &&
        result.reason.message === 'API_UNAVAILABLE'
      ) {
        unavailableCount += 1;
      }
    }
  });

  const apiUnavailable =
    sources.length > 0 && unavailableCount === sources.length;

  const seenLinks = new Set<string>();
  const uniqueArticles = articles
    .sort((a, b) => b.timestamp - a.timestamp)
    .filter((article) => {
      const key = `${article.link}::${article.title}`;
      if (seenLinks.has(key)) return false;
      seenLinks.add(key);
      return true;
    });

  return { articles: uniqueArticles, failedSources, apiUnavailable };
}
