import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { closePool, query } from '../server/db.js';
import { migrate } from '../server/migrate.js';

const app = createApp({ rateLimits: false });

type Agent = ReturnType<typeof request.agent>;

async function signUp(username: string): Promise<{ agent: Agent; id: string }> {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .send({ name: username.toUpperCase(), username, email: `${username}@example.com`, password: 'correct horse' });
  expect(res.status).toBe(201);
  return { agent, id: res.body.user.id };
}

let bookId: string;
let ada: { agent: Agent; id: string };
let ben: { agent: Agent; id: string };
let cy: { agent: Agent; id: string };

beforeAll(async () => {
  await query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(() => {});
  const [b] = await query<{ id: string }>(
    `INSERT INTO books (ol_key, title, author, page_count, cover_url, categories, seeded)
     VALUES ('/works/T1', 'Test Book', 'An Author', 300, 'https://example.com/c.jpg', '{Fantasy}', true) RETURNING id`,
  );
  bookId = b!.id;
  ada = await signUp('ada');
  ben = await signUp('ben');
  cy = await signUp('cyd');
});

afterAll(async () => {
  await closePool();
});

describe('auth', () => {
  it('rejects bad input with field errors', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: '', username: 'x', email: 'nope', password: '1' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.fields)).toEqual(expect.arrayContaining(['name', 'username', 'email', 'password']));
  });

  it('rejects duplicate usernames case-insensitively', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', username: 'ADA', email: 'other@example.com', password: 'longenough' });
    expect(res.status).toBe(400);
    expect(res.body.fields.username).toBeTruthy();
  });

  it('logs in by email or username and sets an httpOnly cookie', async () => {
    for (const login of ['ADA@example.com', 'ada']) {
      const res = await request(app).post('/api/auth/login').send({ login, password: 'correct horse' });
      expect(res.status).toBe(200);
      expect(res.headers['set-cookie']?.[0]).toMatch(/angle_session=.*HttpOnly/i);
    }
    const bad = await request(app).post('/api/auth/login').send({ login: 'ada', password: 'wrong' });
    expect(bad.status).toBe(401);
  });

  it('reports the session user and requires auth for writes', async () => {
    expect((await ada.agent.get('/api/auth/me')).body.user.username).toBe('ada');
    expect((await request(app).get('/api/auth/me')).body.user).toBeNull();
    expect((await request(app).post('/api/posts').send({ text: 'hi' })).status).toBe(401);
  });

  it('updates the profile', async () => {
    const res = await ada.agent.patch('/api/me').send({ bio: 'Reads on trains', favoriteGenres: ['Fantasy'], onboarded: true });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ bio: 'Reads on trains', favoriteGenres: ['Fantasy'], onboarded: true });
  });
});

describe('robustness', () => {
  it('returns 400, not a crash, for malformed ids', async () => {
    expect((await request(app).get('/api/posts/not-a-uuid')).status).toBe(400);
    expect((await request(app).get('/api/books/123')).status).toBe(400);
    expect((await request(app).get('/api/health')).status).toBe(200);
  });

  it('returns 404 for unknown resources and routes', async () => {
    expect((await request(app).get('/api/posts/00000000-0000-0000-0000-000000000000')).status).toBe(404);
    expect((await request(app).get('/api/nope')).status).toBe(404);
  });

  it('clamps page sizes', async () => {
    expect((await request(app).get('/api/feed?limit=100000')).status).toBe(400);
  });
});

describe('posts, likes, comments, notifications', () => {
  let postId: string;

  it('creates a post with a book', async () => {
    const res = await ada.agent.post('/api/posts').send({ text: 'Loving this', bookId });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ text: 'Loving this', book: { id: bookId }, likeCount: 0, liked: false });
    postId = res.body.id;
  });

  it('likes idempotently and notifies the author once', async () => {
    await ben.agent.put(`/api/posts/${postId}/like`);
    const res = await ben.agent.put(`/api/posts/${postId}/like`);
    expect(res.body).toEqual({ liked: true, likeCount: 1 });
    const n = await ada.agent.get('/api/notifications');
    expect(n.body.items.filter((x: any) => x.type === 'like')).toHaveLength(1);
    const un = await ben.agent.delete(`/api/posts/${postId}/like`);
    expect(un.body).toEqual({ liked: false, likeCount: 0 });
    const n2 = await ada.agent.get('/api/notifications');
    expect(n2.body.items.filter((x: any) => x.type === 'like')).toHaveLength(0);
  });

  it('does not notify on self-likes', async () => {
    await ada.agent.put(`/api/posts/${postId}/like`);
    expect((await ada.agent.get('/api/me/badge')).body.notifications).toBe(0);
  });

  it('comments and notifies; only owners delete', async () => {
    const c = await ben.agent.post(`/api/posts/${postId}/comments`).send({ text: 'Same!' });
    expect(c.status).toBe(201);
    expect(c.body.author.username).toBe('ben');
    expect((await ada.agent.get('/api/me/badge')).body.notifications).toBe(1);
    expect((await cy.agent.delete(`/api/comments/${c.body.id}`)).status).toBe(403);
    const list = await request(app).get(`/api/posts/${postId}/comments`);
    expect(list.body).toHaveLength(1);
    await ada.agent.post('/api/notifications/read');
    expect((await ada.agent.get('/api/me/badge')).body.notifications).toBe(0);
  });

  it('only the author can edit or delete a post', async () => {
    expect((await ben.agent.patch(`/api/posts/${postId}`).send({ text: 'hacked' })).status).toBe(403);
    expect((await ben.agent.delete(`/api/posts/${postId}`)).status).toBe(403);
    const ok = await ada.agent.patch(`/api/posts/${postId}`).send({ text: 'Loving this a lot' });
    expect(ok.body.text).toBe('Loving this a lot');
  });
});

describe('follows and feeds', () => {
  it('follows, notifies, and builds the following feed', async () => {
    expect((await ben.agent.put(`/api/users/${ben.id}/follow`)).status).toBe(403);
    await ben.agent.put(`/api/users/${ada.id}/follow`);
    const profile = await ben.agent.get('/api/users/ada');
    expect(profile.body).toMatchObject({ isFollowing: true, stats: { followers: 1 } });
    const following = await ben.agent.get('/api/feed?tab=following');
    expect(following.body.items.map((p: any) => p.author.username)).toContain('ada');
    const cyFeed = await cy.agent.get('/api/feed?tab=following');
    expect(cyFeed.body.items).toHaveLength(0);
  });

  it('paginates with cursors', async () => {
    for (let i = 0; i < 5; i++) await cy.agent.post('/api/posts').send({ text: `post ${i}` });
    const first = await request(app).get('/api/feed?limit=3');
    expect(first.body.items).toHaveLength(3);
    const second = await request(app).get(`/api/feed?limit=3&cursor=${first.body.nextCursor}`);
    const ids = new Set([...first.body.items, ...second.body.items].map((p: any) => p.id));
    expect(ids.size).toBe(first.body.items.length + second.body.items.length);
  });
});

describe('shelves', () => {
  it('moves a book through want → reading → read with dates and an optional post', async () => {
    let res = await ada.agent.put(`/api/shelves/${bookId}`).send({ status: 'want' });
    expect(res.body.entry).toMatchObject({ status: 'want', progress: 0, startedAt: null });
    res = await ada.agent.put(`/api/shelves/${bookId}`).send({ status: 'reading', share: true });
    expect(res.body.entry.status).toBe('reading');
    expect(res.body.entry.startedAt).toBeTruthy();
    expect(res.body.post.kind).toBe('started');
    res = await ada.agent.put(`/api/shelves/${bookId}`).send({ progress: 9999 });
    expect(res.body.entry).toMatchObject({ status: 'read', progress: 300 });
    expect(res.body.entry.finishedAt).toBeTruthy();
    res = await ada.agent.put(`/api/shelves/${bookId}`).send({ rating: 4 });
    expect(res.body.entry.rating).toBe(4);
    const book = await ben.agent.get(`/api/books/${bookId}`);
    expect(book.body.stats).toMatchObject({ readers: 1, avgRating: 4 });
    expect(book.body.readersYouFollow.map((u: any) => u.username)).toEqual(['ada']);
    const shelf = await request(app).get('/api/shelves/ada?status=read');
    expect(shelf.body[0].book.id).toBe(bookId);
    expect((await ada.agent.get('/api/users/ada')).body.stats.readThisYear).toBe(1);
  });

  it('validates shelf input', async () => {
    expect((await ada.agent.put(`/api/shelves/${bookId}`).send({ rating: 9 })).status).toBe(400);
    expect((await ada.agent.put('/api/shelves/00000000-0000-0000-0000-000000000000').send({ status: 'want' })).status).toBe(404);
  });
});

describe('direct messages', () => {
  let threadId: string;

  it('creates one thread per pair', async () => {
    const a = await ada.agent.post('/api/threads').send({ userId: ben.id });
    const b = await ben.agent.post('/api/threads').send({ userId: ada.id });
    expect(a.body.id).toBe(b.body.id);
    threadId = a.body.id;
    expect((await ada.agent.post('/api/threads').send({ userId: ada.id })).status).toBe(400);
  });

  it('keeps conversations private', async () => {
    expect((await cy.agent.get(`/api/threads/${threadId}/messages`)).status).toBe(403);
    expect((await cy.agent.post(`/api/threads/${threadId}/messages`).send({ text: 'hi' })).status).toBe(403);
  });

  it('delivers messages, tracks unread, and supports polling with after=', async () => {
    const m1 = await ada.agent.post(`/api/threads/${threadId}/messages`).send({ text: 'Have you read it?' });
    expect(m1.status).toBe(201);
    expect((await ben.agent.get('/api/me/badge')).body.messages).toBe(1);
    const threads = await ben.agent.get('/api/threads');
    expect(threads.body[0]).toMatchObject({ unread: 1, other: { username: 'ada' }, lastMessage: { fromMe: false } });
    const m2 = await ada.agent.post(`/api/threads/${threadId}/messages`).send({ text: 'You should.' });
    const newer = await ben.agent.get(`/api/threads/${threadId}/messages`).query({ after: m1.body.createdAt });
    expect(newer.body.map((m: any) => m.id)).toEqual([m2.body.id]);
    await ben.agent.post(`/api/threads/${threadId}/read`);
    expect((await ben.agent.get('/api/me/badge')).body.messages).toBe(0);
  });
});

describe('search', () => {
  it('finds people by name or @username', async () => {
    const res = await request(app).get('/api/search/people?q=@be');
    expect(res.body.map((u: any) => u.username)).toEqual(['ben']);
  });

  it('lists trending books by genre', async () => {
    const res = await request(app).get('/api/books/trending?genre=Fantasy');
    expect(res.body[0].id).toBe(bookId);
  });
});
