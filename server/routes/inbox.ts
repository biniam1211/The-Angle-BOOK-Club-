import { Router } from 'express';
import { z } from 'zod';
import type { AppNotification, Message, Page, Thread } from '../../shared/types.js';
import { one, query, tx } from '../db.js';
import { requireAuth, uid } from '../auth.js';
import { badRequest, forbidden, notFound } from '../errors.js';
import { userJson } from '../sql.js';
import { decodeCursor, encodeCursor, idParam, limitQ, uuid } from '../validate.js';

export const inbox = Router();
inbox.use(['/notifications', '/threads'], requireAuth);

// ---------- notifications ----------

inbox.get('/notifications', async (req, res) => {
  const { cursor, limit } = z.object({ cursor: z.string().max(200).optional(), limit: limitQ }).parse(req.query);
  const c = decodeCursor(cursor);
  const params: unknown[] = [uid(req), limit + 1];
  let where = 'n.user_id = $1';
  if (c) {
    params.push(c.createdAt, c.id);
    where += ` AND (n.created_at, n.id) < ($3::timestamptz, $4::uuid)`;
  }
  const rows = await query<{ n: AppNotification; created_at: Date; id: string }>(
    `SELECT json_build_object(
       'id', n.id, 'type', n.type, 'createdAt', n.created_at, 'read', n.read_at IS NOT NULL,
       'actor', ${userJson('a')},
       'post', CASE WHEN p.id IS NULL THEN NULL ELSE json_build_object('id', p.id, 'text', p.text, 'bookTitle', b.title) END,
       'commentText', cm.text,
       'youFollow', EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = $1 AND f.followee_id = a.id)) AS n, n.created_at, n.id
     FROM notifications n
     JOIN users a ON a.id = n.actor_id
     LEFT JOIN posts p ON p.id = n.post_id
     LEFT JOIN books b ON b.id = p.book_id
     LEFT JOIN comments cm ON cm.id = n.comment_id
     WHERE ${where}
     ORDER BY n.created_at DESC, n.id DESC LIMIT $2`,
    params,
  );
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  const page: Page<AppNotification> = {
    items: items.map((r) => r.n),
    nextCursor: rows.length > limit && last ? encodeCursor(last.created_at, last.id) : null,
  };
  res.json(page);
});

inbox.post('/notifications/read', async (req, res) => {
  await query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [uid(req)]);
  res.json({ ok: true });
});

// ---------- direct messages ----------

const threadSelect = `
  SELECT json_build_object(
    'id', t.id,
    'other', ${userJson('o')},
    'lastMessage', (SELECT json_build_object('text', m.text, 'createdAt', m.created_at, 'fromMe', m.user_id = $1)
                    FROM messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1),
    'unread', (SELECT count(*) FROM messages m WHERE m.thread_id = t.id AND m.user_id <> $1 AND m.created_at > me.last_read_at),
    'updatedAt', COALESCE(t.last_message_at, t.created_at)) AS thread
  FROM threads t
  JOIN thread_participants me ON me.thread_id = t.id AND me.user_id = $1
  JOIN thread_participants op ON op.thread_id = t.id AND op.user_id <> $1
  JOIN users o ON o.id = op.user_id`;

async function assertMember(threadId: string, userId: string) {
  const row = await one('SELECT 1 FROM thread_participants WHERE thread_id = $1 AND user_id = $2', [threadId, userId]);
  if (!row) {
    const exists = await one('SELECT 1 FROM threads WHERE id = $1', [threadId]);
    throw exists ? forbidden('This conversation isn’t yours') : notFound('Conversation not found');
  }
}

inbox.get('/threads', async (req, res) => {
  const rows = await query<{ thread: Thread }>(
    `${threadSelect} ORDER BY COALESCE(t.last_message_at, t.created_at) DESC LIMIT 100`,
    [uid(req)],
  );
  // Hide empty threads someone opened but never wrote in, except your own just-created ones.
  res.json(rows.map((r) => r.thread));
});

inbox.post('/threads', async (req, res) => {
  const { userId } = z.object({ userId: uuid }).parse(req.body);
  const me = uid(req);
  if (userId === me) throw badRequest('You can’t message yourself');
  const other = await one('SELECT 1 FROM users WHERE id = $1', [userId]);
  if (!other) throw notFound('We couldn’t find that reader');
  const pairKey = [me, userId].sort().join(':');
  const threadId = await tx(async (c) => {
    const t = (
      await c.query<{ id: string }>(
        `INSERT INTO threads (pair_key) VALUES ($1)
         ON CONFLICT (pair_key) DO UPDATE SET pair_key = EXCLUDED.pair_key RETURNING id`,
        [pairKey],
      )
    ).rows[0]!;
    await c.query(
      `INSERT INTO thread_participants (thread_id, user_id) VALUES ($1,$2),($1,$3) ON CONFLICT DO NOTHING`,
      [t.id, me, userId],
    );
    return t.id;
  });
  const row = await one<{ thread: Thread }>(`${threadSelect} WHERE t.id = $2`, [me, threadId]);
  res.json(row!.thread);
});

inbox.get('/threads/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  await assertMember(id, uid(req));
  const row = await one<{ thread: Thread }>(`${threadSelect} WHERE t.id = $2`, [uid(req), id]);
  res.json(row!.thread);
});

const messageSelect = `SELECT json_build_object('id', m.id, 'threadId', m.thread_id, 'userId', m.user_id,
  'text', m.text, 'createdAt', m.created_at) AS message, m.created_at FROM messages m`;

inbox.get('/threads/:id/messages', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { after, before } = z
    .object({ after: z.string().datetime({ offset: true }).optional(), before: z.string().datetime({ offset: true }).optional() })
    .parse(req.query);
  await assertMember(id, uid(req));
  let rows: { message: Message }[];
  if (after) {
    rows = await query(`${messageSelect} WHERE m.thread_id = $1 AND m.created_at > $2 ORDER BY m.created_at ASC LIMIT 200`, [id, after]);
  } else {
    rows = (
      await query<{ message: Message }>(
        `${messageSelect} WHERE m.thread_id = $1 AND ($2::timestamptz IS NULL OR m.created_at < $2)
         ORDER BY m.created_at DESC LIMIT 100`,
        [id, before ?? null],
      )
    ).reverse();
  }
  res.json(rows.map((r) => r.message));
});

inbox.post('/threads/:id/messages', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { text } = z.object({ text: z.string().trim().min(1, 'Write a message first').max(4000) }).parse(req.body);
  const me = uid(req);
  await assertMember(id, me);
  const message = await tx(async (c) => {
    const m = (
      await c.query<{ message: Message }>(
        `INSERT INTO messages (thread_id, user_id, text) VALUES ($1,$2,$3)
         RETURNING json_build_object('id', id, 'threadId', thread_id, 'userId', user_id, 'text', text, 'createdAt', created_at) AS message`,
        [id, me, text],
      )
    ).rows[0]!.message;
    await c.query('UPDATE threads SET last_message_at = $2 WHERE id = $1', [id, m.createdAt]);
    await c.query('UPDATE thread_participants SET last_read_at = $3 WHERE thread_id = $1 AND user_id = $2', [id, me, m.createdAt]);
    return m;
  });
  res.status(201).json(message);
});

inbox.post('/threads/:id/read', async (req, res) => {
  const { id } = idParam.parse(req.params);
  await assertMember(id, uid(req));
  await query(
    `UPDATE thread_participants SET last_read_at = GREATEST(last_read_at, COALESCE(
       (SELECT max(created_at) FROM messages WHERE thread_id = $1), now()))
     WHERE thread_id = $1 AND user_id = $2`,
    [id, uid(req)],
  );
  res.json({ ok: true });
});
