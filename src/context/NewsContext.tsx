import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { deduplicateArticles } from '../../shared/feedParser';
import { getMessages, UIMessages } from '../i18n/messages';
import {
  ArticleItem,
  CategoryTakeawayData,
  LibraryTab,
  RegionCode,
  RSSCategory,
  RSSSource,
  ShareTarget,
  TakeawayCitation,
  ThemeMode,
  TimezoneCode,
} from '../types/rss';
import {
  getArticleStorageKey,
  PinnedCategoriesByRegion,
  readBookmarks,
  readMutedPublishers,
  readPinnedCategories,
  readReadHistory,
  writeBookmarks,
  writeMutedPublishers,
  writePinnedCategories,
  writeReadHistory,
} from '../services/readerPrefsService';
import {
  fetchCategoryArticles,
  fetchRSSDirectory,
  getCuratedAllSources,
} from '../services/rssService';
import {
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
  messages: UIMessages;
  setRegion: (region: RegionCode) => void;
  timezone: TimezoneCode;
  setTimezone: (tz: TimezoneCode) => void;
  categories: RSSCategory[];
  sources: RSSSource[];
  activeCategory: string;
  activeSource: string;
  searchQuery: string;
  searchAllCached: boolean;
  cachedCategoryCountForSearch: number;
  articles: ArticleItem[];
  filteredArticles: ArticleItem[];
  hiddenMutedCount: number;
  availableSourcesInView: RSSSource[];
  loading: boolean;
  isRefreshing: boolean;
  selectedArticle: ArticleItem | null;
  shareTarget: ShareTarget;
  theme: ThemeMode;
  libraryOpen: boolean;
  libraryTab: LibraryTab;
  bookmarks: ArticleItem[];
  mutedPublishers: string[];
  pinnedCategories: string[];
  readHistoryCount: number;
  setActiveCategory: (categoryId: string) => void;
  setActiveSource: (sourceId: string) => void;
  setSearchQuery: (query: string) => void;
  setSearchAllCached: (allCached: boolean) => void;
  setSelectedArticle: (article: ArticleItem | null) => void;
  openCitationArticle: (citation: TakeawayCitation) => void;
  openShareArticle: (article: ArticleItem) => void;
  openShareSite: () => void;
  closeShare: () => void;
  openLibrary: (tab?: LibraryTab) => void;
  closeLibrary: () => void;
  setLibraryTab: (tab: LibraryTab) => void;
  toggleTheme: () => void;
  refreshCurrentView: () => Promise<void>;
  isBookmarked: (article: Pick<ArticleItem, 'id' | 'link'>) => boolean;
  toggleBookmark: (article: ArticleItem) => void;
  clearBookmarks: () => void;
  isArticleRead: (article: Pick<ArticleItem, 'id' | 'link'>) => boolean;
  markArticleRead: (article: Pick<ArticleItem, 'id' | 'link'>) => void;
  resetReadHistory: () => void;
  isPublisherMuted: (publisherName: string) => boolean;
  toggleMutePublisher: (publisherName: string) => void;
  isCategoryPinned: (categoryId: string) => boolean;
  togglePinCategory: (categoryId: string) => void;
  getTakeawayStateForCategory: (categoryId: string) => {
    takeaway: CategoryTakeawayData | null;
    sampleCount: number;
    loading: boolean;
    error: string | null;
    collapsed: boolean;
  };
  generateCategoryTakeaway: (categoryId: string) => Promise<void>;
  toggleTakeawayCollapsed: (categoryId: string) => void;
}

export const NewsContext = createContext<NewsContextValue | undefined>(
  undefined
);

const THEME_STORAGE_KEY = 'briefly-theme';
const REGION_STORAGE_KEY = 'briefly_region';
const TIMEZONE_STORAGE_KEY = 'briefly_timezone';
const FEED_CACHE_STORAGE_KEY = 'briefly_feed_cache_v2';
const MAX_PERSISTED_CATEGORIES = 8;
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
  const [rawCategories, setRawCategories] = useState<RSSCategory[]>([]);
  const [sources, setSources] = useState<RSSSource[]>([]);
  const [activeCategory, setActiveCategoryState] = useState<string>('all');
  const [activeSource, setActiveSource] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchAllCached, setSearchAllCached] = useState<boolean>(true);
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
  const [libraryOpen, setLibraryOpen] = useState<boolean>(false);
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('saved');

  // Stateless reader preferences (localStorage)
  const [bookmarks, setBookmarks] = useState<ArticleItem[]>(() =>
    readBookmarks()
  );
  const [readHistory, setReadHistory] = useState<string[]>(() =>
    readReadHistory()
  );
  const [mutedPublishers, setMutedPublishers] = useState<string[]>(() =>
    readMutedPublishers()
  );
  const [pinnedByRegion, setPinnedByRegion] =
    useState<PinnedCategoriesByRegion>(() => readPinnedCategories());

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
    Partial<
      Record<RegionCode, { categories: RSSCategory[]; sources: RSSSource[] }>
    >
  >({});
  const activeRegionRef = useRef<RegionCode>(region);
  const feedAbortRef = useRef<AbortController | null>(null);
  const takeawayAbortRef = useRef<Record<string, AbortController>>({});
  const fetchedInSessionRef = useRef<Set<string>>(new Set());

  const messages = useMemo(() => getMessages(region), [region]);

  useEffect(() => {
    activeRegionRef.current = region;
    if (typeof document !== 'undefined') {
      document.documentElement.lang = region === 'ID' ? 'id' : 'en';
    }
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
      const m = getMessages(activeRegionRef.current);
      showMonochromeAlert(
        m.offline.alertTitle,
        m.offline.alertBody,
        'warning',
        m.common.close
      );
    };
    window.addEventListener('offline', handleOffline);
    return () => window.removeEventListener('offline', handleOffline);
  }, []);

  const pinnedCategories = useMemo(
    () => pinnedByRegion[region] || [],
    [pinnedByRegion, region]
  );

  // Put pinned categories first while preserving original order for the rest
  const categories = useMemo(() => {
    if (pinnedCategories.length === 0) return rawCategories;
    const pinnedSet = new Set(pinnedCategories);
    const pinnedList = rawCategories.filter((c) => pinnedSet.has(c.id));
    const restList = rawCategories.filter((c) => !pinnedSet.has(c.id));
    return [...pinnedList, ...restList];
  }, [rawCategories, pinnedCategories]);

  const loadCategoryFeeds = useCallback(
    async (
      targetRegion: RegionCode,
      categoryId: string,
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

      const m = getMessages(targetRegion);

      try {
        const { articles, failedSources, apiUnavailable } =
          await fetchCategoryArticles(
            targetRegion,
            categoryId,
            force,
            controller.signal
          );

        if (controller.signal.aborted) return;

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
            m.alerts.apiUnavailableTitle,
            m.alerts.apiUnavailableBody,
            'error',
            m.common.close
          );
        } else if (articles.length === 0 && failedSources.length > 0) {
          showMonochromeAlert(
            m.alerts.feedsFailedTitle,
            hasPersistedCache
              ? m.alerts.feedsFailedCachedBody
              : m.alerts.feedsFailedEmptyBody,
            'error',
            m.common.close
          );
        } else if (failedSources.length > 0) {
          const summary =
            failedSources.length === 1
              ? m.alerts.feedUnreachableSingle(failedSources[0])
              : m.alerts.feedUnreachableMulti(failedSources.length);
          showMonochromeToast(summary, 'warning');
        } else if (force) {
          showMonochromeToast(m.alerts.headlinesUpdatedToast, 'success');
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (activeRegionRef.current === targetRegion) {
          showMonochromeAlert(
            m.alerts.feedErrorTitle,
            m.alerts.feedErrorBody,
            'error',
            m.common.close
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
        setRawCategories(cachedDir.categories);
        setSources(cachedDir.sources);
      } else {
        setRawCategories([]);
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
        setRawCategories(dir.categories);
        setSources(dir.sources);
        await loadCategoryFeeds(targetRegion, 'all');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setLoading(false);
        const m = getMessages(targetRegion);
        showMonochromeAlert(
          m.alerts.configErrorTitle,
          m.alerts.configErrorBody,
          'error',
          m.common.close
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
      setRawCategories(cachedDir ? cachedDir.categories : []);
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
      if (rawCategories.length > 0) {
        void loadCategoryFeeds(region, categoryId);
      }
    },
    [region, rawCategories.length, loadCategoryFeeds]
  );

  const refreshCurrentView = useCallback(async () => {
    if (rawCategories.length === 0) return;
    await loadCategoryFeeds(region, activeCategory, {
      forceRefresh: true,
    });
  }, [region, activeCategory, rawCategories.length, loadCategoryFeeds]);

  const markArticleRead = useCallback(
    (article: Pick<ArticleItem, 'id' | 'link'>) => {
      const key = getArticleStorageKey(article);
      setReadHistory((prev) => {
        if (prev[0] === key) return prev;
        const next = [key, ...prev.filter((item) => item !== key)];
        writeReadHistory(next);
        return next;
      });
    },
    []
  );

  const setSelectedArticle = useCallback(
    (article: ArticleItem | null) => {
      setSelectedArticleState(article);
      if (article) {
        markArticleRead(article);
      }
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
    },
    [markArticleRead]
  );

  const openShareArticle = useCallback((article: ArticleItem) => {
    setShareTarget({ type: 'article', article });
  }, []);

  const openShareSite = useCallback(() => {
    setShareTarget({ type: 'site' });
  }, []);

  const closeShare = useCallback(() => {
    setShareTarget(null);
  }, []);

  const openLibrary = useCallback((tab: LibraryTab = 'saved') => {
    setLibraryTab(tab);
    setLibraryOpen(true);
  }, []);

  const closeLibrary = useCallback(() => {
    setLibraryOpen(false);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  // Bookmarks helpers
  const bookmarkKeySet = useMemo(
    () => new Set(bookmarks.map((item) => getArticleStorageKey(item))),
    [bookmarks]
  );

  const isBookmarked = useCallback(
    (article: Pick<ArticleItem, 'id' | 'link'>) =>
      bookmarkKeySet.has(getArticleStorageKey(article)),
    [bookmarkKeySet]
  );

  const toggleBookmark = useCallback(
    (article: ArticleItem) => {
      const key = getArticleStorageKey(article);
      const m = getMessages(activeRegionRef.current);
      setBookmarks((prev) => {
        const exists = prev.some((item) => getArticleStorageKey(item) === key);
        const next = exists
          ? prev.filter((item) => getArticleStorageKey(item) !== key)
          : [article, ...prev];
        writeBookmarks(next);
        showMonochromeToast(
          exists
            ? m.library.bookmarkRemovedToast
            : m.library.bookmarkAddedToast,
          exists ? 'info' : 'success'
        );
        return next;
      });
    },
    []
  );

  const clearBookmarks = useCallback(() => {
    setBookmarks([]);
    writeBookmarks([]);
  }, []);

  // Read history helpers
  const readKeySet = useMemo(() => new Set(readHistory), [readHistory]);

  const isArticleRead = useCallback(
    (article: Pick<ArticleItem, 'id' | 'link'>) =>
      readKeySet.has(getArticleStorageKey(article)),
    [readKeySet]
  );

  const resetReadHistory = useCallback(() => {
    setReadHistory([]);
    writeReadHistory([]);
    const m = getMessages(activeRegionRef.current);
    showMonochromeToast(m.library.readHistoryClearedToast, 'info');
  }, []);

  // Muted publishers helpers
  const mutedSet = useMemo(
    () => new Set(mutedPublishers.map((n) => n.trim().toLowerCase())),
    [mutedPublishers]
  );

  const isPublisherMuted = useCallback(
    (publisherName: string) => mutedSet.has(publisherName.trim().toLowerCase()),
    [mutedSet]
  );

  const toggleMutePublisher = useCallback((publisherName: string) => {
    const cleanName = publisherName.trim();
    if (!cleanName) return;
    const normalized = cleanName.toLowerCase();
    const m = getMessages(activeRegionRef.current);

    setMutedPublishers((prev) => {
      const exists = prev.some((p) => p.trim().toLowerCase() === normalized);
      const next = exists
        ? prev.filter((p) => p.trim().toLowerCase() !== normalized)
        : [cleanName, ...prev];
      writeMutedPublishers(next);
      showMonochromeToast(
        exists
          ? m.library.publisherUnmutedToast(cleanName)
          : m.library.publisherMutedToast(cleanName),
        'info'
      );
      return next;
    });
  }, []);

  // Pinned categories helpers
  const pinnedSet = useMemo(
    () => new Set(pinnedCategories),
    [pinnedCategories]
  );

  const isCategoryPinned = useCallback(
    (categoryId: string) => pinnedSet.has(categoryId),
    [pinnedSet]
  );

  const togglePinCategory = useCallback(
    (categoryId: string) => {
      setPinnedByRegion((prev) => {
        const current = prev[region] || [];
        const exists = current.includes(categoryId);
        const nextForRegion = exists
          ? current.filter((id) => id !== categoryId)
          : [...current, categoryId];
        const next: PinnedCategoriesByRegion = {
          ...prev,
          [region]: nextForRegion,
        };
        writePinnedCategories(next);
        return next;
      });
    },
    [region]
  );

  const activeCacheKey = getCacheKey(region, activeCategory);
  const articles = useMemo(
    () => articlesByCategory[activeCacheKey] || [],
    [articlesByCategory, activeCacheKey]
  );

  // Pool of all cached articles for the current region (used for cross-category search & citation lookup)
  const { cachedRegionArticles, cachedCategoryCountForSearch } = useMemo(() => {
    const prefix = `${region}:`;
    const merged: ArticleItem[] = [];
    const seenCats = new Set<string>();

    for (const [key, list] of Object.entries(articlesByCategory)) {
      if (!key.startsWith(prefix) || !Array.isArray(list) || list.length === 0) {
        continue;
      }
      for (const item of list) {
        merged.push(item);
        if (item.categoryId) seenCats.add(item.categoryId);
      }
    }

    return {
      cachedRegionArticles: deduplicateArticles(merged),
      cachedCategoryCountForSearch: seenCats.size,
    };
  }, [articlesByCategory, region]);

  const openCitationArticle = useCallback(
    (citation: TakeawayCitation) => {
      const targetKey = getArticleStorageKey({
        id: citation.link,
        link: citation.link,
      });
      const existing = cachedRegionArticles.find(
        (item) => getArticleStorageKey(item) === targetKey
      );
      if (existing) {
        setSelectedArticle(existing);
        return;
      }

      const parsedMs = citation.pubDate ? Date.parse(citation.pubDate) : 0;
      const fallbackArticle: ArticleItem = {
        id: `citation-${targetKey.slice(0, 32)}`,
        title: citation.title,
        link: citation.link,
        description: citation.description,
        ...(citation.imageUrl ? { imageUrl: citation.imageUrl } : {}),
        pubDate: citation.pubDate || '',
        timestamp: Number.isFinite(parsedMs) && parsedMs > 0 ? parsedMs : 0,
        sourceId: 'citation',
        sourceName: citation.sourceName,
        categoryId: activeCategory,
        categoryName: citation.categoryName,
        region,
      };
      setSelectedArticle(fallbackArticle);
    },
    [cachedRegionArticles, activeCategory, region, setSelectedArticle]
  );

  const availableSourcesInView = useMemo(() => {
    const regionPrefix = `${region.toLowerCase()}-`;
    const regionalSources = sources.filter((src) =>
      src.id.startsWith(regionPrefix)
    );

    if (activeCategory === 'all') {
      const curated = getCuratedAllSources(categories, regionalSources, 2);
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

  const { filteredArticles, hiddenMutedCount } = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const basePool =
      query && searchAllCached ? cachedRegionArticles : articles;

    let mutedHidden = 0;
    const result = basePool.filter((item) => {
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
        const inCategory = item.categoryName.toLowerCase().includes(query);
        if (!inTitle && !inDesc && !inSource && !inCategory) {
          return false;
        }
      }

      if (mutedSet.has(item.sourceName.trim().toLowerCase())) {
        mutedHidden += 1;
        return false;
      }

      return true;
    });

    return { filteredArticles: result, hiddenMutedCount: mutedHidden };
  }, [
    articles,
    cachedRegionArticles,
    activeSource,
    searchQuery,
    searchAllCached,
    mutedSet,
  ]);

  const getTakeawayStateForCategory = useCallback(
    (categoryId: string) => {
      const slotKey = getTakeawaySlotKey(region, categoryId);
      const rawEntry = takeawaysByKey[slotKey];
      const takeaway =
        rawEntry && !isTakeawayExpired(rawEntry) ? rawEntry : null;

      const sampleCount =
        categoryId === 'all'
          ? Math.min(15, articles.length)
          : Math.min(
              15,
              articles.filter((a) => a.categoryId === categoryId).length
            );

      return {
        takeaway,
        sampleCount,
        loading: Boolean(takeawayLoadingByKey[slotKey]),
        error: takeawayErrorByKey[slotKey] ?? null,
        collapsed: Boolean(takeawayCollapsedByKey[slotKey]),
      };
    },
    [
      region,
      articles,
      takeawaysByKey,
      takeawayLoadingByKey,
      takeawayErrorByKey,
      takeawayCollapsedByKey,
    ]
  );

  const generateCategoryTakeaway = useCallback(
    async (categoryId: string) => {
      if (!categoryId) return;

      const targetRegion = region;
      const slotKey = getTakeawaySlotKey(targetRegion, categoryId);

      takeawayAbortRef.current[slotKey]?.abort();
      const controller = new AbortController();
      takeawayAbortRef.current[slotKey] = controller;

      setTakeawayLoadingByKey((prev) => ({ ...prev, [slotKey]: true }));
      setTakeawayErrorByKey((prev) => ({ ...prev, [slotKey]: null }));
      setTakeawayCollapsedByKey((prev) => ({ ...prev, [slotKey]: false }));

      try {
        const result = await requestCategoryTakeaway({
          region: targetRegion,
          categoryId,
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
    [region]
  );

  const toggleTakeawayCollapsed = useCallback(
    (categoryId: string) => {
      const slotKey = getTakeawaySlotKey(region, categoryId);
      setTakeawayCollapsedByKey((prev) => ({
        ...prev,
        [slotKey]: !prev[slotKey],
      }));
    },
    [region]
  );

  const value = useMemo<NewsContextValue>(
    () => ({
      region,
      messages,
      setRegion,
      timezone,
      setTimezone,
      categories,
      sources,
      activeCategory,
      activeSource,
      searchQuery,
      searchAllCached,
      cachedCategoryCountForSearch,
      articles,
      filteredArticles,
      hiddenMutedCount,
      availableSourcesInView,
      loading,
      isRefreshing,
      selectedArticle,
      shareTarget,
      theme,
      libraryOpen,
      libraryTab,
      bookmarks,
      mutedPublishers,
      pinnedCategories,
      readHistoryCount: readHistory.length,
      setActiveCategory,
      setActiveSource,
      setSearchQuery,
      setSearchAllCached,
      setSelectedArticle,
      openCitationArticle,
      openShareArticle,
      openShareSite,
      closeShare,
      openLibrary,
      closeLibrary,
      setLibraryTab,
      toggleTheme,
      refreshCurrentView,
      isBookmarked,
      toggleBookmark,
      clearBookmarks,
      isArticleRead,
      markArticleRead,
      resetReadHistory,
      isPublisherMuted,
      toggleMutePublisher,
      isCategoryPinned,
      togglePinCategory,
      getTakeawayStateForCategory,
      generateCategoryTakeaway,
      toggleTakeawayCollapsed,
    }),
    [
      region,
      messages,
      setRegion,
      timezone,
      setTimezone,
      categories,
      sources,
      activeCategory,
      activeSource,
      searchQuery,
      searchAllCached,
      cachedCategoryCountForSearch,
      articles,
      filteredArticles,
      hiddenMutedCount,
      availableSourcesInView,
      loading,
      isRefreshing,
      selectedArticle,
      shareTarget,
      theme,
      libraryOpen,
      libraryTab,
      bookmarks,
      mutedPublishers,
      pinnedCategories,
      readHistory.length,
      setActiveCategory,
      setSelectedArticle,
      openCitationArticle,
      openShareArticle,
      openShareSite,
      closeShare,
      openLibrary,
      closeLibrary,
      toggleTheme,
      refreshCurrentView,
      isBookmarked,
      toggleBookmark,
      clearBookmarks,
      isArticleRead,
      markArticleRead,
      resetReadHistory,
      isPublisherMuted,
      toggleMutePublisher,
      isCategoryPinned,
      togglePinCategory,
      getTakeawayStateForCategory,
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
