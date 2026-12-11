# The Angle: Book Club

A social reading app. People keep shelves (want to read, reading, read), post about books, follow readers whose taste they trust, and talk one-on-one.

It's mobile-first and installable as a PWA, with light and dark themes.

![Screens](docs/screens.png)

## What's in v1

- **Accounts:** sign up, sign in, session cookies, and a 3-step onboarding (genres, first shelf books, readers to follow).
- **Home:**
  - A "Currently reading" strip with one-tap progress updates.
  - Following and Discover feeds, with infinite scroll and pull-to-refresh.
- **Posts:**
  - Text with an optional attached book.
  - Likes (optimistic), comments, edit and delete, share link.
- **Books:**
  - A page for every book: cover, description, community stats, ratings, readers you follow, and posts about it.
  - Search runs against the local catalogue first, then Open Library and Google Books.
- **Shelves:**
  - Want, Reading (page progress) and Read (with a 1–5 rating).
  - Starting or finishing a book can post to your feed.
- **Library:** your shelves, with read books grouped by year.
- **Profiles:** bio, photo, stats (read this year, followers), follow, message.
- **Activity:** likes, comments and follows, grouped by time, with unread badges.
- **Messages:** one-on-one threads with unread counts. New messages arrive by polling, and a failed send can be retried.
- **PWA:** installable, works offline for the app shell, and caches book covers.

## Stack

| Layer | Choice |
|---|---|
| App | React 19, Vite, TanStack Query, React Router 7, Motion, Lucide |
| API | Express 5 (one serverless function on Vercel), zod, JWT in an httpOnly cookie |
| Data | Postgres (Neon in production), plain SQL migrations |
| Design | Custom tokens in `src/styles/`: Fraunces (serif) + Inter, paper/ink palette, light and dark |

```text
src/       React app (pages/, components/, lib/, styles/)
server/    Express app, routes, SQL migrations, seed catalogue
api/       Vercel function entry (wraps server/app.ts)
shared/    Types shared by app and API
scripts/   migrate, seed, icon generation
tests/     API tests (Vitest + supertest against Postgres)
```

## Run it locally

You need Node 20+ and Postgres 14+.

```bash
npm install
createdb angle                                  # or any Postgres you have
export DATABASE_URL=postgres://localhost:5432/angle
npm run db:migrate && SEED_DEMO=true npm run db:seed
npm run dev                                     # API on :3001, app on :5173 (proxied /api)
```

`SEED_DEMO=true` creates a sample account: username `demo`, password `angle-demo` (or whatever `DEMO_PASSWORD` is set to).

To run the tests, point them at a throwaway database, because they wipe it:

```bash
createdb angle_test
TEST_DATABASE_URL=postgres://localhost:5432/angle_test npm test
npm run typecheck
```

## Deploy (Vercel)

1. Import the repo into Vercel. `vercel.json` already sets the build (`npm run vercel-build`, which migrates, seeds the catalogue, then builds).
2. In **Storage**, create a **Neon Postgres** database and connect it to the project. That sets `DATABASE_URL`.
3. Optional environment variables:
   - `JWT_SECRET`: signs session cookies. If it's unset, a key is derived from `DATABASE_URL`.
   - `SEED_DEMO=true` with a private `DEMO_PASSWORD`: creates the sample account.
   - `GOOGLE_BOOKS_API_KEY`: optional. It improves search coverage; without it, search uses Open Library.
4. Deploy. Migrations are idempotent and run on every build.

## Notes

- **Realtime:** serverless functions can't hold sockets, so messages poll every 2.5 seconds while a thread is open, and badges every 30 seconds. To get push, move to SSE or a hosted pub/sub (Ably, Pusher, Supabase Realtime).
- **Avatars:** stored in Postgres (≤280 KB, resized on the client). Move to object storage when scale calls for it.
- **Azure:** `azure/` holds an older infrastructure setup that is kept for reference. It isn't the live path.
