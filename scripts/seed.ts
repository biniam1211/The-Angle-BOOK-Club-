import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import { closePool, one, query } from '../server/db.js';

interface SeedBook {
  ol_key: string;
  title: string;
  author: string;
  cover_url: string;
  description: string | null;
  published_year: number | null;
  page_count: number | null;
  categories: string[];
}

const seedBooks: SeedBook[] = JSON.parse(readFileSync(new URL('../server/db/seed-books.json', import.meta.url), 'utf8'));

for (const b of seedBooks) {
  await query(
    `INSERT INTO books (ol_key, title, author, cover_url, description, published_year, page_count, categories, seeded)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true)
     ON CONFLICT (ol_key) DO UPDATE SET title = EXCLUDED.title, author = EXCLUDED.author, cover_url = EXCLUDED.cover_url,
       description = EXCLUDED.description, published_year = EXCLUDED.published_year,
       page_count = EXCLUDED.page_count, categories = EXCLUDED.categories, seeded = true`,
    [b.ol_key, b.title, b.author, b.cover_url, b.description, b.published_year, b.page_count, b.categories],
  );
}
console.log(`[seed] ${seedBooks.length} catalogue books ready`);

// Optional demo account so a fresh deployment can be explored right away.
const demoAllowed = !process.env.VERCEL || !!process.env.DEMO_PASSWORD;
if (process.env.SEED_DEMO === 'true' && !demoAllowed) {
  console.warn('[seed] SEED_DEMO is set but DEMO_PASSWORD is not; skipping the demo account in production.');
}
if (process.env.SEED_DEMO === 'true' && demoAllowed) {
  const exists = await one('SELECT 1 FROM users WHERE username = $1', ['demo']);
  if (!exists) {
    const password = process.env.DEMO_PASSWORD || 'angle-demo';
    const user = await one<{ id: string }>(
      `INSERT INTO users (email, username, password_hash, name, bio, favorite_genres, onboarded)
       VALUES ('demo@angle.club', 'demo', $1, 'Demo Reader',
               'A sample account for exploring The Angle. Everything here is example content.',
               '{Literary Fiction,Science Fiction,Memoir}', true) RETURNING id`,
      [await bcrypt.hash(password, 11)],
    );
    const id = user!.id;
    const byTitle = async (t: string) => (await one<{ id: string }>('SELECT id FROM books WHERE title = $1', [t]))!.id;
    const shelf = async (t: string, status: string, progress: number, rating: number | null, daysAgo: number) =>
      query(
        `INSERT INTO shelf_entries (user_id, book_id, status, progress, rating, started_at, finished_at, updated_at)
         VALUES ($1,$2,$3,$4,$5, now() - ($6 || ' days')::interval - interval '20 days',
                 CASE WHEN $3 = 'read' THEN now() - ($6 || ' days')::interval END, now() - ($6 || ' days')::interval)`,
        [id, await byTitle(t), status, progress, rating, daysAgo],
      );
    await shelf('Piranesi', 'reading', 148, null, 0);
    await shelf('Klara and the Sun', 'read', 334, 5, 3);
    await shelf('Project Hail Mary', 'read', 496, 4, 12);
    await shelf('Educated', 'read', 384, 5, 40);
    await shelf('The Left Hand of Darkness', 'want', 0, null, 1);
    await shelf('Circe', 'want', 0, null, 2);
    const post = (t: string | null, kind: string, text: string, rating: number | null, hoursAgo: number) =>
      (async () =>
        query(
          `INSERT INTO posts (user_id, book_id, kind, text, rating, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5, now() - ($6 || ' hours')::interval, now() - ($6 || ' hours')::interval)`,
          [id, t ? await byTitle(t) : null, kind, text, rating, hoursAgo],
        ))();
    await post('Klara and the Sun', 'finished', 'Ishiguro does that thing again where the narrator understands less than you do, and it breaks your heart quietly. The final chapter in the field…', 5, 70);
    await post('Piranesi', 'started', 'Everyone said go in blind. Going in blind.', null, 30);
    await post('Piranesi', 'post', '“The Beauty of the House is immeasurable; its Kindness infinite.” Halfway through and I don’t want to leave.', null, 4);
    console.log('[seed] demo account created (username: demo)');
  }
}

await closePool();
