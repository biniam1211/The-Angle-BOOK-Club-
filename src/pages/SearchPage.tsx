import { Clock, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GENRES } from '../../shared/types';
import { BookCover } from '../components/BookCover';
import { BookRow } from '../components/BookRow';
import { RowSkeleton } from '../components/Skeletons';
import { UserRow } from '../components/UserRow';
import { useBookSearch, usePeopleSearch, useTrending } from '../lib/queries';
import { useDebounced } from '../lib/useDebounced';

const RECENT_KEY = 'angle.recentSearches';
function readRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]').slice(0, 6);
  } catch {
    return [];
  }
}
function pushRecent(q: string) {
  try {
    const next = [q, ...readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 6);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [genre, setGenre] = useState<string | null>(params.get('genre'));
  const dq = useDebounced(q.trim(), 280);
  const books = useBookSearch(dq);
  const people = usePeopleSearch(dq);
  const trending = useTrending(genre, 30);
  const [recent, setRecent] = useState(readRecent);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const next = new URLSearchParams();
    if (dq) next.set('q', dq);
    if (genre && !dq) next.set('genre', genre);
    setParams(next, { replace: true });
    if (dq.length >= 3) {
      const t = setTimeout(() => {
        pushRecent(dq);
        setRecent(readRecent());
      }, 1500);
      return () => clearTimeout(t);
    }
  }, [dq, genre, setParams]);

  const searching = dq.length >= 1;

  return (
    <div className="search-page">
      <div className="search-head">
        <h1 className="t-title search-title">Search</h1>
        <div className="input-wrap">
          <Search size={18} className="input-icon" />
          <input
            ref={input}
            className="input has-icon search-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Books, authors, or readers"
            aria-label="Search"
            enterKeyHint="search"
            autoComplete="off"
            onKeyDown={(e) => e.key === 'Enter' && input.current?.blur()}
          />
          {q && (
            <button className="icon-btn input-action" onClick={() => { setQ(''); input.current?.focus(); }} aria-label="Clear search">
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {!searching && (
        <>
          {recent.length > 0 && (
            <section className="search-section">
              <div className="section-head">
                <h2 className="t-label">Recent</h2>
                <button className="link-btn t-small" onClick={() => { localStorage.removeItem(RECENT_KEY); setRecent([]); }}>
                  Clear
                </button>
              </div>
              <div className="recent-list">
                {recent.map((r) => (
                  <button key={r} className="recent-item" onClick={() => setQ(r)}>
                    <Clock size={16} className="faint" /> {r}
                  </button>
                ))}
              </div>
            </section>
          )}
          <section className="search-section">
            <h2 className="t-label">Browse</h2>
            <div className="chips chips-scroll">
              <button className="chip" aria-pressed={!genre} onClick={() => setGenre(null)}>
                Popular
              </button>
              {GENRES.map((g) => (
                <button key={g} className="chip" aria-pressed={genre === g} onClick={() => setGenre(genre === g ? null : g)}>
                  {g}
                </button>
              ))}
            </div>
            <div className="cover-grid">
              {trending.isLoading && Array.from({ length: 9 }, (_, i) => <span key={i} className="sk" style={{ aspectRatio: '2/3' }} />)}
              {trending.data?.map((b) => (
                <Link key={b.id} to={`/b/${b.id}`} className="cover-grid-item">
                  <BookCover book={b} width={140} className="fluid" />
                  <span className="cover-grid-title t-small clamp-2">{b.title}</span>
                  <span className="t-tiny muted ellipsis">{b.author}</span>
                </Link>
              ))}
              {trending.data?.length === 0 && <p className="muted">Nothing in {genre} yet. Search to add the first one.</p>}
            </div>
          </section>
        </>
      )}

      {searching && (
        <>
          {!!people.data?.length && (
            <section className="search-section">
              <h2 className="t-label">Readers</h2>
              <div className="stack-rows">
                {people.data.slice(0, 4).map((u) => (
                  <UserRow key={u.id} user={u} />
                ))}
              </div>
            </section>
          )}
          <section className="search-section">
            <h2 className="t-label">Books</h2>
            {dq.length < 2 ? (
              <p className="muted t-small">Keep typing…</p>
            ) : books.isLoading ? (
              <RowSkeleton count={5} />
            ) : books.isError ? (
              <p className="muted">Book search isn’t responding right now. Try again in a moment.</p>
            ) : books.data?.length === 0 ? (
              <p className="muted">No books match “{dq}”. Try the author’s name, or fewer words.</p>
            ) : (
              <div className="stack-rows" aria-busy={books.isFetching}>
                {books.data?.map((b) => (
                  <BookRow key={b.id} book={b} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
