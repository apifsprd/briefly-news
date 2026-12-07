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
}

export const NewsContext = createContext<NewsContextValue | undefined>(
  undefined
);

const THEME_STORAGE_KEY = 'briefly-theme';
const REGION_STORAGE_KEY = 'briefly_region';
const TIMEZONE_STORAGE_KEY = 'briefly_timezone';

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
  const [region, setRegionState] = useState<RegionCode>(getInitialRegion);
  const [timezone, setTimezoneState] =
    useState<TimezoneCode>(getInitialTimezone);
  const [categories, setCategories] = useState<RSSCategory[]>([]);
  const [sources, setSources] = useState<RSSSource[]>([]);
  const [activeCategory, setActiveCategoryState] = useState<string>('all');
  const [activeSource, setActiveSource] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [articlesByCategory, setArticlesByCategory] = useState<
    Record<string, ArticleItem[]>
  >({});
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedArticle, setSelectedArticleState] =
    useState<ArticleItem | null>(getInitialSharedArticle);
  const [shareTarget, setShareTarget] = useState<ShareTarget>(null);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  const cacheRef = useRef<Record<string, ArticleItem[]>>({});
  const directoryCacheRef = useRef<
    Partial<Record<RegionCode, { categories: RSSCategory[]; sources: RSSSource[] }>>
  >({});
  const activeRegionRef = useRef<RegionCode>(region);

  useEffect(() => {
    activeRegionRef.current = region;
  }, [region]);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  // Keep document Open Graph & Twitter Card meta tags synced with active article
  useEffect(() => {
    syncDocumentMetaTags(selectedArticle);
  }, [selectedArticle]);

  // Network offline alert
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

      if (!force && cacheRef.current[cacheKey]) {
        if (activeRegionRef.current === targetRegion) {
          setLoading(false);
        }
        return;
      }

      if (activeRegionRef.current === targetRegion) {
        if (force) {
          setIsRefreshing(true);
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
          await fetchBatchSources(targetSources, force, targetRegion);

        cacheRef.current[cacheKey] = articles;
        setArticlesByCategory((prev) => ({
          ...prev,
          [cacheKey]: articles,
        }));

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
            'None of the publishers in this category responded in time. Please check your connection or try refreshing.',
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
      } catch {
        if (activeRegionRef.current === targetRegion) {
          showMonochromeAlert(
            'Feed Error',
            'An unexpected error occurred while fetching RSS headlines.',
            'error'
          );
        }
      } finally {
        if (activeRegionRef.current === targetRegion) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    []
  );

  // Load regional RSS directory and curated 'all' feed whenever region changes
  useEffect(() => {
    let active = true;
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

      if (!cacheRef.current[initialCacheKey]) {
        setLoading(true);
      }

      try {
        const dir = cachedDir ?? (await fetchRSSDirectory(targetRegion));
        if (!active) return;

        directoryCacheRef.current[targetRegion] = dir;
        setCategories(dir.categories);
        setSources(dir.sources);
        await loadCategoryFeeds(
          targetRegion,
          'all',
          dir.categories,
          dir.sources
        );
      } catch {
        if (!active) return;
        setLoading(false);
        showMonochromeAlert(
          'Configuration Error',
          'Unable to load the RSS feed directory.',
          'error'
        );
      }
    })();

    return () => {
      active = false;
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
      if (query && !item.title.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
  }, [articles, activeSource, searchQuery]);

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
