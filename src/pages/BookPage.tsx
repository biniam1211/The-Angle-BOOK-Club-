import { BookmarkPlus, Check, ChevronDown, PenLine } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ShelfStatus } from '../../shared/types';
import { Avatar } from '../components/Avatar';
import { BookCover } from '../components/BookCover';
import { useComposer } from '../components/Composer';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { PostList } from '../components/PostList';
import { ShelfSheet, STATUS_LABEL } from '../components/ShelfSheet';
import { PageSpinner } from '../components/Skeletons';
import { Stars } from '../components/Stars';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { errorMessage } from '../lib/api';
import { plural } from '../lib/format';
import { haptic } from '../lib/haptic';
import { useBook, useBookPosts, useUpdateShelf } from '../lib/queries';

export default function BookPage() {
  const { id = '' } = useParams();
  const book = useBook(id);
  const posts = useBookPosts(id);
  const compose = useComposer();
  const update = useUpdateShelf();
  const toast = useToast();
  const [sheet, setSheet] = useState<ShelfStatus | 'edit' | null>(null);
  const [expanded, setExpanded] = useState(false);

  if (book.isLoading) return (<><TopBar back /><PageSpinner /></>);
  if (book.isError || !book.data) return (<><TopBar back /><ErrorState message={errorMessage(book.error)} onRetry={() => book.refetch()} /></>);
  const b = book.data;
  const shelf = b.myShelf;
  const long = (b.description?.length ?? 0) > 280;
  const pct = shelf?.status === 'reading' && b.pageCount ? Math.round((shelf.progress / b.pageCount) * 100) : null;

  const quickWant = () => {
    haptic.tap();
    update.mutate(
      { bookId: b.id, status: 'want' },
      { onSuccess: () => toast('Added to Want to read', { tone: 'success' }), onError: (e) => toast(errorMessage(e), { tone: 'error' }) },
    );
  };

  return (
    <div className="book-page">
      <TopBar back title={<span className="serif ellipsis">{b.title}</span>} showTitleOnScroll />
      <section className="book-hero">
        {b.coverUrl && <div className="book-hero-bg" style={{ backgroundImage: `url(${b.coverUrl})` }} aria-hidden="true" />}
        <div className="book-hero-inner">
          <BookCover book={b} width={148} eager />
          <h1 className="t-title book-title">{b.title}</h1>
          <p className="book-author">{b.author}</p>
          <p className="book-facts t-small muted">
            {[b.publishedYear, b.pageCount ? `${b.pageCount} pages` : null, b.categories[0]].filter(Boolean).join(' · ')}
          </p>
          {b.stats.ratingsCount > 0 && (
            <p className="book-rating">
              <Stars value={b.stats.avgRating} size={16} />
              <span className="t-small">
                <strong>{b.stats.avgRating?.toFixed(1)}</strong> <span className="muted">· {plural(b.stats.ratingsCount, 'rating')}</span>
              </span>
            </p>
          )}
        </div>
      </section>

      <section className="book-actions">
        {!shelf ? (
          <div className="book-shelf-buttons">
            <button className="btn btn-primary btn-lg" onClick={quickWant} disabled={update.isPending}>
              <BookmarkPlus size={18} /> Want to read
            </button>
            <button className="btn btn-outline btn-lg" onClick={() => setSheet('reading')}>
              Reading
            </button>
            <button className="btn btn-outline btn-lg" onClick={() => setSheet('read')}>
              Read
            </button>
          </div>
        ) : (
          <button className={`shelf-status is-${shelf.status}`} onClick={() => setSheet('edit')}>
            <span className="shelf-status-label">
              <Check size={17} strokeWidth={2.5} />
              {STATUS_LABEL[shelf.status]}
              {shelf.status === 'read' && shelf.rating ? <Stars value={shelf.rating} size={13} /> : null}
            </span>
            {pct !== null && (
              <span className="shelf-status-progress">
                <span className="bar">
                  <span style={{ width: `${pct}%` }} />
                </span>
                {pct}%
              </span>
            )}
            <ChevronDown size={18} />
          </button>
        )}
        <button className="btn btn-soft btn-lg book-write" onClick={() => compose({ book: b })} aria-label="Write about this book">
          <PenLine size={18} />
        </button>
      </section>

      {(b.stats.readers > 0 || b.stats.reading > 0 || b.stats.want > 0) && (
        <section className="book-stats">
          <div>
            <strong>{b.stats.readers}</strong>
            <span>read</span>
          </div>
          <div>
            <strong>{b.stats.reading}</strong>
            <span>reading</span>
          </div>
          <div>
            <strong>{b.stats.want}</strong>
            <span>want to</span>
          </div>
        </section>
      )}

      {b.readersYouFollow.length > 0 && (
        <section className="book-friends">
          <div className="avatar-stack">
            {b.readersYouFollow.slice(0, 5).map((u) => (
              <Link key={u.id} to={`/u/${u.username}`} aria-label={u.name}>
                <Avatar user={u} size={28} ring />
              </Link>
            ))}
          </div>
          <span className="t-small muted">
            {b.readersYouFollow[0]!.name.split(' ')[0]}
            {b.readersYouFollow.length > 1 ? ` and ${plural(b.readersYouFollow.length - 1, 'other')} you follow` : ', who you follow,'} have this on their shelves
          </span>
        </section>
      )}

      {b.description && (
        <section className="book-desc">
          <h2 className="t-label">About this book</h2>
          <p className={!expanded && long ? 'clamp-desc' : ''}>{b.description}</p>
          {long && (
            <button className="link-btn" onClick={() => setExpanded((x) => !x)}>
              {expanded ? 'Less' : 'More'}
            </button>
          )}
        </section>
      )}

      <section className="book-posts">
        <div className="section-head">
          <h2 className="t-h2">Readers on this book</h2>
          {b.stats.posts > 0 && <span className="muted t-small">{b.stats.posts}</span>}
        </div>
        <PostList
          query={posts}
          empty={
            <EmptyState
              title="No one has written about it yet"
              action={
                <button className="btn btn-outline" onClick={() => compose({ book: b })}>
                  <PenLine size={16} /> Write the first post
                </button>
              }
            >
              Your take could be the one that convinces someone to pick it up.
            </EmptyState>
          }
        />
      </section>

      <ShelfSheet
        open={sheet !== null}
        book={b}
        entry={shelf}
        initialStatus={sheet && sheet !== 'edit' ? sheet : undefined}
        onClose={() => setSheet(null)}
      />
    </div>
  );
}
