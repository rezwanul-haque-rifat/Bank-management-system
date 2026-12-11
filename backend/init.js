import { pool } from './db.js';
import { ensureSchema } from './schema.js';

/**
 * Lazily prepare the database.
 *
 * On a long-running server this runs once at boot. On Vercel the process is
 * frozen and recycled, so each cold start runs it again on the first API call.
 * The resolved promise is cached for the lifetime of the instance, which means
 * later requests reuse the same connection check and schema bootstrap.
 *
 * If startup fails the cache is cleared so the next request can retry instead
 * of being stuck with a rejected promise.
 */
let ready = null;

export function ensureDatabaseReady() {
  if (!ready) {
    ready = (async () => {
      await pool.query('select 1');
      await ensureSchema();
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}
