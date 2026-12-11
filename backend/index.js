import './env.js';
import app, { isVercel } from './app.js';
import { pool } from './db.js';
import { ensureDatabaseReady } from './init.js';
import { startScheduler } from './scheduler.js';

/**
 * Long-running entry point.
 *
 * Vercel imports this module too (it is the recognized entry file). The
 * listener and the background worker are skipped there because Vercel runs the
 * exported app as a Function and triggers the worker through a Cron job.
 */
const PORT = Number(process.env.PORT) || 5000;

if (!isVercel) {
  const server = app.listen(PORT, async () => {
    console.log(`FRL Bank web server: http://localhost:${PORT}`);
    try {
      await ensureDatabaseReady();
      console.log('Neon PostgreSQL connected and schema ready.');
      startScheduler();
      console.log('Scheduled transfer worker running.');
    } catch (error) {
      console.error('Neon PostgreSQL connection failed:', error.message);
    }
  });

  function shutdown(signal) {
    console.log(`\n${signal} received, shutting down gracefully…`);
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 8000).unref();
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

export default app;
