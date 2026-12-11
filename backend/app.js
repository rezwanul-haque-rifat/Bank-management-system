import './env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pool } from './db.js';
import { ensureDatabaseReady } from './init.js';
import { HttpError } from './helpers.js';

import authRoutes from './routes/auth.routes.js';
import accountRoutes from './routes/account.routes.js';
import bankingRoutes from './routes/banking.routes.js';
import transactionRoutes from './routes/transactions.routes.js';
import featureRoutes from './routes/features.routes.js';
import cronRoutes from './routes/cron.routes.js';

/**
 * The Express application, without any listener.
 *
 * `backend/index.js` starts it on a port for local development and for
 * single-server hosting. Vercel imports this same app as a single Function.
 */
const app = express();

const isVercel = Boolean(process.env.VERCEL);

app.set('trust proxy', 1);
app.disable('x-powered-by');

/* ------------------------------------------------------------------ */
/* Security & parsing                                                  */
/* ------------------------------------------------------------------ */

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Same-origin requests have no Origin header. When no explicit allow-list
      // is configured we accept any origin, which is convenient for local dev.
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);
app.use(express.json({ limit: '1mb' }));

// Financial data must never be cached by browsers or intermediary caches.
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 240,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});
app.use('/api', apiLimiter);

/* ------------------------------------------------------------------ */
/* API routes                                                          */
/* ------------------------------------------------------------------ */

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('select 1');
    res.json({ ok: true, uptime: process.uptime(), time: new Date().toISOString() });
  } catch {
    res.status(503).json({ ok: false, error: 'Database unavailable' });
  }
});

// Prepare the database (connection + additive schema) on the first API call of
// each instance. On a long-running server this has already happened at boot,
// so the cached promise resolves immediately.
app.use('/api', async (_req, _res, next) => {
  try {
    await ensureDatabaseReady();
    next();
  } catch (error) {
    next(error);
  }
});

app.use('/api', authRoutes);
app.use('/api', accountRoutes);
app.use('/api', bankingRoutes);
app.use('/api', transactionRoutes);
app.use('/api', featureRoutes);
app.use('/api', cronRoutes);

/* ------------------------------------------------------------------ */
/* Static frontend (single-server deployments only)                    */
/* ------------------------------------------------------------------ */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../frontend/dist');

if (!isVercel && fs.existsSync(distDir)) {
  app.use(
    express.static(distDir, {
      maxAge: '1h',
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    })
  );
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

/* ------------------------------------------------------------------ */
/* Error handling                                                      */
/* ------------------------------------------------------------------ */

// eslint-disable-next-line no-unused-vars
app.use((error, _req, res, _next) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request is too large.' });
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }
  if (error.code === '22001') {
    return res.status(400).json({ error: 'One of the fields is too long. Please shorten it and try again.' });
  }
  if (error.code === '23505') {
    return res.status(409).json({ error: 'This record already exists.' });
  }
  if (error.code === '23503') {
    return res.status(400).json({ error: 'The related record could not be found. Please start again.' });
  }

  console.error(error);
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

export { isVercel };
export default app;
