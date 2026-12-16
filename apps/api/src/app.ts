import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { errorHandler } from './middleware/errorHandler';
import { createCloudinarySignRouter } from './routes/cloudinarySign';
import { createMediaRouter } from './routes/media';
import { createPostsRouter } from './routes/posts';

export function createApp(): Express {
  const app = express();

  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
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

  app.use(errorHandler);

  return app;
}
