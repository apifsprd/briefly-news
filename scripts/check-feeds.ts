import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { XMLParser } from 'fast-xml-parser';

interface FeedEntry {
  name: string;
  url: string;
}

interface CategoryEntry {
  id: string;
  name: string;
  feeds: FeedEntry[];
}

interface DirectoryFile {
  categories: CategoryEntry[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const FILES = ['public/rss.json', 'public/rss-id.json'];
const LIVE_MODE = process.argv.includes('--live');

function validateStaticDirectory(relPath: string): {
  errors: string[];
  warnings: string[];
  feeds: Array<{ categoryId: string; name: string; url: string }>;
} {
  const fullPath = path.join(rootDir, relPath);
  const errors: string[] = [];
  const warnings: string[] = [];
  const feeds: Array<{ categoryId: string; name: string; url: string }> = [];

  if (!fs.existsSync(fullPath)) {
    errors.push(`${relPath}: file not found`);
    return { errors, warnings, feeds };
  }

  let parsed: DirectoryFile;
  try {
    parsed = JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as DirectoryFile;
  } catch (err) {
    errors.push(`${relPath}: invalid JSON (${String(err)})`);
    return { errors, warnings, feeds };
  }

  if (!Array.isArray(parsed.categories) || parsed.categories.length === 0) {
    errors.push(`${relPath}: categories array is missing or empty`);
    return { errors, warnings, feeds };
  }

  const seenCategoryIds = new Set<string>();
  const seenUrls = new Set<string>();

  for (const cat of parsed.categories) {
    if (!cat.id || !cat.name) {
      errors.push(`${relPath}: category missing id or name`);
      continue;
    }
    if (seenCategoryIds.has(cat.id)) {
      errors.push(`${relPath}: duplicate category id "${cat.id}"`);
    }
    seenCategoryIds.add(cat.id);

    if (!Array.isArray(cat.feeds) || cat.feeds.length === 0) {
      warnings.push(`${relPath} [${cat.id}]: has no feeds`);
      continue;
    }

    const seenNamesInCat = new Set<string>();

    for (const feed of cat.feeds) {
      if (!feed.name?.trim() || !feed.url?.trim()) {
        errors.push(`${relPath} [${cat.id}]: feed missing name or url`);
        continue;
      }

      const normName = feed.name.trim().toLowerCase();
      if (seenNamesInCat.has(normName)) {
        errors.push(
          `${relPath} [${cat.id}]: duplicate feed name "${feed.name}" in same category`
        );
      }
      seenNamesInCat.add(normName);

      let urlObj: URL;
      try {
        urlObj = new URL(feed.url.trim());
      } catch {
        errors.push(`${relPath} [${cat.id}]: invalid URL "${feed.url}"`);
        continue;
      }

      if (urlObj.protocol !== 'https:' && urlObj.protocol !== 'http:') {
        errors.push(`${relPath} [${cat.id}]: unsupported protocol "${urlObj.protocol}"`);
      } else if (urlObj.protocol === 'http:') {
        warnings.push(`${relPath} [${cat.id}]: non-HTTPS feed "${feed.name}" (${feed.url})`);
      }

      if (seenUrls.has(feed.url.trim())) {
        warnings.push(`${relPath} [${cat.id}]: duplicate URL "${feed.url}"`);
      }
      seenUrls.add(feed.url.trim());

      feeds.push({ categoryId: cat.id, name: feed.name, url: feed.url.trim() });
    }
  }

  return { errors, warnings, feeds };
}

async function probeFeed(url: string): Promise<{ ok: boolean; reason?: string }> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BrieflyReader/1.0)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return { ok: false, reason: `HTTP ${res.status}` };
    }

    const text = await res.text();
    const parser = new XMLParser({ ignoreAttributes: false });
    const parsed = parser.parse(text) as Record<string, unknown>;
    const hasItems =
      Boolean((parsed as any)?.rss?.channel) ||
      Boolean((parsed as any)?.feed) ||
      Boolean((parsed as any)?.['rdf:RDF']) ||
      Boolean((parsed as any)?.urlset?.url);

    if (!hasItems) {
      return { ok: false, reason: 'Parsed response is not a recognized RSS/Atom/RDF/Sitemap feed' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

async function main() {
  let totalErrors = 0;
  let totalFeeds = 0;
  const allFeeds: Array<{ file: string; categoryId: string; name: string; url: string }> = [];

  for (const relPath of FILES) {
    const { errors, warnings, feeds } = validateStaticDirectory(relPath);
    totalFeeds += feeds.length;
    totalErrors += errors.length;

    console.log(`\nChecking ${relPath} (${feeds.length} feeds)...`);
    for (const w of warnings) console.warn(`  [WARN] ${w}`);
    for (const e of errors) console.error(`  [ERR]  ${e}`);
    if (errors.length === 0 && warnings.length === 0) {
      console.log('  OK - no schema, naming, or protocol issues.');
    }

    for (const f of feeds) {
      allFeeds.push({ file: relPath, ...f });
    }
  }

  if (LIVE_MODE) {
    console.log(`\nProbing ${allFeeds.length} live feeds...`);
    const CONCURRENCY = 8;
    let idx = 0;
    let failed = 0;

    async function worker() {
      while (idx < allFeeds.length) {
        const current = allFeeds[idx++];
        const result = await probeFeed(current.url);
        if (!result.ok) {
          failed++;
          console.warn(
            `  [FAIL] ${current.file} [${current.categoryId}] ${current.name}: ${result.reason} (${current.url})`
          );
        }
      }
    }

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    console.log(`Live probe finished: ${allFeeds.length - failed}/${allFeeds.length} reachable.`);
  }

  console.log(`\nSummary: ${totalFeeds} feeds checked, ${totalErrors} structural errors.`);
  if (totalErrors > 0) {
    process.exit(1);
  }
}

void main();
