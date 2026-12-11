import { createHmac } from 'node:crypto';

const isProd = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;

function databaseUrl(): string {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (url) return url;
  if (!isProd) return 'postgres://angle:angle@localhost:5432/angle';
  throw new Error('Missing DATABASE_URL. Connect a Postgres database to this deployment.');
}

let derived: string | null = null;

export const env = {
  isProd,
  get databaseUrl() {
    return databaseUrl();
  },
  /**
   * Session signing key. Uses JWT_SECRET when set; otherwise derives a stable key
   * from the (secret) database URL so a fresh deployment is secure with zero setup.
   * Rotating either value signs everyone out.
   */
  get jwtSecret() {
    if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
    if (!isProd) return 'dev-only-secret-do-not-use-in-production';
    derived ??= createHmac('sha256', databaseUrl()).update('angle-session-key-v1').digest('base64url');
    return derived;
  },
  googleBooksKey: process.env.GOOGLE_BOOKS_API_KEY || null,
};
