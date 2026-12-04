const isProd = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;

function required(name: string, devFallback?: string): string {
  const value = process.env[name];
  if (value) return value;
  if (!isProd && devFallback !== undefined) return devFallback;
  throw new Error(`Missing required environment variable ${name}`);
}

export const env = {
  isProd,
  get databaseUrl() {
    return (
      process.env.DATABASE_URL ??
      process.env.POSTGRES_URL ??
      required('DATABASE_URL', 'postgres://angle:angle@localhost:5432/angle')
    );
  },
  get jwtSecret() {
    return required('JWT_SECRET', 'dev-only-secret-do-not-use-in-production');
  },
  googleBooksKey: process.env.GOOGLE_BOOKS_API_KEY || null,
};
