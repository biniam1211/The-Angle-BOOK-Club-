import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { Badge, Me } from '../../shared/types.js';
import { GENRES } from '../../shared/types.js';
import { one, query } from '../db.js';
import { clearSession, requireAuth, setSession, uid } from '../auth.js';
import { HttpError, badRequest, notFound } from '../errors.js';
import { userJson } from '../sql.js';
import { uuid } from '../validate.js';

export const account = Router();

const meSelect = `SELECT ${userJson('u')}::jsonb || jsonb_build_object(
  'email', u.email, 'bio', u.bio, 'favoriteGenres', u.favorite_genres,
  'onboarded', u.onboarded, 'createdAt', u.created_at) AS me FROM users u`;

export async function loadMe(id: string): Promise<Me | null> {
  const row = await one<{ me: Me }>(`${meSelect} WHERE u.id = $1`, [id]);
  return row?.me ?? null;
}

const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, 'Use 3–20 letters, numbers or underscores');

const registerBody = z.object({
  name: z.string().trim().min(1, 'Tell us your name').max(60),
  username,
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(254),
  password: z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters'),
});

account.post('/auth/register', async (req, res) => {
  const body = registerBody.parse(req.body);
  const taken = await one<{ email_taken: boolean; username_taken: boolean }>(
    `SELECT EXISTS(SELECT 1 FROM users WHERE lower(email) = $1) AS email_taken,
            EXISTS(SELECT 1 FROM users WHERE lower(username) = $2) AS username_taken`,
    [body.email, body.username],
  );
  if (taken?.username_taken) throw badRequest('That username is taken', { username: 'That username is taken' });
  if (taken?.email_taken)
    throw badRequest('An account with that email already exists', { email: 'Try signing in instead' });
  const hash = await bcrypt.hash(body.password, 11);
  const row = await one<{ id: string }>(
    `INSERT INTO users (email, username, password_hash, name) VALUES ($1,$2,$3,$4) RETURNING id`,
    [body.email, body.username, hash, body.name],
  );
  setSession(res, row!.id);
  res.status(201).json({ user: await loadMe(row!.id) });
});

const loginBody = z.object({
  login: z.string().trim().toLowerCase().min(1, 'Enter your email or username'),
  password: z.string().min(1, 'Enter your password').max(200),
});

let dummyHash: string | undefined;

account.post('/auth/login', async (req, res) => {
  const { login, password } = loginBody.parse(req.body);
  const row = await one<{ id: string; password_hash: string }>(
    `SELECT id, password_hash FROM users WHERE lower(email) = $1 OR lower(username) = $1 LIMIT 1`,
    [login],
  );
  // Compare against a dummy hash when the user is missing to keep timing uniform.
  dummyHash ??= await bcrypt.hash('timing-equalizer', 11);
  const ok = await bcrypt.compare(password, row?.password_hash ?? dummyHash);
  if (!row || !ok) throw new HttpError(401, 'That email/username and password don’t match');
  setSession(res, row.id);
  res.json({ user: await loadMe(row.id) });
});

account.post('/auth/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

account.get('/auth/me', async (req, res) => {
  const me = req.userId ? await loadMe(req.userId) : null;
  if (!me && req.userId) clearSession(res);
  res.json({ user: me });
});

const patchMe = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  username: username.optional(),
  bio: z.string().trim().max(280).optional(),
  favoriteGenres: z.array(z.enum(GENRES)).max(12).optional(),
  onboarded: z.boolean().optional(),
});

account.patch('/me', requireAuth, async (req, res) => {
  const body = patchMe.parse(req.body);
  const me = uid(req);
  if (body.username) {
    const clash = await one('SELECT 1 FROM users WHERE lower(username) = $1 AND id <> $2', [body.username, me]);
    if (clash) throw badRequest('That username is taken', { username: 'That username is taken' });
  }
  await query(
    `UPDATE users SET
       name = COALESCE($2, name), username = COALESCE($3, username), bio = COALESCE($4, bio),
       favorite_genres = COALESCE($5, favorite_genres), onboarded = COALESCE($6, onboarded),
       updated_at = now()
     WHERE id = $1`,
    [me, body.name ?? null, body.username ?? null, body.bio ?? null, body.favoriteGenres ?? null, body.onboarded ?? null],
  );
  res.json({ user: await loadMe(me) });
});

const avatarBody = z.object({
  dataUrl: z
    .string()
    .max(400_000, 'Image is too large')
    .regex(/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/, 'Unsupported image'),
});

account.put('/me/avatar', requireAuth, async (req, res) => {
  const { dataUrl } = avatarBody.parse(req.body);
  const [, type, b64] = dataUrl.match(/^data:(image\/[a-z]+);base64,(.+)$/)!;
  const data = Buffer.from(b64, 'base64');
  if (data.length > 280_000) throw badRequest('Image is too large');
  const me = uid(req);
  await query(
    `INSERT INTO avatars (user_id, content_type, data) VALUES ($1,$2,$3)
     ON CONFLICT (user_id) DO UPDATE SET content_type = EXCLUDED.content_type, data = EXCLUDED.data, updated_at = now()`,
    [me, type, data],
  );
  await query(`UPDATE users SET avatar_version = COALESCE(avatar_version, 0) + 1 WHERE id = $1`, [me]);
  res.json({ user: await loadMe(me) });
});

account.delete('/me/avatar', requireAuth, async (req, res) => {
  const me = uid(req);
  await query('DELETE FROM avatars WHERE user_id = $1', [me]);
  await query('UPDATE users SET avatar_version = NULL WHERE id = $1', [me]);
  res.json({ user: await loadMe(me) });
});

account.get('/avatars/:id', async (req, res) => {
  const id = uuid.parse(req.params.id);
  const row = await one<{ content_type: string; data: Buffer }>(
    'SELECT content_type, data FROM avatars WHERE user_id = $1',
    [id],
  );
  if (!row) throw notFound();
  res.setHeader('Content-Type', row.content_type);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(row.data);
});

account.get('/me/badge', requireAuth, async (req, res) => {
  const row = await one<Badge>(
    `SELECT
       (SELECT count(*) FROM notifications WHERE user_id = $1 AND read_at IS NULL) AS notifications,
       (SELECT count(*) FROM thread_participants tp
          WHERE tp.user_id = $1 AND EXISTS (
            SELECT 1 FROM messages m WHERE m.thread_id = tp.thread_id
              AND m.user_id <> $1 AND m.created_at > tp.last_read_at)) AS messages`,
    [uid(req)],
  );
  res.json(row);
});
