import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleCategoryRequest } from './shared/api/categoryHandler';
import { handleFeedRequest } from './shared/api/feedHandler';
import { handleTakeawayRequest } from './shared/api/takeawayHandler';
import { injectOpenGraphHtml } from './shared/ogMeta';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

function expressToWebRequest(req: express.Request, rawBody?: string): Request {
  const origin = getRequestOrigin(req) || 'http://localhost:3000';
  const url = `${origin}${req.originalUrl}`;
  const headers = new Headers();

  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      headers.set(key, value.join(', '));
    } else {
      headers.set(key, value);
    }
  }

  const hasBody =
    req.method !== 'GET' && req.method !== 'HEAD' && rawBody !== undefined;

  return new Request(url, {
    method: req.method,
    headers,
    ...(hasBody ? { body: rawBody } : {}),
  });
}

async function sendWebResponse(
  res: express.Response,
  webResponse: Response
): Promise<void> {
  res.status(webResponse.status);
  webResponse.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  const text = await webResponse.text();
  if (text.length === 0) {
    res.end();
  } else {
    res.send(text);
  }
}

async function createServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.all('/api/category', async (req, res) => {
    const webResp = await handleCategoryRequest(expressToWebRequest(req));
    await sendWebResponse(res, webResp);
  });

  app.all('/api/feed', async (req, res) => {
    const webResp = await handleFeedRequest(expressToWebRequest(req));
    await sendWebResponse(res, webResp);
  });

  app.all(
    '/api/takeaways',
    express.text({ type: '*/*', limit: '32kb' }),
    async (req, res) => {
      const rawBody = typeof req.body === 'string' ? req.body : undefined;
      const webResp = await handleTakeawayRequest(
        expressToWebRequest(req, rawBody),
        {
          GEMINI_API_KEY: process.env.GEMINI_API_KEY,
          GEMINI_MODEL: process.env.GEMINI_MODEL,
          APP_URL: process.env.APP_URL,
        }
      );
      await sendWebResponse(res, webResp);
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
