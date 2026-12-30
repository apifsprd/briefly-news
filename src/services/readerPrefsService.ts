import { normalizeArticleUrl } from '../../shared/feedParser';
import { ArticleItem, RegionCode } from '../types/rss';

const BOOKMARKS_STORAGE_KEY = 'briefly_bookmarks_v1';
const READ_IDS_STORAGE_KEY = 'briefly_read_ids_v1';
const MUTED_PUBLISHERS_STORAGE_KEY = 'briefly_muted_publishers_v1';
const PINNED_CATEGORIES_STORAGE_KEY = 'briefly_pinned_categories_v1';

const MAX_BOOKMARKS = 100;
const MAX_READ_HISTORY = 500;

export function getArticleStorageKey(
  article: Pick<ArticleItem, 'link' | 'id'>
): string {
  if (article.link && article.link !== '#') {
    return normalizeArticleUrl(article.link);
  }
  return article.id;
}

export function readBookmarks(): ArticleItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ArticleItem =>
        Boolean(item) &&
        typeof item.title === 'string' &&
        typeof item.link === 'string'
    );
  } catch {
    return [];
  }
}

export function writeBookmarks(items: ArticleItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = items.slice(0, MAX_BOOKMARKS).map((item) => ({
      ...item,
      // Keep bookmark snapshot compact in localStorage
      paragraphs: item.paragraphs?.slice(0, 3),
    }));
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors
  }
}

export function readReadHistory(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(READ_IDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function writeReadHistory(keys: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = keys.slice(0, MAX_READ_HISTORY);
    window.localStorage.setItem(READ_IDS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors
  }
}

export function readMutedPublishers(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MUTED_PUBLISHERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((name): name is string => typeof name === 'string');
  } catch {
    return [];
  }
}

export function writeMutedPublishers(names: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      MUTED_PUBLISHERS_STORAGE_KEY,
      JSON.stringify(names)
    );
  } catch {
    // Ignore quota errors
  }
}

export type PinnedCategoriesByRegion = Record<RegionCode, string[]>;

export function readPinnedCategories(): PinnedCategoriesByRegion {
  const fallback: PinnedCategoriesByRegion = { ID: [], GLOBAL: [] };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(PINNED_CATEGORIES_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PinnedCategoriesByRegion>;
    return {
      ID: Array.isArray(parsed?.ID)
        ? parsed.ID.filter((id): id is string => typeof id === 'string')
        : [],
      GLOBAL: Array.isArray(parsed?.GLOBAL)
        ? parsed.GLOBAL.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return fallback;
  }
}

export function writePinnedCategories(map: PinnedCategoriesByRegion): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PINNED_CATEGORIES_STORAGE_KEY,
      JSON.stringify(map)
    );
  } catch {
    // Ignore quota errors
  }
}
