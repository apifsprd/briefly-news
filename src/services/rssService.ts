import { deduplicateArticles } from '../../shared/feedParser';
import {
  buildSourceId,
  extractBrandKey,
} from '../../shared/api/directory';
import {
  ArticleItem,
  CategoryApiResponse,
  RegionCode,
  RSSCategory,
  RSSDirectorySchema,
  RSSSource,
} from '../types/rss';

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

  return { categories, sources };
}

/**
 * Mirrors the server's round-robin unique-brand curation for the Front Page ('all')
 * so the source filter bar matches the feeds aggregated by /api/category.
 */
export function getCuratedAllSources(
  categories: RSSCategory[],
  allSources: RSSSource[],
  perCategoryLimit = 2
): RSSSource[] {
  const brandUsage = new Map<string, number>();
  const selected: RSSSource[] = [];

  for (const category of categories) {
    const categorySources = allSources.filter(
      (src) => src.categoryId === category.id
    );

    const uniqueBrandCandidates: RSSSource[] = [];
    const seenBrands = new Set<string>();
    for (const src of categorySources) {
      const brand = src.brandKey || extractBrandKey(src.url, src.name);
      if (seenBrands.has(brand)) continue;
      seenBrands.add(brand);
      uniqueBrandCandidates.push(src);
    }

    const ranked = uniqueBrandCandidates
      .map((src, idx) => {
        const brand = src.brandKey || extractBrandKey(src.url, src.name);
        return {
          src,
          idx,
          brand,
          usage: brandUsage.get(brand) ?? 0,
        };
      })
      .sort((a, b) => a.usage - b.usage || a.idx - b.idx);

    for (const entry of ranked.slice(0, perCategoryLimit)) {
      brandUsage.set(entry.brand, (brandUsage.get(entry.brand) ?? 0) + 1);
      selected.push(entry.src);
    }
  }

  return selected;
}

async function fetchCategoryChunkApi(
  region: RegionCode,
  categoryId: string,
  chunk: number,
  forceRefresh: boolean,
  signal?: AbortSignal
): Promise<CategoryApiResponse> {
  const params = new URLSearchParams({
    region,
    category: categoryId,
    chunk: String(chunk),
  });
  if (forceRefresh) {
    params.set('refresh', '1');
  }

  const response = await fetch(`/api/category?${params.toString()}`, {
    signal,
  });
  const contentType = response.headers.get('content-type') || '';

  if (!contentType.includes('application/json')) {
    throw new Error('API_UNAVAILABLE');
  }

  const payload = (await response.json()) as CategoryApiResponse;
  if (!response.ok || payload.status !== 'ok') {
    throw new Error(payload.message || 'Unable to load category feeds.');
  }

  return payload;
}

export async function fetchCategoryArticles(
  region: RegionCode,
  categoryId: string,
  forceRefresh = false,
  signal?: AbortSignal
): Promise<{
  articles: ArticleItem[];
  failedSources: string[];
  apiUnavailable: boolean;
}> {
  try {
    const firstChunk = await fetchCategoryChunkApi(
      region,
      categoryId,
      0,
      forceRefresh,
      signal
    );

    const allArticles: ArticleItem[] = [...(firstChunk.articles || [])];
    const failedSources: string[] = [...(firstChunk.failedSources || [])];
    const totalChunks = firstChunk.totalChunks ?? 1;

    if (totalChunks > 1) {
      const remainingIndices = Array.from(
        { length: totalChunks - 1 },
        (_, idx) => idx + 1
      );

      const restResults = await Promise.allSettled(
        remainingIndices.map((chunkIdx) =>
          fetchCategoryChunkApi(
            region,
            categoryId,
            chunkIdx,
            forceRefresh,
            signal
          )
        )
      );

      for (const result of restResults) {
        if (result.status === 'fulfilled') {
          allArticles.push(...(result.value.articles || []));
          failedSources.push(...(result.value.failedSources || []));
        } else if (
          result.reason instanceof DOMException &&
          result.reason.name === 'AbortError'
        ) {
          throw result.reason;
        }
      }
    }

    const deduped = deduplicateArticles(allArticles);
    return {
      articles: deduped,
      failedSources: Array.from(new Set(failedSources)),
      apiUnavailable: false,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof Error && err.message === 'API_UNAVAILABLE') {
      return {
        articles: [],
        failedSources: [],
        apiUnavailable: true,
      };
    }
    throw err;
  }
}
