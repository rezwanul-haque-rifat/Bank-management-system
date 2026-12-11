import pg from 'pg';
import './env.js';

const { Pool } = pg;

// Neon requires SSL. `channel_binding` is not understood by node-postgres,
// so we remove it and rely on sslmode=require.
function normaliseConnectionString(url) {
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    return url;
  }
}

const rawConnectionString = process.env.DATABASE_URL;

if (!rawConnectionString) {
  throw new Error(
    'DATABASE_URL is missing. Copy .env.example to .env and set your PostgreSQL connection string.'
  );
}

export const pool = new Pool({
  connectionString: normaliseConnectionString(rawConnectionString),
  ssl: { rejectUnauthorized: false },
  // Serverless hosts create one pool per instance, and every concurrent
  // instance consumes database connections. Keep the default small there.
  max: Number(process.env.PG_POOL_MAX) || (process.env.VERCEL ? 3 : 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 12000,
});

pool.on('error', (err) => {
  console.error('Unexpected database error:', err.message);
});
