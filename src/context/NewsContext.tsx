import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArticleItem,
  CategoryTakeawayData,
  RegionCode,
  RSSCategory,
  RSSSource,
  ShareTarget,
  ThemeMode,
  TimezoneCode,
} from '../types/rss';
import {
  fetchBatchSources,
  fetchRSSDirectory,
  getCuratedAllSources,
} from '../services/rssService';
import {
  getTakeawayInputState,
  getTakeawaySlotKey,
  isTakeawayExpired,
  readLocalTakeawayMap,
  requestCategoryTakeaway,
} from '../services/takeawayService';
import { showMonochromeAlert, showMonochromeToast } from '../utils/alert';
import {
  decodeSharedArticle,
  encodeSharedArticle,
  syncDocumentMetaTags,
} from '../utils/share';

interface NewsContextValue {
  region: RegionCode;
  setRegion: (region: RegionCode) => void;
  timezone: TimezoneCode;
  setTimezone: (tz: TimezoneCode) => void;
  categories: RSSCategory[];
  sources: RSSSource[];
  activeCategory: string;
  activeSource: string;
  searchQuery: string;
  articles: ArticleItem[];
  filteredArticles: ArticleItem[];
  availableSourcesInView: RSSSource[];
  loading: boolean;
  isRefreshing: boolean;
  selectedArticle: ArticleItem | null;
  shareTarget: ShareTarget;
  theme: ThemeMode;
  setActiveCategory: (categoryId: string) => void;
  setActiveSource: (sourceId: string) => void;
  setSearchQuery: (query: string) => void;
  setSelectedArticle: (article: ArticleItem | null) => void;
  openShareArticle: (article: ArticleItem) => void;
  openShareSite: () => void;
  closeShare: () => void;
  toggleTheme: () => void;
  refreshCurrentView: () => Promise<void>;
  activeTakeaway: CategoryTakeawayData | null;
  takeawaySampleCount: number;
  isTakeawayStale: boolean;
  takeawayLoading: boolean;
  takeawayError: string | null;
  takeawayCollapsed: boolean;
  generateCategoryTakeaway: (forceRefresh?: boolean) => Promise<void>;
  toggleTakeawayCollapsed: () => void;
}

export const NewsContext = createContext<NewsContextValue | undefined>(
  undefined
);

const THEME_STORAGE_KEY = 'briefly-theme';
const REGION_STORAGE_KEY = 'briefly_region';
const TIMEZONE_STORAGE_KEY = 'briefly_timezone';
const FEED_CACHE_STORAGE_KEY = 'briefly_feed_cache_v1';
const MAX_PERSISTED_CATEGORIES = 6;
const MAX_PERSISTED_ITEMS_PER_KEY = 60;

interface PersistedFeedCache {
  order: string[];
  entries: Record<string, ArticleItem[]>;
}

function readPersistedFeedCache(): Record<string, ArticleItem[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FEED_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PersistedFeedCache;
    if (!parsed || typeof parsed.entries !== 'object') return {};
    return parsed.entries;
  } catch {
    return {};
  }
}

function writePersistedFeedCache(
  cacheMap: Record<string, ArticleItem[]>,
  latestKey: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const existingRaw = window.localStorage.getItem(FEED_CACHE_STORAGE_KEY);
    let order: string[] = [];
    if (existingRaw) {
      const parsed = JSON.parse(existingRaw) as Partial<PersistedFeedCache>;
      if (Array.isArray(parsed.order)) {
        order = parsed.order.filter((k) => k !== latestKey && cacheMap[k]);
      }
    }
    order.unshift(latestKey);
    const trimmedKeys = order.slice(0, MAX_PERSISTED_CATEGORIES);
    const entries: Record<string, ArticleItem[]> = {};
    for (const key of trimmedKeys) {
      const list = cacheMap[key];
      if (!list) continue;
      entries[key] = list.slice(0, MAX_PERSISTED_ITEMS_PER_KEY).map((item) => ({
        ...item,
        // Trim long reader paragraphs in localStorage backup to keep quota light
        paragraphs: item.paragraphs?.slice(0, 3),
      }));
    }
    window.localStorage.setItem(
      FEED_CACHE_STORAGE_KEY,
      JSON.stringify({ order: trimmedKeys, entries })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  return 'light';
}

function getInitialRegion(): RegionCode {
  if (typeof window === 'undefined') return 'ID';
  const stored = window.localStorage.getItem(REGION_STORAGE_KEY);
  if (stored === 'ID' || stored === 'GLOBAL') return stored;
  return 'ID';
}

function getInitialTimezone(): TimezoneCode {
  if (typeof window === 'undefined') return 'WIB';
  const stored = window.localStorage.getItem(TIMEZONE_STORAGE_KEY);
  if (
    stored === 'WIB' ||
    stored === 'ET' ||
    stored === 'UK' ||
    stored === 'UTC'
  ) {
    return stored;
  }
  return 'WIB';
}

function getInitialSharedArticle(): ArticleItem | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const token = params.get('story');
  if (!token) return null;
  return decodeSharedArticle(token);
}

function getCacheKey(region: RegionCode, categoryId: string): string {
  return `${region}:${categoryId}`;
}

export const NewsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const initialPersisted = useMemo(() => readPersistedFeedCache(), []);

  const [region, setRegionState] = useState<RegionCode>(getInitialRegion);
  const [timezone, setTimezoneState] =
    useState<TimezoneCode>(getInitialTimezone);
  const [categories, setCategories] = useState<RSSCategory[]>([]);
  const [sources, setSources] = useState<RSSSource[]>([]);
  const [activeCategory, setActiveCategoryState] = useState<string>('all');
  const [activeSource, setActiveSource] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [articlesByCategory, setArticlesByCategory] =
    useState<Record<string, ArticleItem[]>>(initialPersisted);
  const [loading, setLoading] = useState<boolean>(
    () => !initialPersisted[getCacheKey(getInitialRegion(), 'all')]
  );
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedArticle, setSelectedArticleState] =
    useState<ArticleItem | null>(getInitialSharedArticle);
  const [shareTarget, setShareTarget] = useState<ShareTarget>(null);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [takeawaysByKey, setTakeawaysByKey] = useState<
    Record<string, CategoryTakeawayData>
  >(() => readLocalTakeawayMap());
  const [takeawayLoadingByKey, setTakeawayLoadingByKey] = useState<
    Record<string, boolean>
  >({});
  const [takeawayErrorByKey, setTakeawayErrorByKey] = useState<
    Record<string, string | null>
  >({});
  const [takeawayCollapsedByKey, setTakeawayCollapsedByKey] = useState<
    Record<string, boolean>
  >({});

  const cacheRef = useRef<Record<string, ArticleItem[]>>(initialPersisted);
  const directoryCacheRef = useRef<
    Partial<Record<RegionCode, { categories: RSSCategory[]; sources: RSSSource[] }>>
  >({});
  const activeRegionRef = useRef<RegionCode>(region);
  const feedAbortRef = useRef<AbortController | null>(null);
  const takeawayAbortRef = useRef<Record<string, AbortController>>({});
  const fetchedInSessionRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    activeRegionRef.current = region;
  }, [region]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    syncDocumentMetaTags(selectedArticle);
  }, [selectedArticle]);

  useEffect(() => {
    const handleOffline = () => {
      showMonochromeAlert(
        'Connection Lost',
        'You appear to be offline. Cached headlines remain visible, and live updates will resume once reconnected.',
        'warning'
      );
    };
    window.addEventListener('offline', handleOffline);
    return () => window.removeEventListener('offline', handleOffline);
  }, []);

  const loadCategoryFeeds = useCallback(
    async (
      targetRegion: RegionCode,
      categoryId: string,
      loadedCategories: RSSCategory[],
      loadedSources: RSSSource[],
      options?: { forceRefresh?: boolean }
    ) => {
      const force = Boolean(options?.forceRefresh);
      const cacheKey = getCacheKey(targetRegion, categoryId);
      const hasSessionCache = fetchedInSessionRef.current.has(cacheKey);
      const hasPersistedCache = Boolean(cacheRef.current[cacheKey]?.length);

      if (!force && hasSessionCache && hasPersistedCache) {
        if (activeRegionRef.current === targetRegion) {
          setLoading(false);
        }
        return;
      }

      // If offline and persisted cache exists, keep cached data without failing
      if (
        typeof navigator !== 'undefined' &&
        !navigator.onLine &&
        hasPersistedCache
      ) {
        if (activeRegionRef.current === targetRegion) {
          setLoading(false);
          setIsRefreshing(false);
        }
        return;
      }

      feedAbortRef.current?.abort();
      const controller = new AbortController();
      feedAbortRef.current = controller;

      if (activeRegionRef.current === targetRegion) {
        if (force || hasPersistedCache) {
          setIsRefreshing(true);
          setLoading(false);
        } else {
          setLoading(true);
        }
      }

      try {
        const targetSources =
          categoryId === 'all'
            ? getCuratedAllSources(loadedCategories, loadedSources, 3)
            : loadedSources.filter((src) => src.categoryId === categoryId);

        if (targetSources.length === 0) {
          cacheRef.current[cacheKey] = [];
          setArticlesByCategory((prev) => ({ ...prev, [cacheKey]: [] }));
          return;
        }

        const { articles, failedSources, apiUnavailable } =
          await fetchBatchSources(
            targetSources,
            force,
            targetRegion,
            controller.signal
          );

        if (controller.signal.aborted) return;

        // Avoid wiping out persisted cache if offline / total outage
        if (articles.length > 0 || !hasPersistedCache) {
          cacheRef.current[cacheKey] = articles;
          setArticlesByCategory((prev) => ({
            ...prev,
            [cacheKey]: articles,
          }));
          if (articles.length > 0) {
            fetchedInSessionRef.current.add(cacheKey);
            writePersistedFeedCache(cacheRef.current, cacheKey);
          }
        }

        if (activeRegionRef.current !== targetRegion) {
          return;
        }

        if (apiUnavailable) {
          showMonochromeAlert(
            'Feed Proxy Not Active',
            'The /api/feed endpoint returned HTML instead of JSON. When deploying to Cloudflare Pages, deploy via Git or Wrangler CLI so functions/api/feed.ts is included alongside dist/.',
            'error'
          );
        } else if (articles.length === 0 && failedSources.length > 0) {
          showMonochromeAlert(
            'Unable to Load Feeds',
            hasPersistedCache
              ? 'Publishers could not be reached right now. Showing previously cached headlines.'
              : 'None of the publishers in this category responded in time. Please check your connection or try refreshing.',
            'error'
          );
        } else if (failedSources.length > 0) {
          const summary =
            failedSources.length === 1
              ? `${failedSources[0]} could not be reached`
              : `${failedSources.length} feeds did not respond`;
          showMonochromeToast(summary, 'warning');
        } else if (force) {
          showMonochromeToast('Headlines updated', 'success');
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (activeRegionRef.current === targetRegion) {
          showMonochromeAlert(
            'Feed Error',
            'An unexpected error occurred while fetching RSS headlines.',
            'error'
          );
        }
      } finally {
        if (
          !controller.signal.aborted &&
          activeRegionRef.current === targetRegion
        ) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const dirController = new AbortController();
    const targetRegion = region;

    (async () => {
      const cachedDir = directoryCacheRef.current[targetRegion];
      const initialCacheKey = getCacheKey(targetRegion, 'all');

      if (cachedDir) {
        setCategories(cachedDir.categories);
        setSources(cachedDir.sources);
      } else {
        setCategories([]);
        setSources([]);
      }

      if (!cacheRef.current[initialCacheKey]?.length) {
        setLoading(true);
      }

      try {
        const dir =
          cachedDir ??
          (await fetchRSSDirectory(targetRegion, dirController.signal));
        if (dirController.signal.aborted) return;

        directoryCacheRef.current[targetRegion] = dir;
        setCategories(dir.categories);
        setSources(dir.sources);
        await loadCategoryFeeds(
          targetRegion,
          'all',
          dir.categories,
          dir.sources
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setLoading(false);
        showMonochromeAlert(
          'Configuration Error',
          'Unable to load the RSS feed directory.',
          'error'
        );
      }
    })();

    return () => {
      dirController.abort();
      feedAbortRef.current?.abort();
    };
  }, [region, loadCategoryFeeds]);

  const setRegion = useCallback(
    (newRegion: RegionCode) => {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(REGION_STORAGE_KEY, newRegion);
      }
      if (newRegion === region) return;

      const cachedDir = directoryCacheRef.current[newRegion];
      setCategories(cachedDir ? cachedDir.categories : []);
      setSources(cachedDir ? cachedDir.sources : []);
      setActiveCategoryState('all');
      setActiveSource('all');
      setRegionState(newRegion);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [region]
  );

  const setTimezone = useCallback((newTz: TimezoneCode) => {
    setTimezoneState(newTz);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TIMEZONE_STORAGE_KEY, newTz);
    }
  }, []);

  const setActiveCategory = useCallback(
    (categoryId: string) => {
      setActiveCategoryState(categoryId);
      setActiveSource('all');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (categories.length > 0) {
        void loadCategoryFeeds(region, categoryId, categories, sources);
      }
    },
    [region, categories, sources, loadCategoryFeeds]
  );

  const refreshCurrentView = useCallback(async () => {
    if (categories.length === 0) return;
    await loadCategoryFeeds(region, activeCategory, categories, sources, {
      forceRefresh: true,
    });
  }, [region, activeCategory, categories, sources, loadCategoryFeeds]);

  const setSelectedArticle = useCallback((article: ArticleItem | null) => {
    setSelectedArticleState(article);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (article) {
        params.set('story', encodeSharedArticle(article));
      } else {
        params.delete('story');
      }
      const nextQuery = params.toString();
      const nextUrl = nextQuery
        ? `${window.location.pathname}?${nextQuery}`
        : window.location.pathname;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const openShareArticle = useCallback((article: ArticleItem) => {
    setShareTarget({ type: 'article', article });
  }, []);

  const openShareSite = useCallback(() => {
    setShareTarget({ type: 'site' });
  }, []);

  const closeShare = useCallback(() => {
    setShareTarget(null);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const activeCacheKey = getCacheKey(region, activeCategory);
  const articles = useMemo(
    () => articlesByCategory[activeCacheKey] || [],
    [articlesByCategory, activeCacheKey]
  );

  const availableSourcesInView = useMemo(() => {
    const regionPrefix = `${region.toLowerCase()}-`;
    const regionalSources = sources.filter((src) =>
      src.id.startsWith(regionPrefix)
    );

    if (activeCategory === 'all') {
      const curated = getCuratedAllSources(categories, regionalSources, 3);
      const seenNames = new Set<string>();
      const uniquePublishers: RSSSource[] = [];

      for (const src of curated) {
        const normalized = src.name.trim().toLowerCase();
        if (seenNames.has(normalized)) continue;
        seenNames.add(normalized);
        uniquePublishers.push({
          ...src,
          id: `pub:${src.name}`,
        });
      }

      return uniquePublishers;
    }

    return regionalSources.filter((src) => src.categoryId === activeCategory);
  }, [region, activeCategory, categories, sources]);

  const filteredArticles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return articles.filter((item) => {
      if (activeSource !== 'all') {
        if (activeSource.startsWith('pub:')) {
          if (item.sourceName !== activeSource.slice(4)) {
            return false;
          }
        } else if (item.sourceId !== activeSource) {
          return false;
        }
      }
      if (query) {
        const inTitle = item.title.toLowerCase().includes(query);
        const inDesc = item.description.toLowerCase().includes(query);
        const inSource = item.sourceName.toLowerCase().includes(query);
        if (!inTitle && !inDesc && !inSource) {
          return false;
        }
      }
      return true;
    });
  }, [articles, activeSource, searchQuery]);

  const activeTakeawaySlotKey = getTakeawaySlotKey(region, activeCategory);
  const activeCategoryName = useMemo(() => {
    if (activeCategory === 'all') {
      return region === 'ID' ? 'Semua Berita Terbaru' : 'All Latest Headlines';
    }
    return (
      categories.find((c) => c.id === activeCategory)?.name || activeCategory
    );
  }, [activeCategory, categories, region]);

  const takeawayInputState = useMemo(
    () =>
      getTakeawayInputState(region, activeCategory, articles, categories),
    [region, activeCategory, articles, categories]
  );

  const activeTakeaway = useMemo(() => {
    const entry = takeawaysByKey[activeTakeawaySlotKey];
    if (!entry || isTakeawayExpired(entry)) return null;
    return entry;
  }, [takeawaysByKey, activeTakeawaySlotKey]);

  const isTakeawayStale = useMemo(() => {
    if (!activeTakeaway) return false;
    if (takeawayInputState.articleCount === 0) return false;
    return activeTakeaway.fingerprint !== takeawayInputState.fingerprint;
  }, [activeTakeaway, takeawayInputState]);

  const takeawayLoading = Boolean(takeawayLoadingByKey[activeTakeawaySlotKey]);
  const takeawayError = takeawayErrorByKey[activeTakeawaySlotKey] ?? null;
  const takeawayCollapsed = Boolean(
    takeawayCollapsedByKey[activeTakeawaySlotKey]
  );

  const generateCategoryTakeaway = useCallback(
    async (forceRefresh = false) => {
      const targetRegion = region;
      const targetCategoryId = activeCategory;
      const targetCategoryName = activeCategoryName;
      const targetArticles = articles;
      const targetCategories = categories;
      const slotKey = getTakeawaySlotKey(targetRegion, targetCategoryId);

      if (targetArticles.length === 0) return;

      takeawayAbortRef.current[slotKey]?.abort();
      const controller = new AbortController();
      takeawayAbortRef.current[slotKey] = controller;

      setTakeawayLoadingByKey((prev) => ({ ...prev, [slotKey]: true }));
      setTakeawayErrorByKey((prev) => ({ ...prev, [slotKey]: null }));
      setTakeawayCollapsedByKey((prev) => ({ ...prev, [slotKey]: false }));

      try {
        const result = await requestCategoryTakeaway({
          region: targetRegion,
          categoryId: targetCategoryId,
          categoryName: targetCategoryName,
          articles: targetArticles,
          categories: targetCategories,
          forceRefresh,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setTakeawaysByKey((prev) => ({
          ...prev,
          [slotKey]: result,
        }));
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to generate category takeaway.';
        setTakeawayErrorByKey((prev) => ({
          ...prev,
          [slotKey]: message,
        }));
      } finally {
        if (!controller.signal.aborted) {
          setTakeawayLoadingByKey((prev) => ({ ...prev, [slotKey]: false }));
        }
      }
    },
    [region, activeCategory, activeCategoryName, articles, categories]
  );

  const toggleTakeawayCollapsed = useCallback(() => {
    setTakeawayCollapsedByKey((prev) => ({
      ...prev,
      [activeTakeawaySlotKey]: !prev[activeTakeawaySlotKey],
    }));
  }, [activeTakeawaySlotKey]);

  const value = useMemo<NewsContextValue>(
    () => ({
      region,
      setRegion,
      timezone,
      setTimezone,
      categories,
      sources,
      activeCategory,
      activeSource,
      searchQuery,
      articles,
      filteredArticles,
      availableSourcesInView,
      loading,
      isRefreshing,
      selectedArticle,
      shareTarget,
      theme,
      setActiveCategory,
      setActiveSource,
      setSearchQuery,
      setSelectedArticle,
      openShareArticle,
      openShareSite,
      closeShare,
      toggleTheme,
      refreshCurrentView,
      activeTakeaway,
      takeawaySampleCount: takeawayInputState.articleCount,
      isTakeawayStale,
      takeawayLoading,
      takeawayError,
      takeawayCollapsed,
      generateCategoryTakeaway,
      toggleTakeawayCollapsed,
    }),
    [
      region,
      setRegion,
      timezone,
      setTimezone,
      categories,
      sources,
      activeCategory,
      activeSource,
      searchQuery,
      articles,
      filteredArticles,
      availableSourcesInView,
      loading,
      isRefreshing,
      selectedArticle,
      shareTarget,
      theme,
      setActiveCategory,
      setSelectedArticle,
      openShareArticle,
      openShareSite,
      closeShare,
      refreshCurrentView,
      toggleTheme,
      activeTakeaway,
      takeawayInputState.articleCount,
      isTakeawayStale,
      takeawayLoading,
      takeawayError,
      takeawayCollapsed,
      generateCategoryTakeaway,
      toggleTakeawayCollapsed,
    ]
  );

  return <NewsContext.Provider value={value}>{children}</NewsContext.Provider>;
};

export function useNews(): NewsContextValue {
  const ctx = useContext(NewsContext);
  if (!ctx) {
    throw new Error('useNews must be used inside NewsProvider');
  }
  return ctx;
}
