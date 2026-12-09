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
  if (!text) return 'No summary available for this headline.';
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
    .replace(/<\s*(?:script|style)[^>]*>[\s\S]*?<\/\s*(?:script|style)\s*>/gi, ' ')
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
    const url = String(obj['@_url'] ?? obj['@_href'] ?? obj['url'] ?? obj['#text'] ?? '');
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

function parseTimestamp(rawDate: unknown): { iso: string; ms: number } {
  const str = cleanPlainText(rawDate);
  if (str) {
    const parsed = Date.parse(str);
    if (!Number.isNaN(parsed)) {
      return { iso: new Date(parsed).toISOString(), ms: parsed };
    }
  }
  const now = Date.now();
  return { iso: new Date(now).toISOString(), ms: now };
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
    .map((item: any, index: number) => {
      const newsNode = item?.['news:news'];
      const rawTitle = newsNode?.['news:title'] ?? item?.title ?? 'Untitled';
      const title = cleanPlainText(rawTitle) || 'Untitled';

      const link = sanitizeHttpUrl(item?.loc ?? item?.link ?? item?.guid);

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
        id: `${meta.sourceId}-${hashFnv1a(`${link}::${title}`)}-${index}`,
        title,
        link,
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
