import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Not found') => new HttpError(404, what);
export const badRequest = (msg: string, fields?: Record<string, string>) => new HttpError(400, msg, fields);
export const forbidden = (msg = 'You do not have access to this') => new HttpError(403, msg);

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Not found' });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, fields: err.fields });
    return;
  }
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || 'body';
      if (!fields[key]) fields[key] = issue.message;
    }
    const first = Object.entries(fields)[0];
    res.status(400).json({ error: first ? `${first[0]}: ${first[1]}` : 'Invalid request', fields });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Malformed JSON' });
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request is too large' });
    return;
  }
  // Postgres error codes
  switch (err?.code) {
    case '22P02':
      res.status(400).json({ error: 'Invalid identifier' });
      return;
    case '23503':
      res.status(404).json({ error: 'Referenced item does not exist' });
      return;
    case '23505':
      res.status(409).json({ error: 'Already exists' });
      return;
  }
  console.error('[api] unhandled error', err);
  res.status(500).json({ error: 'Something went wrong on our side' });
};
