import { BookOpen, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ShelfEntry, ShelfStatus } from '../../shared/types';
import { BookCover } from '../components/BookCover';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { ReadingStrip } from '../components/ReadingStrip';
import { Segmented } from '../components/Segmented';
import { Stars } from '../components/Stars';
import { TopBar } from '../components/TopBar';
import { errorMessage } from '../lib/api';
import { useProfile, useSessionUser, useShelf } from '../lib/queries';

function Grid({ entries, showRating }: { entries: ShelfEntry[]; showRating?: boolean }) {
  return (
    <div className="cover-grid">
      {entries.map((e) => (
        <Link key={e.book.id} to={`/b/${e.book.id}`} className="cover-grid-item">
          <BookCover book={e.book} width={140} className="fluid" />
          <span className="cover-grid-title t-small clamp-2">{e.book.title}</span>
          {showRating && e.rating ? <Stars value={e.rating} size={12} /> : <span className="t-tiny muted ellipsis">{e.book.author}</span>}
        </Link>
      ))}
    </div>
  );
}

export default function LibraryPage() {
  const me = useSessionUser();
  const { username = me.username } = useParams();
  const isMe = username.toLowerCase() === me.username.toLowerCase();
  const shelf = useShelf(username);
  const profile = useProfile(username);
  const [tab, setTab] = useState<ShelfStatus>('reading');

  const groups = useMemo(() => {
    const all = shelf.data ?? [];
    return { reading: all.filter((e) => e.status === 'reading'), want: all.filter((e) => e.status === 'want'), read: all.filter((e) => e.status === 'read') };
  }, [shelf.data]);

  const readByYear = useMemo(() => {
    const map = new Map<string, ShelfEntry[]>();
    for (const e of groups.read) {
      const y = e.finishedAt ? String(new Date(e.finishedAt).getFullYear()) : 'Earlier';
      map.set(y, [...(map.get(y) ?? []), e]);
    }
    return [...map.entries()];
  }, [groups.read]);

  const current = groups[tab];
  const title = isMe ? 'Library' : `${profile.data?.name.split(' ')[0] ?? username}’s library`;

  return (
    <div className="library">
      <TopBar back={!isMe} title={isMe ? undefined : title} fallback={`/u/${username}`} />
      {isMe && <h1 className="t-title page-title">Library</h1>}
      <div className="library-tabs">
        <Segmented
          label="Shelves"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'reading', label: `Reading${groups.reading.length ? ` ${groups.reading.length}` : ''}` },
            { value: 'want', label: `Want${groups.want.length ? ` ${groups.want.length}` : ''}` },
            { value: 'read', label: `Read${groups.read.length ? ` ${groups.read.length}` : ''}` },
          ]}
        />
      </div>

      {shelf.isLoading && (
        <div className="cover-grid">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="sk" style={{ aspectRatio: '2/3' }} />
          ))}
        </div>
      )}
      {shelf.isError && <ErrorState message={errorMessage(shelf.error)} onRetry={() => shelf.refetch()} />}

      {shelf.data && current.length === 0 && (
        <EmptyState
          icon={<BookOpen size={28} />}
          title={tab === 'reading' ? 'Nothing on the nightstand' : tab === 'want' ? 'Your to-read pile is empty' : 'No finished books yet'}
          action={
            isMe && (
              <Link to="/search" className="btn btn-ink">
                <Search size={17} /> Find a book
              </Link>
            )
          }
        >
          {isMe
            ? tab === 'want'
              ? 'Save books you’re curious about so you don’t forget them.'
              : 'Search for a book and add it to your shelves.'
            : 'Nothing on this shelf yet.'}
        </EmptyState>
      )}

      {tab === 'reading' && current.length > 0 && (
        <div className="library-reading">
          <ReadingStrip entries={current} editable={isMe} />
        </div>
      )}
      {tab === 'want' && current.length > 0 && <Grid entries={current} />}
      {tab === 'read' &&
        readByYear.map(([year, entries]) => (
          <section key={year} className="library-year">
            <div className="section-head">
              <h2 className="t-h2">{year}</h2>
              <span className="muted t-small">
                {entries.length} {entries.length === 1 ? 'book' : 'books'}
              </span>
            </div>
            <Grid entries={entries} showRating />
          </section>
        ))}
    </div>
  );
}
