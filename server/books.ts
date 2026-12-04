import type { Book } from '../shared/types.js';
import { query, one } from './db.js';
import { bookJson } from './sql.js';
import { env } from './env.js';

interface ExternalBook {
  olKey?: string;
  googleId?: string;
  title: string;
  author: string;
  coverUrl: string | null;
  description: string | null;
  publishedYear: number | null;
  pageCount: number | null;
  categories: string[];
}

async function fetchJson(url: string, timeoutMs = 4500): Promise<any> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': 'AngleBookClub/1.0 (book social app)' },
  });
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
  return res.json();
}

const cleanText = (s: string | null | undefined, max = 1500) =>
  s
    ? s
        .replace(/<[^>]+>/g, ' ')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\*+/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max) || null
    : null;

async function searchOpenLibrary(q: string, limit: number): Promise<ExternalBook[]> {
  const fields = 'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,subject';
  const data = await fetchJson(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=${limit}&fields=${fields}`,
  );
  return (data.docs ?? [])
    .filter((d: any) => d.title && d.key)
    .map(
      (d: any): ExternalBook => ({
        olKey: d.key,
        title: String(d.title).slice(0, 300),
        author: (d.author_name?.[0] ?? 'Unknown author').slice(0, 200),
        coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
        description: null,
        publishedYear: d.first_publish_year ?? null,
        pageCount: d.number_of_pages_median ?? null,
        categories: (d.subject ?? []).slice(0, 3).map((s: string) => s.slice(0, 60)),
      }),
    );
}

async function searchGoogle(q: string, limit: number): Promise<ExternalBook[]> {
  const key = env.googleBooksKey ? `&key=${env.googleBooksKey}` : '';
  const data = await fetchJson(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=${limit}&printType=books${key}`,
  );
  return (data.items ?? [])
    .filter((i: any) => i.volumeInfo?.title)
    .map((i: any): ExternalBook => {
      const v = i.volumeInfo;
      const img = v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail ?? null;
      return {
        googleId: i.id,
        title: v.subtitle ? `${v.title}` : v.title,
        author: v.authors?.[0] ?? 'Unknown author',
        coverUrl: img ? img.replace('http://', 'https://').replace('&edge=curl', '').replace('zoom=1', 'zoom=2') : null,
        description: cleanText(v.description),
        publishedYear: v.publishedDate ? parseInt(v.publishedDate.slice(0, 4), 10) || null : null,
        pageCount: v.pageCount ?? null,
        categories: (v.categories ?? []).slice(0, 3),
      };
    });
}

/** Inserts or refreshes an external book and returns its local row as API JSON. */
export async function upsertBook(b: ExternalBook): Promise<Book> {
  const conflict = b.olKey ? 'ol_key' : 'google_id';
  const row = await one<{ book: Book }>(
    `INSERT INTO books (ol_key, google_id, title, author, cover_url, description, published_year, page_count, categories)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (${conflict}) DO UPDATE SET
       cover_url = COALESCE(books.cover_url, EXCLUDED.cover_url),
       description = COALESCE(books.description, EXCLUDED.description),
       page_count = COALESCE(books.page_count, EXCLUDED.page_count),
       published_year = COALESCE(books.published_year, EXCLUDED.published_year)
     RETURNING ${bookJson('books')} AS book`,
    [
      b.olKey ?? null,
      b.googleId ?? null,
      b.title,
      b.author,
      b.coverUrl,
      b.description,
      b.publishedYear,
      b.pageCount,
      b.categories,
    ],
  );
  return row!.book;
}

export async function searchLocalBooks(q: string, limit: number): Promise<Book[]> {
  const rows = await query<{ book: Book }>(
    `SELECT ${bookJson('b')} AS book FROM books b
     WHERE b.title ILIKE $1 OR b.author ILIKE $1
     ORDER BY (lower(b.title) = lower($2)) DESC, b.seeded DESC, b.created_at ASC
     LIMIT $3`,
    [`%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`, q, limit],
  );
  return rows.map((r) => r.book);
}

/** Search: local catalogue first (instant, stable ids), then external sources. */
export async function searchBooks(q: string, limit = 12): Promise<Book[]> {
  const local = await searchLocalBooks(q, limit);
  let external: ExternalBook[] = [];
  const sources = env.googleBooksKey ? [searchGoogle, searchOpenLibrary] : [searchOpenLibrary, searchGoogle];
  for (const source of sources) {
    try {
      external = await source(q, limit);
      if (external.length) break;
    } catch (err) {
      console.warn('[books] external search failed:', (err as Error).message);
    }
  }
  const seen = new Set(local.map((b) => `${b.title.toLowerCase()}|${b.author.toLowerCase()}`));
  const fresh = external.filter((b) => {
    const k = `${b.title.toLowerCase()}|${b.author.toLowerCase()}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const upserted = await Promise.all(fresh.map((b) => upsertBook(b).catch(() => null)));
  return [...local, ...upserted.filter((b): b is Book => !!b)].slice(0, limit);
}

/** Lazily fills in a missing description from Open Library. Best effort. */
export async function hydrateDescription(bookId: string): Promise<void> {
  const row = await one<{ ol_key: string | null; description: string | null }>(
    'SELECT ol_key, description FROM books WHERE id = $1',
    [bookId],
  );
  if (!row || row.description || !row.ol_key) return;
  try {
    const work = await fetchJson(`https://openlibrary.org${row.ol_key}.json`, 3000);
    const raw = typeof work.description === 'string' ? work.description : work.description?.value;
    const desc = cleanText(raw?.split(/\r?\n\s*\r?\n/)[0]?.replace(/-{3,}[\s\S]*/, ''));
    if (desc) await query('UPDATE books SET description = $2 WHERE id = $1', [bookId, desc]);
  } catch {
    /* non-fatal */
  }
}
