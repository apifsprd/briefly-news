interface MemoryCacheEntry {
  expiresAtMs: number;
  status: number;
  headers: Array<[string, string]>;
  body: string;
}

const MAX_MEMORY_CACHE_ENTRIES = 250;
const memoryCache = new Map<string, MemoryCacheEntry>();

interface CloudflareCacheStorage {
  default: Cache;
}

function getEdgeCache(): Cache | null {
  try {
    if (
      typeof caches !== 'undefined' &&
      caches !== null &&
      'default' in (caches as unknown as Record<string, unknown>)
    ) {
      return (caches as unknown as CloudflareCacheStorage).default;
    }
  } catch {
    // Fallback to in-memory cache
  }
  return null;
}

function pruneMemoryCache(nowMs: number): void {
  for (const [key, entry] of memoryCache.entries()) {
    if (entry.expiresAtMs <= nowMs) {
      memoryCache.delete(key);
    }
  }

  if (memoryCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const overflow = memoryCache.size - MAX_MEMORY_CACHE_ENTRIES;
    let removed = 0;
    for (const key of memoryCache.keys()) {
      if (removed >= overflow) break;
      memoryCache.delete(key);
      removed += 1;
    }
  }
}

export function buildSyntheticCacheUrl(
  requestUrl: string,
  cachePath: string
): string {
  const origin = new URL(requestUrl).origin;
  const cleanPath = cachePath.startsWith('/') ? cachePath : `/${cachePath}`;
  return `${origin}/__cache${cleanPath}`;
}

export async function readStatelessCache(
  cacheKeyUrl: string
): Promise<Response | null> {
  const edgeCache = getEdgeCache();
  if (edgeCache) {
    try {
      const matched = await edgeCache.match(
        new Request(cacheKeyUrl, { method: 'GET' })
      );
      if (matched) return matched;
    } catch {
      // Ignore edge cache lookup error
    }
  }

  const nowMs = Date.now();
  const mem = memoryCache.get(cacheKeyUrl);
  if (mem && mem.expiresAtMs > nowMs) {
    return new Response(mem.body, {
      status: mem.status,
      headers: mem.headers,
    });
  }
  if (mem) {
    memoryCache.delete(cacheKeyUrl);
  }
  return null;
}

export async function writeStatelessCache(
  cacheKeyUrl: string,
  body: string,
  ttlSeconds: number,
  extraHeaders: Record<string, string> = {}
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': `public, max-age=${ttlSeconds}, s-maxage=${ttlSeconds}`,
    ...extraHeaders,
  };

  const edgeCache = getEdgeCache();
  if (edgeCache) {
    try {
      await edgeCache.put(
        new Request(cacheKeyUrl, { method: 'GET' }),
        new Response(body, { status: 200, headers })
      );
    } catch {
      // Ignore edge cache write error
    }
  }

  const nowMs = Date.now();
  pruneMemoryCache(nowMs);
  memoryCache.set(cacheKeyUrl, {
    expiresAtMs: nowMs + ttlSeconds * 1000,
    status: 200,
    headers: Object.entries(headers),
    body,
  });
}
