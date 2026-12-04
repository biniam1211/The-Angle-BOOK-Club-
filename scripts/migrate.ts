import { migrate } from '../server/migrate.js';
import { closePool } from '../server/db.js';

if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL && process.env.VERCEL) {
  console.error('[migrate] DATABASE_URL is not set. Connect a Postgres database to this Vercel project.');
  process.exit(1);
}
await migrate();
await closePool();
