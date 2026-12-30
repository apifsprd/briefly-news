export type RegionCode = 'ID' | 'GLOBAL';

export type TimezoneCode = 'WIB' | 'ET' | 'UK' | 'UTC';

export interface TimezoneOption {
  code: TimezoneCode;
  label: string;
  ianaTimeZone: string;
  offsetLabel: string;
}

export interface RSSFeedItem {
  name: string;
  url: string;
}

export type RSSFeedEntry = RSSFeedItem;

export interface RSSCategory {
  id: string;
  name: string;
  feeds: RSSFeedItem[];
}

export interface RSSDirectorySchema {
  categories: RSSCategory[];
}

export type RSSDirectory = RSSDirectorySchema;

export interface RSSSource {
  id: string;
  name: string;
  brandKey?: string;
  categoryId: string;
  categoryName: string;
  url: string;
}

export interface ArticleItem {
  id: string;
  title: string;
  link: string;
  description: string;
  paragraphs?: string[];
  imageUrl?: string;
  pubDate: string;
  timestamp: number;
  sourceId: string;
  sourceName: string;
  categoryId: string;
  categoryName: string;
  region?: RegionCode;
}

export interface FeedApiResponse {
  status: 'ok' | 'error';
  message?: string;
  items?: ArticleItem[];
}

export interface CategoryApiResponse {
  status: 'ok' | 'error';
  message?: string;
  region?: RegionCode;
  categoryId?: string;
  chunk?: number;
  totalChunks?: number;
  totalSources?: number;
  articles?: ArticleItem[];
  failedSources?: string[];
  cachedAt?: string;
}

export type ThemeMode = 'light' | 'dark';

export type ShareTarget =
  | { type: 'site' }
  | { type: 'article'; article: ArticleItem }
  | null;

export type LibraryTab = 'saved' | 'muted' | 'pinned';

export type {
  CategoryTakeawayData,
  TakeawayApiResponse,
  TakeawayBullet,
  TakeawayCitation,
} from '../../shared/takeaways';
