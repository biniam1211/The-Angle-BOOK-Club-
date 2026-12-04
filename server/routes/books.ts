import { Router } from 'express';
import { z } from 'zod';
import type { Book, BookDetail, Post, ShelfEntry, UserSummary } from '../../shared/types.js';
import { GENRES } from '../../shared/types.js';
import { one, query, tx } from '../db.js';
import { requireAuth, uid } from '../auth.js';
import { notFound } from '../errors.js';
import { hydrateDescription, searchBooks } from '../books.js';
import { bookJson, userJson } from '../sql.js';
import { idParam, uuid } from '../validate.js';
import { getPost, pagePosts, pageQ } from './social.js';

export const books = Router();

const shelfFields = (s: string) => `jsonb_build_object('status', ${s}.status, 'progress', ${s}.progress,
  'rating', ${s}.rating, 'startedAt', ${s}.started_at, 'finishedAt', ${s}.finished_at, 'updatedAt', ${s}.updated_at)`;

const qParam = z.object({ q: z.string().trim().min(1).max(120) });

books.get('/books/search', async (req, res) => {
  const { q } = qParam.parse(req.query);
  res.json(await searchBooks(q, 12));
});

books.get('/books/trending', async (req, res) => {
  const { genre, limit } = z
    .object({ genre: z.enum(GENRES).optional(), limit: z.coerce.number().int().min(1).max(60).default(24) })
    .parse(req.query);
  const rows = await query<{ book: Book }>(
    `SELECT ${bookJson('b')} AS book FROM books b
     LEFT JOIN LATERAL (
       SELECT (SELECT count(*) FROM shelf_entries s WHERE s.book_id = b.id AND s.updated_at > now() - interval '30 days')
            + (SELECT count(*) FROM posts p WHERE p.book_id = b.id AND p.created_at > now() - interval '30 days') * 2 AS score
     ) a ON true
     WHERE b.cover_url IS NOT NULL AND (b.seeded OR a.score > 0)
       AND ($1::text IS NULL OR $1 = ANY(b.categories))
     ORDER BY a.score DESC, b.seeded DESC, b.created_at ASC
     LIMIT $2`,
    [genre ?? null, limit],
  );
  res.json(rows.map((r) => r.book));
});

async function bookDetail(id: string, viewer: string | null): Promise<BookDetail | null> {
  const row = await one<{ book: BookDetail }>(
    `SELECT ${bookJson('b')}::jsonb || jsonb_build_object(
       'stats', jsonb_build_object(
         'readers', (SELECT count(*) FROM shelf_entries WHERE book_id = b.id AND status = 'read'),
         'reading', (SELECT count(*) FROM shelf_entries WHERE book_id = b.id AND status = 'reading'),
         'want', (SELECT count(*) FROM shelf_entries WHERE book_id = b.id AND status = 'want'),
         'ratingsCount', (SELECT count(*) FROM shelf_entries WHERE book_id = b.id AND rating IS NOT NULL),
         'avgRating', (SELECT round(avg(rating)::numeric, 1)::float FROM shelf_entries WHERE book_id = b.id AND rating IS NOT NULL),
         'posts', (SELECT count(*) FROM posts WHERE book_id = b.id)),
       'myShelf', (SELECT ${shelfFields('s')} FROM shelf_entries s WHERE s.book_id = b.id AND s.user_id = $2::uuid),
       'readersYouFollow', COALESCE((
         SELECT jsonb_agg(x.u) FROM (
           SELECT ${userJson('u')} AS u FROM shelf_entries s JOIN users u ON u.id = s.user_id
           WHERE s.book_id = b.id AND s.user_id IN (SELECT followee_id FROM follows WHERE follower_id = $2::uuid)
           ORDER BY s.updated_at DESC LIMIT 8) x), '[]'::jsonb)
     ) AS book FROM books b WHERE b.id = $1`,
    [id, viewer],
  );
  return row?.book ?? null;
}

books.get('/books/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  let book = await bookDetail(id, req.userId ?? null);
  if (!book) throw notFound('We couldn’t find that book');
  if (!book.description) {
    await hydrateDescription(id);
    book = (await bookDetail(id, req.userId ?? null)) ?? book;
  }
  res.json(book);
});

books.get('/books/:id/posts', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { cursor, limit } = pageQ.parse(req.query);
  res.json(await pagePosts('WHERE p.book_id = $2', [id], req.userId ?? null, cursor, limit));
});

// ---------- shelves ----------

books.get('/shelves/:username', async (req, res) => {
  const { status } = z.object({ status: z.enum(['want', 'reading', 'read']).optional() }).parse(req.query);
  const rows = await query<{ entry: ShelfEntry }>(
    `SELECT ${shelfFields('s')} || jsonb_build_object('book', ${bookJson('b')}) AS entry
     FROM shelf_entries s JOIN books b ON b.id = s.book_id JOIN users u ON u.id = s.user_id
     WHERE lower(u.username) = lower($1) AND ($2::text IS NULL OR s.status = $2)
     ORDER BY CASE s.status WHEN 'reading' THEN 0 WHEN 'want' THEN 1 ELSE 2 END,
              COALESCE(s.finished_at, s.updated_at) DESC
     LIMIT 500`,
    [req.params.username, status ?? null],
  );
  res.json(rows.map((r) => r.entry));
});

const shelfBody = z.object({
  status: z.enum(['want', 'reading', 'read']).optional(),
  progress: z.number().int().min(0).max(100_000).optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  share: z.boolean().optional(),
  note: z.string().trim().max(2000).optional(),
});

books.put('/shelves/:bookId', requireAuth, async (req, res) => {
  const bookId = uuid.parse(req.params.bookId);
  const body = shelfBody.parse(req.body);
  const me = uid(req);

  const result = await tx(async (c) => {
    const book = (await c.query<{ page_count: number | null }>('SELECT page_count FROM books WHERE id = $1', [bookId])).rows[0];
    if (!book) throw notFound('We couldn’t find that book');
    const prev = (
      await c.query<{ status: string; progress: number; rating: number | null; started_at: Date | null; finished_at: Date | null }>(
        'SELECT status, progress, rating, started_at, finished_at FROM shelf_entries WHERE user_id = $1 AND book_id = $2 FOR UPDATE',
        [me, bookId],
      )
    ).rows[0];

    const status = body.status ?? prev?.status ?? 'want';
    const changed = status !== prev?.status;
    const pages = book.page_count;
    let progress = body.progress ?? prev?.progress ?? 0;
    if (pages) progress = Math.min(progress, pages);
    if (status === 'want') progress = 0;
    if (status === 'read' && pages) progress = pages;
    // Reaching the last page finishes the book.
    let finalStatus = status;
    if (status === 'reading' && pages && body.progress !== undefined && progress >= pages) finalStatus = 'read';

    const rating = body.rating !== undefined ? body.rating : (prev?.rating ?? null);
    const startedAt = finalStatus === 'want' ? null : (prev?.started_at ?? new Date());
    const finishedAt = finalStatus === 'read' ? (prev?.status === 'read' ? prev.finished_at : new Date()) : null;

    await c.query(
      `INSERT INTO shelf_entries (user_id, book_id, status, progress, rating, started_at, finished_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (user_id, book_id) DO UPDATE SET status = $3, progress = $4, rating = $5,
         started_at = $6, finished_at = $7, updated_at = now()`,
      [me, bookId, finalStatus, progress, rating, startedAt, finishedAt],
    );

    let postId: string | null = null;
    const statusChanged = changed || finalStatus !== status;
    if (body.share && statusChanged && (finalStatus === 'reading' || finalStatus === 'read')) {
      postId = (
        await c.query<{ id: string }>(
          `INSERT INTO posts (user_id, book_id, kind, text, rating) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
          [me, bookId, finalStatus === 'read' ? 'finished' : 'started', body.note ?? '', finalStatus === 'read' ? rating : null],
        )
      ).rows[0]!.id;
    }
    return { postId };
  });

  const entry = await one<{ entry: Omit<ShelfEntry, 'book'> }>(
    `SELECT ${shelfFields('s')} AS entry FROM shelf_entries s WHERE s.user_id = $1 AND s.book_id = $2`,
    [me, bookId],
  );
  const post: Post | null = result.postId ? await getPost(result.postId, me) : null;
  res.json({ entry: entry!.entry, post });
});

books.delete('/shelves/:bookId', requireAuth, async (req, res) => {
  const bookId = uuid.parse(req.params.bookId);
  await query('DELETE FROM shelf_entries WHERE user_id = $1 AND book_id = $2', [uid(req), bookId]);
  res.json({ ok: true });
});

// ---------- search ----------

books.get('/search/people', async (req, res) => {
  const { q } = qParam.parse(req.query);
  const like = `%${q.replace(/^@/, '').replace(/[%_\\]/g, (m) => '\\' + m)}%`;
  const rows = await query<{ user: UserSummary }>(
    `SELECT ${userJson('u')} AS user FROM users u
     WHERE u.username ILIKE $1 OR u.name ILIKE $1
     ORDER BY (lower(u.username) = lower($2)) DESC,
              (SELECT count(*) FROM follows WHERE followee_id = u.id) DESC
     LIMIT 10`,
    [like, q.replace(/^@/, '')],
  );
  res.json(rows.map((r) => r.user));
});
