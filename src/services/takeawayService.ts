import {
  CategoryTakeawayData,
  compactArticlesForTakeaway,
  computeTakeawayFingerprint,
  TAKEAWAY_MAX_ARTICLES,
  TakeawayApiResponse,
} from '../../shared/takeaways';
import { ArticleItem, RegionCode, RSSCategory } from '../types/rss';

const LOCAL_TAKEAWAY_CACHE_KEY = 'briefly_takeaways_cache_v1';
const MAX_LOCAL_TAKEAWAYS = 20;

interface StoredTakeawayMap {
  order: string[];
  entries: Record<string, CategoryTakeawayData>;
}

export function getTakeawaySlotKey(
  region: RegionCode,
  categoryId: string
): string {
  return `${region}:${categoryId}`;
}

export function isTakeawayExpired(
  takeaway: Pick<CategoryTakeawayData, 'expiresAt'>,
  nowMs = Date.now()
): boolean {
  const expiresMs = Date.parse(takeaway.expiresAt);
  return !Number.isFinite(expiresMs) || expiresMs <= nowMs;
}

export function readLocalTakeawayMap(): Record<string, CategoryTakeawayData> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_TAKEAWAY_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<StoredTakeawayMap>;
    if (!parsed || typeof parsed.entries !== 'object' || !parsed.entries) {
      return {};
    }

    const nowMs = Date.now();
    const validEntries: Record<string, CategoryTakeawayData> = {};
    for (const [key, entry] of Object.entries(parsed.entries)) {
      if (
        entry &&
        typeof entry.headlineSummary === 'string' &&
        Array.isArray(entry.bullets) &&
        entry.bullets.length > 0 &&
        !isTakeawayExpired(entry, nowMs)
      ) {
        validEntries[key] = entry;
      }
    }

    return validEntries;
  } catch {
    return {};
  }
}

function writeLocalTakeawayEntry(takeaway: CategoryTakeawayData): void {
  if (typeof window === 'undefined') return;
  try {
    const slotKey = getTakeawaySlotKey(takeaway.region, takeaway.categoryId);
    const existingRaw = window.localStorage.getItem(LOCAL_TAKEAWAY_CACHE_KEY);
    const nowMs = Date.now();
    let order: string[] = [];
    const currentEntries = readLocalTakeawayMap();

    if (existingRaw) {
      const parsed = JSON.parse(existingRaw) as Partial<StoredTakeawayMap>;
      if (Array.isArray(parsed.order)) {
        order = parsed.order.filter(
          (k) => k !== slotKey && currentEntries[k] && !isTakeawayExpired(currentEntries[k], nowMs)
        );
      }
    }

    order.unshift(slotKey);
    const trimmedOrder = order.slice(0, MAX_LOCAL_TAKEAWAYS);
    const nextEntries: Record<string, CategoryTakeawayData> = {
      [slotKey]: takeaway,
    };

    for (const key of trimmedOrder) {
      if (key !== slotKey && currentEntries[key]) {
        nextEntries[key] = currentEntries[key];
      }
    }

    window.localStorage.setItem(
      LOCAL_TAKEAWAY_CACHE_KEY,
      JSON.stringify({
        order: trimmedOrder,
        entries: nextEntries,
      } satisfies StoredTakeawayMap)
    );
  } catch {
    // Ignore localStorage quota errors
  }
}

export function selectArticlesForTakeaway(
  articles: ArticleItem[],
  categories: RSSCategory[],
  categoryId: string
): ArticleItem[] {
  if (articles.length === 0) return [];

  if (categoryId !== 'all' || categories.length === 0) {
    return articles.slice(0, TAKEAWAY_MAX_ARTICLES);
  }

  const pickedIds = new Set<string>();
  const pickedKeys = new Set<string>();
  const picked: ArticleItem[] = [];

  for (const category of categories) {
    if (picked.length >= TAKEAWAY_MAX_ARTICLES) break;
    const newest = articles.find((item) => {
      if (item.categoryId !== category.id) return false;
      const dedupeKey = `${item.link}::${item.title}`;
      return !pickedIds.has(item.id) && !pickedKeys.has(dedupeKey);
    });
    if (newest) {
      pickedIds.add(newest.id);
      pickedKeys.add(`${newest.link}::${newest.title}`);
      picked.push(newest);
    }
  }

  if (picked.length < TAKEAWAY_MAX_ARTICLES) {
    for (const item of articles) {
      if (picked.length >= TAKEAWAY_MAX_ARTICLES) break;
      const dedupeKey = `${item.link}::${item.title}`;
      if (pickedIds.has(item.id) || pickedKeys.has(dedupeKey)) continue;
      pickedIds.add(item.id);
      pickedKeys.add(dedupeKey);
      picked.push(item);
    }
  }

  return picked.sort((a, b) => b.timestamp - a.timestamp);
}

export function getTakeawayInputState(
  region: RegionCode,
  categoryId: string,
  articles: ArticleItem[],
  categories: RSSCategory[]
) {
  const selected = selectArticlesForTakeaway(articles, categories, categoryId);
  const compact = compactArticlesForTakeaway(selected);
  const fingerprint = computeTakeawayFingerprint(region, categoryId, compact);
  return {
    compactArticles: compact,
    fingerprint,
    articleCount: compact.length,
  };
}

export async function requestCategoryTakeaway(params: {
  region: RegionCode;
  categoryId: string;
  categoryName: string;
  articles: ArticleItem[];
  categories: RSSCategory[];
  forceRefresh?: boolean;
  signal?: AbortSignal;
}): Promise<CategoryTakeawayData> {
  const { compactArticles, fingerprint } = getTakeawayInputState(
    params.region,
    params.categoryId,
    params.articles,
    params.categories
  );

  if (compactArticles.length === 0) {
    throw new Error('No articles available to summarize in this category.');
  }

  const slotKey = getTakeawaySlotKey(params.region, params.categoryId);
  const localCache = readLocalTakeawayMap();
  const existing = localCache[slotKey];

  if (
    existing &&
    !isTakeawayExpired(existing) &&
    existing.fingerprint === fingerprint
  ) {
    return {
      ...existing,
      cached: true,
    };
  }

  const response = await fetch('/api/takeaways', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      region: params.region,
      categoryId: params.categoryId,
      categoryName: params.categoryName,
      articles: compactArticles,
      forceRefresh: Boolean(params.forceRefresh),
    }),
    signal: params.signal,
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'AI takeaway endpoint is unavailable in this environment.'
    );
  }

  const payload = (await response.json()) as TakeawayApiResponse;

  if (!response.ok || payload.status !== 'ok' || !payload.takeaway) {
    throw new Error(
      payload.message || 'Unable to generate category takeaway.'
    );
  }

  const stored: CategoryTakeawayData = {
    ...payload.takeaway,
  };
  writeLocalTakeawayEntry(stored);
  return stored;
}
