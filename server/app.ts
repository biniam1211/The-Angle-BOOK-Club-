import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { readSession } from './auth.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { account } from './routes/account.js';
import { social } from './routes/social.js';
import { books } from './routes/books.js';
import { inbox } from './routes/inbox.js';

export function createApp({ rateLimits = true } = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(express.json({ limit: '600kb' }));
  app.use(cookieParser());

  const api = express.Router();
  api.use(readSession);
  // Responses are per-user; never let a CDN cache them (avatars override this).
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    next();
  });

  if (rateLimits) {
    const opts = { standardHeaders: 'draft-8' as const, legacyHeaders: false, message: { error: 'Too many attempts. Try again in a few minutes.' } };
    api.use('/auth/login', rateLimit({ ...opts, windowMs: 15 * 60_000, limit: 20 }));
    api.use('/auth/register', rateLimit({ ...opts, windowMs: 60 * 60_000, limit: 10 }));
    api.use(
      rateLimit({
        ...opts,
        windowMs: 60_000,
        limit: 120,
        skip: (req) => req.method === 'GET',
        message: { error: 'You’re going a little fast. Try again in a moment.' },
      }),
    );
  }

  api.get('/health', (_req, res) => {
    res.json({ ok: true });
  });
  api.use(account);
  api.use(social);
  api.use(books);
  api.use(inbox);
  api.use(notFoundHandler);

  app.use('/api', api);
  app.use(errorHandler);
  return app;
}
