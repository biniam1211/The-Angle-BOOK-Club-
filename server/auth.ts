import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from './env.js';
import { HttpError } from './errors.js';

export const SESSION_COOKIE = 'angle_session';
const MAX_AGE_S = 60 * 60 * 24 * 30;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function setSession(res: Response, userId: string) {
  const token = jwt.sign({ sub: userId }, env.jwtSecret, { expiresIn: MAX_AGE_S });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_S * 1000,
  });
}

export function clearSession(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: '/', httpOnly: true, secure: env.isProd, sameSite: 'lax' });
}

/** Attaches req.userId when a valid session cookie is present. Never rejects. */
export function readSession(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) {
    try {
      const payload = jwt.verify(token, env.jwtSecret) as { sub?: string };
      if (payload.sub) req.userId = payload.sub;
    } catch {
      /* expired or tampered: treat as signed out */
    }
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.userId) return next(new HttpError(401, 'Please sign in'));
  next();
}

/** Narrowing helper for handlers behind requireAuth. */
export function uid(req: Request): string {
  if (!req.userId) throw new HttpError(401, 'Please sign in');
  return req.userId;
}
