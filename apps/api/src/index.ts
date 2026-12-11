import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app';

const PORT = Number(process.env.PORT ?? 4000);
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
  app.listen(PORT, '127.0.0.1', () => {
    console.info(`[api] Express 5 media signing server listening on http://127.0.0.1:${PORT}`);
  });
}

bootstrap().catch((err: unknown) => {
  console.error('[api] Fatal startup error:', err);
  process.exit(1);
});
