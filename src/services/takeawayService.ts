import {
  CategoryTakeawayData,
  TakeawayApiResponse,
  TakeawayBullet,
} from '../../shared/takeaways';
import { RegionCode } from '../types/rss';

const LOCAL_TAKEAWAY_CACHE_KEY = 'briefly_takeaways_cache_v2';
const MAX_LOCAL_TAKEAWAYS = 24;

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

function isValidBullet(item: unknown): item is TakeawayBullet {
  return (
    Boolean(item) &&
    typeof item === 'object' &&
    typeof (item as TakeawayBullet).text === 'string' &&
    Array.isArray((item as TakeawayBullet).citations)
  );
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
        entry.bullets.every(isValidBullet) &&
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
          (k) =>
            k !== slotKey &&
            currentEntries[k] &&
            !isTakeawayExpired(currentEntries[k], nowMs)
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

export async function requestCategoryTakeaway(params: {
  region: RegionCode;
  categoryId: string;
  signal?: AbortSignal;
}): Promise<CategoryTakeawayData> {
  if (!params.categoryId) {
    throw new Error('A categoryId is required to generate a takeaway.');
  }

  const slotKey = getTakeawaySlotKey(params.region, params.categoryId);
  const localCache = readLocalTakeawayMap();
  const existing = localCache[slotKey];

  if (existing && !isTakeawayExpired(existing)) {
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
      payload.message || 'Unable to generate takeaway.'
    );
  }

  const stored: CategoryTakeawayData = {
    ...payload.takeaway,
  };
  writeLocalTakeawayEntry(stored);
  return stored;
}
