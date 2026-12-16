import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { errorHandler } from './middleware/errorHandler';
import { createCloudinarySignRouter } from './routes/cloudinarySign';
import { createManDanRouter } from './routes/mandan';
import { createMediaRouter } from './routes/media';
import { createPostsRouter } from './routes/posts';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST_DIR = path.resolve(THIS_DIR, '../../web/dist');

export function createApp(): Express {
  const app = express();

  const configuredOrigins = (
    process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (process.env.RENDER_EXTERNAL_URL) {
    configuredOrigins.push(process.env.RENDER_EXTERNAL_URL.replace(/\/$/, ''));
  }

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || configuredOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/v2/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'lab6-media-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v2/media', createMediaRouter());
  app.use('/api/v2/media', createCloudinarySignRouter());
  app.use('/api/v2', createCloudinarySignRouter());
  app.use('/api/v2/posts', createPostsRouter());
  app.use('/api/v2/mandan', createManDanRouter());

  // Homework 3 Production Delivery: Single-port SPA serving (Render / Docker)
  const shouldServeSpa =
    (process.env.NODE_ENV === 'production' || process.env.SERVE_STATIC_SPA === 'true') &&
    fs.existsSync(path.join(WEB_DIST_DIR, 'index.html'));

  if (shouldServeSpa) {
    app.use(express.static(WEB_DIST_DIR));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(WEB_DIST_DIR, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}
