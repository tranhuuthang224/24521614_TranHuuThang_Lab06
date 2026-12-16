import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { createApp } from './app';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(THIS_DIR, '../../../.env') });
dotenv.config();

const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
const MONGODB_URI = process.env.MONGODB_URI;

async function bootstrap() {
  if (MONGODB_URI) {
    // Mongoose 8 clean connect (zero deprecated useNewUrlParser / useUnifiedTopology options)
    await mongoose.connect(MONGODB_URI);
    console.info('[api] Connected to MongoDB (Mongoose 8).');
  } else {
    console.info(
      '[api] MONGODB_URI not set — running with in-memory fallback store for local dev.',
    );
  }

  const app = createApp();
  app.listen(PORT, HOST, () => {
    console.info(`[api] Express 5 media signing server listening on http://${HOST}:${PORT}`);
  });
}

bootstrap().catch((err: unknown) => {
  console.error('[api] Fatal startup error:', err);
  process.exit(1);
});
