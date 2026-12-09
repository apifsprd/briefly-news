import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  NormalizedArticle,
  parseXmlToArticles,
} from './shared/feedParser';
import { DEFAULT_OG_IMAGE_PATH, injectOpenGraphHtml } from './shared/ogMeta';
import {
  safeFetchWithRedirectGuard,
  validateExternalHttpUrl,
} from './shared/ssrfGuard';
import {
  TAKEAWAY_MAX_ARTICLES,
  TakeawayApiRequest,
} from './shared/takeaways';
import { getOrGenerateCategoryTakeaway } from './server/takeawayService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RSSFeedEntry {
  name: string;
  url: string;
}

interface RSSCategory {
  id: string;
  name: string;
  feeds: RSSFeedEntry[];
}

interface RSSDirectory {
  categories: RSSCategory[];
}

interface CacheEntry {
  expiresAt: number;
  items: NormalizedArticle[];
}

const CACHE_TTL_MS = 60 * 1000;
const feedCache = new Map<string, CacheEntry>();

function loadAllowedUrls(): Set<string> {
  const fileNames = ['rss.json', 'rss-id.json'];
  const baseDirs = [
    path.resolve(__dirname, 'public'),
    path.resolve(__dirname, 'dist'),
  ];
  const urls = new Set<string>();

  for (const baseDir of baseDirs) {
    let loadedFromDir = false;
    for (const fileName of fileNames) {
      const rssPath = path.join(baseDir, fileName);
      try {
        if (!fs.existsSync(rssPath)) continue;
        const raw = fs.readFileSync(rssPath, 'utf-8');
        const directory = JSON.parse(raw) as RSSDirectory;
        for (const category of directory.categories || []) {
          for (const feed of category.feeds || []) {
            if (feed.url) {
              urls.add(feed.url.trim());
              loadedFromDir = true;
            }
          }
        }
      } catch {
        // Ignore invalid or unreadable directory file
      }
    }
    if (loadedFromDir && urls.size > 0) {
      return urls;
    }
  }

  return urls;
}

let allowedFeedUrls = loadAllowedUrls();

function isAllowedFeedUrl(feedUrl: string): boolean {
  if (allowedFeedUrls.has(feedUrl)) return true;
  // Refresh directory allowlist in case rss.json / rss-id.json changed on disk
  allowedFeedUrls = loadAllowedUrls();
  return allowedFeedUrls.size === 0 || allowedFeedUrls.has(feedUrl);
}

function getRequestOrigin(req: express.Request): string {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim();
  const forwardedHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim();
  const host = forwardedHost || req.get('host') || '';
  if (host) {
    const proto = forwardedProto || req.protocol || 'https';
    return `${proto}://${host}`;
  }
  return (process.env.APP_URL || '').replace(/\/+$/, '');
}

async function createServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  const OG_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const OG_ALLOWED_IMAGE_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
  ]);

  const sendDefaultOgImage = (res: express.Response) => {
    const relativeAsset = DEFAULT_OG_IMAGE_PATH.replace(/^\/+/, '');
    const candidates = [
      path.resolve(__dirname, 'public', relativeAsset),
      path.resolve(__dirname, 'dist', relativeAsset),
    ];
    const existing = candidates.find((p) => fs.existsSync(p));
    if (existing) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.sendFile(existing);
      return;
    }
    res.status(404).end();
  };

  app.get('/api/og-image', async (req, res) => {
    const targetUrl = validateExternalHttpUrl(String(req.query.url || ''));

    if (!targetUrl) {
      sendDefaultOgImage(res);
      return;
    }

    try {
      const upstream = await safeFetchWithRedirectGuard(targetUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'image/jpeg,image/png,image/webp,image/gif;q=0.9,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(4500),
      });

      if (!upstream.ok) {
        sendDefaultOgImage(res);
        return;
      }

      const rawType = (upstream.headers.get('content-type') || '')
        .split(';')[0]
        .trim()
        .toLowerCase();

      if (!OG_ALLOWED_IMAGE_TYPES.has(rawType)) {
        sendDefaultOgImage(res);
        return;
      }

      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (contentLength > OG_MAX_IMAGE_BYTES) {
        sendDefaultOgImage(res);
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > OG_MAX_IMAGE_BYTES) {
        sendDefaultOgImage(res);
        return;
      }

      res.setHeader(
        'Content-Type',
        rawType === 'image/jpg' ? 'image/jpeg' : rawType
      );
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(200).send(Buffer.from(arrayBuf));
    } catch {
      sendDefaultOgImage(res);
    }
  });

  app.get('/api/feed', async (req, res) => {
    const feedUrl = String(req.query.url || '').trim();
    const sourceId = String(req.query.sourceId || 'unknown').trim();
    const sourceName = String(req.query.sourceName || 'Unknown Source').trim();
    const categoryId = String(req.query.categoryId || 'general').trim();
    const categoryName = String(req.query.categoryName || 'General').trim();
    const forceRefresh = req.query.refresh === '1';

    res.setHeader('Content-Type', 'application/json');

    if (!feedUrl) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(400).json({ status: 'error', message: 'Missing feed URL parameter.' });
      return;
    }

    const validatedUrl = validateExternalHttpUrl(feedUrl);
    if (!validatedUrl || !isAllowedFeedUrl(feedUrl)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({
        status: 'error',
        message: 'Feed URL is not in the configured directory.',
      });
      return;
    }

    const cacheKey = `${feedUrl}::${sourceId}`;
    const cached = feedCache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
      res.status(200).json({ status: 'ok', items: cached.items });
      return;
    }

    try {
      const response = await safeFetchWithRedirectGuard(validatedUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; BrieflyReader/1.0)',
          Accept:
            'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        throw new Error(`Publisher responded with ${response.status}`);
      }

      const xmlData = await response.text();
      const items = parseXmlToArticles(xmlData, {
        sourceId,
        sourceName,
        categoryId,
        categoryName,
      });

      feedCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        items,
      });

      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
      res.status(200).json({ status: 'ok', items });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Unable to fetch RSS feed.';
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).json({ status: 'error', message });
    }
  });

  app.post(
    '/api/takeaways',
    express.json({ limit: '64kb' }),
    async (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');

      const body = (req.body || {}) as Partial<TakeawayApiRequest>;
      const region = body.region === 'GLOBAL' ? 'GLOBAL' : body.region === 'ID' ? 'ID' : null;
      const categoryId =
        typeof body.categoryId === 'string' ? body.categoryId.trim().slice(0, 64) : '';
      const categoryName =
        typeof body.categoryName === 'string'
          ? body.categoryName.trim().slice(0, 80)
          : '';
      const rawArticles = Array.isArray(body.articles)
        ? body.articles.slice(0, TAKEAWAY_MAX_ARTICLES)
        : [];
      const forceRefresh = Boolean(body.forceRefresh);

      if (!region || !categoryId || categoryId === 'all' || rawArticles.length === 0) {
        res.status(400).json({
          status: 'error',
          code: 'INVALID_REQUEST',
          message:
            'A specific categoryId, region, and articles list are required for category takeaway generation.',
        });
        return;
      }

      try {
        const takeaway = await getOrGenerateCategoryTakeaway({
          region,
          categoryId,
          categoryName: categoryName || categoryId,
          articles: rawArticles,
          forceRefresh,
        });

        res.status(200).json({
          status: 'ok',
          takeaway,
        });
      } catch (error: unknown) {
        const errObj = error as {
          statusCode?: number;
          errorCode?: string;
          message?: string;
        };
        const statusCode =
          typeof errObj?.statusCode === 'number' ? errObj.statusCode : 502;
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to generate category takeaway.';
        res.status(statusCode).json({
          status: 'error',
          code: errObj?.errorCode || 'TAKEAWAY_ERROR',
          message,
        });
      }
    }
  );

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      const template = fs.readFileSync(distIndexPath, 'utf-8');
      const origin = getRequestOrigin(req);
      const pageUrl = origin
        ? `${origin}${req.originalUrl}`
        : req.originalUrl || '/';
      const html = injectOpenGraphHtml(template, {
        origin,
        pageUrl,
        storyParam: typeof req.query.story === 'string' ? req.query.story : null,
      });
      res
        .status(200)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(html);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });

    app.get(['/', '/index.html'], async (req, res, next) => {
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        const rawTemplate = fs.readFileSync(templatePath, 'utf-8');
        const transformed = await vite.transformIndexHtml(
          req.originalUrl,
          rawTemplate
        );
        const origin = getRequestOrigin(req);
        const pageUrl = origin
          ? `${origin}${req.originalUrl}`
          : req.originalUrl || '/';
        const html = injectOpenGraphHtml(transformed, {
          origin,
          pageUrl,
          storyParam: typeof req.query.story === 'string' ? req.query.story : null,
        });
        res
          .status(200)
          .setHeader('Content-Type', 'text/html; charset=utf-8')
          .end(html);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Briefly server listening on http://localhost:${PORT}`);
  });
}

createServer();
