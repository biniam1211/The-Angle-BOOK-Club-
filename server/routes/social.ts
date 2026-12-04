import { Router } from 'express';
import { z } from 'zod';
import type { Comment, Page, Post, Profile, UserSummary } from '../../shared/types.js';
import { one, query, tx } from '../db.js';
import { requireAuth, uid } from '../auth.js';
import { forbidden, notFound } from '../errors.js';
import { notify, unnotify } from '../notify.js';
import { postSelect, userJson } from '../sql.js';
import { decodeCursor, encodeCursor, idParam, limitQ, uuid } from '../validate.js';

export const social = Router();

// ---------- helpers ----------

async function pagePosts(where: string, params: unknown[], viewer: string | null, cursor: string | undefined, limit: number): Promise<Page<Post>> {
  const c = decodeCursor(cursor);
  const all = [viewer, ...params];
  let w = where;
  if (c) {
    all.push(c.createdAt, c.id);
    const a = all.length - 1;
    w += `${w ? ' AND' : 'WHERE'} (p.created_at, p.id) < ($${a}::timestamptz, $${a + 1}::uuid)`;
  }
  all.push(limit + 1);
  const rows = await query<{ post: Post; created_at: Date; id: string }>(
    postSelect(w, `ORDER BY p.created_at DESC, p.id DESC LIMIT $${all.length}`),
    all,
  );
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items: items.map((r) => r.post),
    nextCursor: rows.length > limit && last ? encodeCursor(last.created_at, last.id) : null,
  };
}

export async function getPost(id: string, viewer: string | null): Promise<Post | null> {
  const row = await one<{ post: Post }>(postSelect('WHERE p.id = $2', ''), [viewer, id]);
  return row?.post ?? null;
}

const pageQ = z.object({ cursor: z.string().max(200).optional(), limit: limitQ });

// ---------- feed ----------

social.get('/feed', async (req, res) => {
  const { cursor, limit, tab } = pageQ.extend({ tab: z.enum(['following', 'discover']).default('discover') }).parse(req.query);
  const viewer = req.userId ?? null;
  if (tab === 'following') {
    if (!viewer) return res.json({ items: [], nextCursor: null });
    return res.json(
      await pagePosts(
        `WHERE (p.user_id = $1::uuid OR p.user_id IN (SELECT followee_id FROM follows WHERE follower_id = $1::uuid))`,
        [],
        viewer,
        cursor,
        limit,
      ),
    );
  }
  res.json(await pagePosts('', [], viewer, cursor, limit));
});

// ---------- posts ----------

const postBody = z.object({
  text: z.string().trim().min(1, 'Write something first').max(2000),
  bookId: uuid.nullish(),
});

social.post('/posts', requireAuth, async (req, res) => {
  const body = postBody.parse(req.body);
  const row = await one<{ id: string }>(
    `INSERT INTO posts (user_id, book_id, text) VALUES ($1,$2,$3) RETURNING id`,
    [uid(req), body.bookId ?? null, body.text],
  );
  res.status(201).json(await getPost(row!.id, uid(req)));
});

social.get('/posts/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const post = await getPost(id, req.userId ?? null);
  if (!post) throw notFound('This post was deleted');
  res.json(post);
});

social.patch('/posts/:id', requireAuth, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { text } = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
  const owner = await one<{ user_id: string }>('SELECT user_id FROM posts WHERE id = $1', [id]);
  if (!owner) throw notFound('This post was deleted');
  if (owner.user_id !== uid(req)) throw forbidden('You can only edit your own posts');
  await query('UPDATE posts SET text = $2, updated_at = now() WHERE id = $1', [id, text]);
  res.json(await getPost(id, uid(req)));
});

social.delete('/posts/:id', requireAuth, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const owner = await one<{ user_id: string }>('SELECT user_id FROM posts WHERE id = $1', [id]);
  if (!owner) throw notFound('This post was already deleted');
  if (owner.user_id !== uid(req)) throw forbidden('You can only delete your own posts');
  await query('DELETE FROM posts WHERE id = $1', [id]);
  res.json({ ok: true });
});

async function likeState(postId: string, viewer: string) {
  return one<{ liked: boolean; likeCount: number }>(
    `SELECT EXISTS(SELECT 1 FROM likes WHERE post_id = $1 AND user_id = $2) AS liked,
            (SELECT count(*) FROM likes WHERE post_id = $1) AS "likeCount"`,
    [postId, viewer],
  );
}

social.put('/posts/:id/like', requireAuth, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const me = uid(req);
  const post = await one<{ user_id: string }>('SELECT user_id FROM posts WHERE id = $1', [id]);
  if (!post) throw notFound('This post was deleted');
  const inserted = await query('INSERT INTO likes (post_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [id, me]);
  if (inserted.length) await notify(post.user_id, me, 'like', { postId: id });
  res.json(await likeState(id, me));
});

social.delete('/posts/:id/like', requireAuth, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const me = uid(req);
  const removed = await query('DELETE FROM likes WHERE post_id = $1 AND user_id = $2 RETURNING 1', [id, me]);
  if (removed.length) await unnotify(me, 'like', { postId: id });
  res.json(await likeState(id, me));
});

// ---------- comments ----------

const commentSelect = `SELECT json_build_object('id', c.id, 'postId', c.post_id, 'text', c.text,
  'createdAt', c.created_at, 'author', ${userJson('u')}) AS comment
  FROM comments c JOIN users u ON u.id = c.user_id`;

social.get('/posts/:id/comments', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const rows = await query<{ comment: Comment }>(`${commentSelect} WHERE c.post_id = $1 ORDER BY c.created_at ASC LIMIT 500`, [id]);
  res.json(rows.map((r) => r.comment));
});

social.post('/posts/:id/comments', requireAuth, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { text } = z.object({ text: z.string().trim().min(1, 'Write a comment first').max(1000) }).parse(req.body);
  const me = uid(req);
  const comment = await tx(async (c) => {
    const post = (await c.query<{ user_id: string }>('SELECT user_id FROM posts WHERE id = $1', [id])).rows[0];
    if (!post) throw notFound('This post was deleted');
    const row = (
      await c.query<{ id: string }>('INSERT INTO comments (post_id, user_id, text) VALUES ($1,$2,$3) RETURNING id', [id, me, text])
    ).rows[0]!;
    await notify(post.user_id, me, 'comment', { postId: id, commentId: row.id }, c);
    return row;
  });
  const row = await one<{ comment: Comment }>(`${commentSelect} WHERE c.id = $1`, [comment.id]);
  res.status(201).json(row!.comment);
});

social.delete('/comments/:id', requireAuth, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const row = await one<{ user_id: string; post_owner: string }>(
    `SELECT c.user_id, p.user_id AS post_owner FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = $1`,
    [id],
  );
  if (!row) throw notFound('This comment was already deleted');
  const me = uid(req);
  if (row.user_id !== me && row.post_owner !== me) throw forbidden('You can only delete your own comments');
  await query('DELETE FROM comments WHERE id = $1', [id]);
  res.json({ ok: true });
});

// ---------- people ----------

social.get('/users/suggested', requireAuth, async (req, res) => {
  const rows = await query<{ user: UserSummary & { bio: string; followers: number } }>(
    `SELECT ${userJson('u')}::jsonb || jsonb_build_object('bio', u.bio,
        'followers', (SELECT count(*) FROM follows f WHERE f.followee_id = u.id)) AS user
     FROM users u
     WHERE u.id <> $1 AND u.id NOT IN (SELECT followee_id FROM follows WHERE follower_id = $1)
     ORDER BY (SELECT count(*) FROM follows f WHERE f.followee_id = u.id)
            + (SELECT count(*) FROM posts p WHERE p.user_id = u.id)
            + (SELECT count(*) FROM shelf_entries s WHERE s.user_id = u.id) DESC, u.created_at DESC
     LIMIT 12`,
    [uid(req)],
  );
  res.json(rows.map((r) => r.user));
});

async function userIdByUsername(username: string): Promise<string> {
  const row = await one<{ id: string }>('SELECT id FROM users WHERE lower(username) = lower($1)', [username]);
  if (!row) throw notFound('We couldn’t find that reader');
  return row.id;
}

social.get('/users/:username', async (req, res) => {
  const viewer = req.userId ?? null;
  const row = await one<{ profile: Profile }>(
    `SELECT ${userJson('u')}::jsonb || jsonb_build_object(
       'bio', u.bio, 'createdAt', u.created_at,
       'isMe', u.id = $2::uuid,
       'isFollowing', EXISTS(SELECT 1 FROM follows WHERE follower_id = $2::uuid AND followee_id = u.id),
       'followsYou', EXISTS(SELECT 1 FROM follows WHERE follower_id = u.id AND followee_id = $2::uuid),
       'stats', jsonb_build_object(
         'followers', (SELECT count(*) FROM follows WHERE followee_id = u.id),
         'following', (SELECT count(*) FROM follows WHERE follower_id = u.id),
         'posts', (SELECT count(*) FROM posts WHERE user_id = u.id),
         'read', (SELECT count(*) FROM shelf_entries WHERE user_id = u.id AND status = 'read'),
         'readThisYear', (SELECT count(*) FROM shelf_entries WHERE user_id = u.id AND status = 'read'
                            AND finished_at >= date_trunc('year', now())),
         'reading', (SELECT count(*) FROM shelf_entries WHERE user_id = u.id AND status = 'reading'),
         'want', (SELECT count(*) FROM shelf_entries WHERE user_id = u.id AND status = 'want'))
     ) AS profile
     FROM users u WHERE lower(u.username) = lower($1)`,
    [req.params.username, viewer],
  );
  if (!row) throw notFound('We couldn’t find that reader');
  res.json(row.profile);
});

social.get('/users/:username/posts', async (req, res) => {
  const { cursor, limit } = pageQ.parse(req.query);
  const id = await userIdByUsername(req.params.username);
  res.json(await pagePosts('WHERE p.user_id = $2', [id], req.userId ?? null, cursor, limit));
});

for (const list of ['followers', 'following'] as const) {
  social.get(`/users/:username/${list}`, async (req, res) => {
    const id = await userIdByUsername(req.params.username);
    const followers = list === 'followers';
    const rows = await query<{ user: UserSummary }>(
      `SELECT ${userJson('u')} AS user FROM follows f
       JOIN users u ON u.id = ${followers ? 'f.follower_id' : 'f.followee_id'}
       WHERE ${followers ? 'f.followee_id' : 'f.follower_id'} = $1
       ORDER BY f.created_at DESC LIMIT 200`,
      [id],
    );
    res.json(rows.map((r) => r.user));
  });
}

social.put('/users/:id/follow', requireAuth, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const me = uid(req);
  if (id === me) throw forbidden('You can’t follow yourself');
  const target = await one('SELECT 1 FROM users WHERE id = $1', [id]);
  if (!target) throw notFound('We couldn’t find that reader');
  const inserted = await query(
    'INSERT INTO follows (follower_id, followee_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING 1',
    [me, id],
  );
  if (inserted.length) await notify(id, me, 'follow');
  res.json({ following: true });
});

social.delete('/users/:id/follow', requireAuth, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const me = uid(req);
  const removed = await query('DELETE FROM follows WHERE follower_id = $1 AND followee_id = $2 RETURNING 1', [me, id]);
  if (removed.length) await unnotify(me, 'follow', { recipient: id });
  res.json({ following: false });
});

export { pagePosts, pageQ };
