import { XMLParser } from 'fast-xml-parser';

export interface NormalizedArticle {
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
}

export interface FeedMeta {
  sourceId: string;
  sourceName: string;
  categoryId: string;
  categoryName: string;
}

const TRACKING_QUERY_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'yclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
  'source',
  'ncid',
  'ocid',
  'cmpid',
  'guccounter',
  'guce_referrer',
  'guce_referrer_sig',
  'at_medium',
  'at_campaign',
  'taid',
  'ns_mchannel',
  'ns_source',
  'ns_campaign',
  'ns_linkname',
  'ns_fee',
]);

const ID_MONTH_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bjanuari\b/gi, 'Jan'],
  [/\bfebruari\b/gi, 'Feb'],
  [/\bmaret\b/gi, 'Mar'],
  [/\bapril\b/gi, 'Apr'],
  [/\bmei\b/gi, 'May'],
  [/\bjuni\b/gi, 'Jun'],
  [/\bjuli\b/gi, 'Jul'],
  [/\b(?:agustus|agu|ags)\b/gi, 'Aug'],
  [/\bseptember\b/gi, 'Sep'],
  [/\b(?:oktober|okt)\b/gi, 'Oct'],
  [/\bnovember\b/gi, 'Nov'],
  [/\b(?:desember|des)\b/gi, 'Dec'],
];

const ID_DAY_STRIP_REGEX =
  /\b(?:senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu)\b,?\s*/gi;

const TITLE_STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'into',
  'over',
  'after',
  'amid',
  'about',
  'says',
  'will',
  'have',
  'has',
  'are',
  'was',
  'were',
  'dan',
  'yang',
  'untuk',
  'dari',
  'pada',
  'dengan',
  'akan',
  'atau',
  'ini',
  'itu',
  'jadi',
  'bisa',
  'dalam',
  'saat',
  'oleh',
  'atas',
  'ke',
  'di',
]);

export function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function getRawText(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object' && raw !== null && '#text' in raw) {
    return String((raw as Record<string, unknown>)['#text'] ?? '');
  }
  return String(raw);
}

export function cleanPlainText(raw: unknown): string {
  const str = getRawText(raw);
  if (!str) return '';
  return decodeEntities(str)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncateBrief(text: string, maxLength = 200): string {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength).trimEnd() + '...';
}

export function extractReaderParagraphs(
  rawCandidates: unknown[],
  maxTotalChars = 1800
): string[] {
  const longestHtml = rawCandidates
    .map((candidate) => getRawText(candidate))
    .sort((a, b) => b.length - a.length)[0];

  if (!longestHtml) return [];

  const decoded = decodeEntities(longestHtml);
  // Preserve paragraph breaks from <p>, <br>, <div>, <li>, <h1-6>
  const withBreaks = decoded
    .replace(
      /<\s*(?:script|style)[^>]*>[\s\S]*?<\/\s*(?:script|style)\s*>/gi,
      ' '
    )
    .replace(/<\/?(?:p|div|li|blockquote|h[1-6]|tr)\b[^>]*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ');

  const rawParagraphs = withBreaks
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0);

  const paragraphs: string[] = [];
  let accumulated = 0;

  for (const para of rawParagraphs) {
    if (accumulated >= maxTotalChars) break;
    const remaining = maxTotalChars - accumulated;
    if (para.length > remaining && paragraphs.length > 0) {
      paragraphs.push(para.slice(0, remaining).trimEnd() + '...');
      break;
    }
    const clipped =
      para.length > maxTotalChars
        ? para.slice(0, maxTotalChars).trimEnd() + '...'
        : para;
    paragraphs.push(clipped);
    accumulated += clipped.length;
  }

  return paragraphs.slice(0, 8);
}

export function sanitizeHttpUrl(raw: unknown): string {
  let candidate = '';
  if (typeof raw === 'string') {
    candidate = raw.trim();
  } else if (Array.isArray(raw)) {
    const htmlLink = raw.find(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        ((entry as Record<string, unknown>)['@_rel'] === 'alternate' ||
          !(entry as Record<string, unknown>)['@_rel'])
    ) as Record<string, unknown> | undefined;
    const first = htmlLink || (raw[0] as Record<string, unknown> | undefined);
    candidate = String(first?.['@_href'] ?? first?.['#text'] ?? '').trim();
  } else if (typeof raw === 'object' && raw !== null) {
    const obj = raw as Record<string, unknown>;
    candidate = String(obj['@_href'] ?? obj['#text'] ?? '').trim();
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return '#';
}

export function normalizeArticleUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = '';
    parsed.hostname = parsed.hostname.toLowerCase();

    const keysToDelete: string[] = [];
    parsed.searchParams.forEach((_, key) => {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower)) {
        keysToDelete.push(key);
      }
    });
    for (const key of keysToDelete) {
      parsed.searchParams.delete(key);
    }

    parsed.searchParams.sort();
    if (parsed.pathname.length > 1) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '');
    }
    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

function tokenizeTitle(title: string): Set<string> {
  const cleaned = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = new Set<string>();
  for (const word of cleaned.split(' ')) {
    if (word.length < 3 || TITLE_STOPWORDS.has(word)) continue;
    tokens.add(word);
  }
  return tokens;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function articleRichnessScore(article: NormalizedArticle): number {
  let score = 0;
  if (article.imageUrl) score += 2;
  if (article.paragraphs && article.paragraphs.length > 1) score += 2;
  if (article.description.length > 60) score += 1;
  if (article.timestamp > 0) score += 1;
  return score;
}

export function deduplicateArticles<T extends NormalizedArticle>(
  articles: T[]
): T[] {
  const sorted = [...articles].sort((a, b) => {
    // Undated articles (timestamp === 0) always sink to the bottom
    if (a.timestamp === 0 && b.timestamp === 0) return 0;
    if (a.timestamp === 0) return 1;
    if (b.timestamp === 0) return -1;
    return b.timestamp - a.timestamp;
  });

  const kept: Array<{
    article: T;
    normalizedUrl: string;
    tokens: Set<string>;
  }> = [];
  const urlIndex = new Map<string, number>();
  const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

  for (const candidate of sorted) {
    const normalizedUrl = normalizeArticleUrl(candidate.link);

    const existingUrlIdx = urlIndex.get(normalizedUrl);
    if (existingUrlIdx !== undefined) {
      if (
        articleRichnessScore(candidate) >
        articleRichnessScore(kept[existingUrlIdx].article)
      ) {
        kept[existingUrlIdx] = {
          article: candidate,
          normalizedUrl,
          tokens: tokenizeTitle(candidate.title),
        };
      }
      continue;
    }

    const candidateTokens = tokenizeTitle(candidate.title);
    let matchedIdx = -1;

    if (candidateTokens.size >= 4) {
      for (let i = 0; i < kept.length; i += 1) {
        const existing = kept[i];
        if (existing.tokens.size < 4) continue;
        if (
          candidate.timestamp > 0 &&
          existing.article.timestamp > 0 &&
          Math.abs(candidate.timestamp - existing.article.timestamp) >
            FORTY_EIGHT_HOURS_MS
        ) {
          continue;
        }
        if (jaccardSimilarity(candidateTokens, existing.tokens) >= 0.78) {
          matchedIdx = i;
          break;
        }
      }
    }

    if (matchedIdx !== -1) {
      if (
        articleRichnessScore(candidate) >
        articleRichnessScore(kept[matchedIdx].article)
      ) {
        kept[matchedIdx] = {
          article: candidate,
          normalizedUrl,
          tokens: candidateTokens,
        };
        urlIndex.set(normalizedUrl, matchedIdx);
      }
      continue;
    }

    const nextIdx = kept.length;
    kept.push({
      article: candidate,
      normalizedUrl,
      tokens: candidateTokens,
    });
    urlIndex.set(normalizedUrl, nextIdx);
  }

  return kept.map((entry) => entry.article);
}

function isLikelyTrackingImage(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('feedburner.com') ||
    lower.includes('doubleclick.net') ||
    lower.includes('1x1') ||
    lower.includes('/pixel') ||
    lower.includes('stat.') ||
    lower.endsWith('.svg')
  );
}

export function validateImageCandidate(raw: unknown): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = decodeEntities(raw).trim();
  if (!trimmed || isLikelyTrackingImage(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return undefined;
}

function pickUrlFromMediaNode(node: unknown): string | undefined {
  if (!node) return undefined;
  if (Array.isArray(node)) {
    for (const entry of node) {
      const found = pickUrlFromMediaNode(entry);
      if (found) return found;
    }
    return undefined;
  }
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    const type = String(obj['@_type'] ?? '').toLowerCase();
    const medium = String(obj['@_medium'] ?? '').toLowerCase();
    const url = String(
      obj['@_url'] ?? obj['@_href'] ?? obj['url'] ?? obj['#text'] ?? ''
    );
    if (
      !type ||
      type.startsWith('image/') ||
      medium === 'image' ||
      /\.(jpe?g|png|webp|avif|gif)(\?|$)/i.test(url)
    ) {
      return validateImageCandidate(url);
    }
  }
  if (typeof node === 'string') {
    return validateImageCandidate(node);
  }
  return undefined;
}

function extractImageFromHtml(rawHtml: unknown): string | undefined {
  const html = getRawText(rawHtml);
  if (!html) return undefined;

  const imgRegex = /<img[^>]+?(?:src|data-src)=["']([^"']+)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = imgRegex.exec(html)) !== null) {
    const tag = match[0];
    if (/\b(?:width|height)=["']?1["']?\b/i.test(tag)) continue;
    const valid = validateImageCandidate(match[1]);
    if (valid) return valid;
  }
  return undefined;
}

function extractImageUrl(item: Record<string, any>): string | undefined {
  const mediaGroup = item?.['media:group'];
  const candidates = [
    pickUrlFromMediaNode(item?.['media:content']),
    pickUrlFromMediaNode(mediaGroup?.['media:content']),
    pickUrlFromMediaNode(item?.['media:thumbnail']),
    pickUrlFromMediaNode(mediaGroup?.['media:thumbnail']),
    pickUrlFromMediaNode(item?.enclosure),
    pickUrlFromMediaNode(item?.['itunes:image']),
    pickUrlFromMediaNode(item?.['image:image']?.['image:loc']),
    pickUrlFromMediaNode(item?.image),
    extractImageFromHtml(item?.['content:encoded']),
    extractImageFromHtml(item?.content),
    extractImageFromHtml(item?.description),
    extractImageFromHtml(item?.summary),
  ];

  return candidates.find((url): url is string => Boolean(url));
}

function extractRawItems(parsedObj: Record<string, any>): any[] {
  if (parsedObj?.rss?.channel?.item) {
    const items = parsedObj.rss.channel.item;
    return Array.isArray(items) ? items : [items];
  }
  if (parsedObj?.feed?.entry) {
    const entries = parsedObj.feed.entry;
    return Array.isArray(entries) ? entries : [entries];
  }
  if (parsedObj?.['rdf:RDF']?.item) {
    const items = parsedObj['rdf:RDF'].item;
    return Array.isArray(items) ? items : [items];
  }
  if (parsedObj?.urlset?.url) {
    const urls = parsedObj.urlset.url;
    return Array.isArray(urls) ? urls : [urls];
  }
  return [];
}

function normalizeDateString(raw: string): string {
  let normalized = raw
    .replace(ID_DAY_STRIP_REGEX, '')
    .replace(/\bWIB\b/gi, '+0700')
    .replace(/\bWITA\b/gi, '+0800')
    .replace(/\bWIT\b/gi, '+0900');

  for (const [pattern, replacement] of ID_MONTH_REPLACEMENTS) {
    normalized = normalized.replace(pattern, replacement);
  }

  return normalized.replace(/\s+/g, ' ').trim();
}

export function parseTimestamp(rawDate: unknown): { iso: string; ms: number } {
  const str = cleanPlainText(rawDate);
  if (str) {
    let parsed = Date.parse(str);
    if (Number.isNaN(parsed)) {
      parsed = Date.parse(normalizeDateString(str));
    }
    const maxAllowedMs = Date.now() + 24 * 60 * 60 * 1000;
    if (!Number.isNaN(parsed) && parsed > 0 && parsed <= maxAllowedMs) {
      return { iso: new Date(parsed).toISOString(), ms: parsed };
    }
  }
  // Never invent Date.now() for broken/missing dates — let undated stories sort to the bottom
  return { iso: '', ms: 0 };
}

function hashFnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function parseXmlToArticles(
  xmlData: string,
  meta: FeedMeta
): NormalizedArticle[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: true,
  });

  const parsedObj = parser.parse(xmlData) as Record<string, any>;
  const rawItems = extractRawItems(parsedObj).slice(0, 25);

  return rawItems
    .map((item: any) => {
      const newsNode = item?.['news:news'];
      const rawTitle = newsNode?.['news:title'] ?? item?.title ?? 'Untitled';
      const title = cleanPlainText(rawTitle) || 'Untitled';

      const link = sanitizeHttpUrl(item?.loc ?? item?.link ?? item?.guid);
      const normalizedLink = link !== '#' ? normalizeArticleUrl(link) : '#';

      const rawSummaryCandidate =
        item?.description ??
        item?.summary ??
        item?.content ??
        item?.['content:encoded'] ??
        newsNode?.['news:keywords'] ??
        '';
      const description = truncateBrief(cleanPlainText(rawSummaryCandidate), 200);

      const paragraphs = extractReaderParagraphs([
        item?.['content:encoded'],
        item?.content,
        item?.description,
        item?.summary,
      ]);

      const rawDate =
        item?.pubDate ??
        item?.published ??
        item?.updated ??
        item?.['dc:date'] ??
        newsNode?.['news:publication_date'];
      const { iso, ms } = parseTimestamp(rawDate);

      const imageUrl = extractImageUrl(item);

      return {
        id: `${meta.sourceId}-${hashFnv1a(normalizedLink)}`,
        title,
        link: normalizedLink,
        description,
        ...(paragraphs.length > 0 ? { paragraphs } : {}),
        ...(imageUrl ? { imageUrl } : {}),
        pubDate: iso,
        timestamp: ms,
        sourceId: meta.sourceId,
        sourceName: meta.sourceName,
        categoryId: meta.categoryId,
        categoryName: meta.categoryName,
      };
    })
    .filter((article) => article.title && article.link !== '#');
}
