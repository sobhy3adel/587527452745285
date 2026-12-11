import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createAdminAndSubscriberRouter } from './src/server/adminRoutes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

function sanitizeEnvValue(raw?: string): string {
  return String(raw || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

function sanitizeSupabaseUrl(raw?: string): string {
  let clean = sanitizeEnvValue(raw).replace(/\/+$/, '');
  const dashMatch = clean.match(/^https?:\/\/supabase\.com\/dashboard\/project\/([a-z0-9_-]+)/i);
  if (dashMatch && dashMatch[1]) {
    clean = `https://${dashMatch[1]}.supabase.co`;
  }
  clean = clean.replace(/\/rest\/v1.*$/i, '').replace(/\/+$/, '');
  return clean;
}

const SUPABASE_URL = sanitizeSupabaseUrl(process.env.SUPABASE_URL);
const SUPABASE_KEY = sanitizeEnvValue(process.env.SUPABASE_KEY);
const SUPABASE_EDGE_FUNCTION_URL = sanitizeEnvValue(process.env.SUPABASE_EDGE_FUNCTION_URL).replace(/\/+$/, '');
const EDGE_GATEWAY_SECRET = sanitizeEnvValue(process.env.EDGE_GATEWAY_SECRET);

function parseAllowedOrigins(): Set<string> {
  const out = new Set<string>();
  const rawList = [process.env.ALLOWED_ORIGINS, process.env.APP_URL].filter(Boolean).join(',');
  for (const item of rawList.split(',')) {
    const clean = sanitizeEnvValue(item).replace(/\/+$/, '');
    if (!clean) continue;
    out.add(clean.toLowerCase());
    try {
      out.add(new URL(clean).host.toLowerCase());
    } catch {
      // Allow plain host[:port] entries as well
    }
  }
  return out;
}

const ALLOWED_ORIGINS = parseAllowedOrigins();

interface RateBucket {
  timestamps: number[];
}

const rateBuckets = new Map<string, RateBucket>();

function createSlidingRateLimiter(opts: {
  bucketPrefix: string;
  windowMs: number;
  maxRequests: number;
  errorMessage: string;
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const key = `${opts.bucketPrefix}:${ip}`;
    const existing = rateBuckets.get(key) || { timestamps: [] };
    existing.timestamps = existing.timestamps.filter((t) => now - t < opts.windowMs);
    if (existing.timestamps.length >= opts.maxRequests) {
      return res.status(429).json({
        error: opts.errorMessage,
        message: opts.errorMessage,
      });
    }
    existing.timestamps.push(now);
    rateBuckets.set(key, existing);

    // Periodic cleanup to keep memory bounded
    if (rateBuckets.size > 2000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.timestamps.every((t) => now - t >= opts.windowMs)) {
          rateBuckets.delete(k);
        }
      }
    }
    return next();
  };
}

const AUTOMATED_BOT_UA_RE =
  /(curl\/|wget\/|python-requests|python-urllib|httpx|aiohttp|scrapy|postmanruntime|insomnia|go-http-client|libwww-perl|java\/\d|apache-httpclient)/i;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '25mb' }));

  // Baseline security headers on all responses (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    return next();
  });

  // Strict origin enforcement & no-store caching for all API endpoints
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');

    const origin = req.headers.origin;
    const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
    if (origin) {
      try {
        const parsedOrigin = new URL(origin);
        const originHost = parsedOrigin.host.toLowerCase();
        const originFull = origin.replace(/\/+$/, '').toLowerCase();
        const isAllowed =
          (reqHost && originHost === reqHost) ||
          ALLOWED_ORIGINS.has(originHost) ||
          ALLOWED_ORIGINS.has(originFull);

        if (isAllowed) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Vary', 'Origin');
        } else {
          return res.status(403).json({ error: 'Cross-origin API request denied.' });
        }
      } catch {
        return res.status(403).json({ error: 'Invalid request origin.' });
      }
    }

    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  // Block obvious automated CLI/scraper tools on subscriber content & auth endpoints
  app.use('/api/subscriber', (req, res, next) => {
    const ua = String(req.headers['user-agent'] || '');
    if (!ua || AUTOMATED_BOT_UA_RE.test(ua)) {
      return res.status(403).json({ error: 'Automated scraper access denied.' });
    }
    return next();
  });

  // Sliding-window rate limiters for auth & question bank scraping prevention
  const authLimiter = createSlidingRateLimiter({
    bucketPrefix: 'auth',
    windowMs: 5 * 60 * 1000,
    maxRequests: 25,
    errorMessage: 'Too many authentication attempts. Please wait a few minutes.',
  });
  const bankLimiter = createSlidingRateLimiter({
    bucketPrefix: 'bank',
    windowMs: 5 * 60 * 1000,
    maxRequests: 30,
    errorMessage: 'Question bank request rate limit reached. Please wait a moment.',
  });

  app.use('/api/subscriber/login', authLimiter);
  app.use('/api/subscriber/permissions', authLimiter);
  app.use('/api/admin/auth/login', authLimiter);
  app.use('/api/admin/auth/bootstrap', authLimiter);
  app.use('/api/subscriber/bank', bankLimiter);

  app.use(
    '/api',
    createAdminAndSubscriberRouter({
      supabaseUrl: SUPABASE_URL,
      supabaseKey: SUPABASE_KEY,
      edgeFunctionUrl: SUPABASE_EDGE_FUNCTION_URL,
      edgeGatewaySecret: EDGE_GATEWAY_SECRET,
      rootDir: __dirname,
      onBankUpdated: () => {
        // Admin bank writes persist directly to Supabase (and optionally through Edge Gateway)
      },
    })
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use('/admin', async (req, res, next) => {
      if (req.method !== 'GET') return next();
      try {
        const adminHtmlPath = path.resolve(__dirname, 'admin.html');
        const rawHtml = fs.readFileSync(adminHtmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use('/admin', (_req, res) => {
        res.sendFile(path.join(distPath, 'admin.html'));
      });
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`Exam Generator Studio running on http://${HOST}:${PORT}`);
  });
}

startServer();
