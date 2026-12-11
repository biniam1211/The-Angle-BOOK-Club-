import { Search, X } from 'lucide-react';
import { useState } from 'react';
import type { Book } from '../../shared/types';
import { useBookSearch, useMe, useShelf } from '../lib/queries';
import { useDebounced } from '../lib/useDebounced';
import { BookRow } from './BookRow';
import { BookCover } from './BookCover';

/** Search-as-you-type book chooser with the reader's current books as quick picks. */
export function BookPicker({ onPick, autoFocus = true, placeholder = 'Search by title or author' }: { onPick: (b: Book) => void; autoFocus?: boolean; placeholder?: string }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim(), 300);
  const search = useBookSearch(dq);
  const { data: me } = useMe();
  const reading = useShelf(me?.username, 'reading');
  const showQuick = dq.length < 2 && (reading.data?.length ?? 0) > 0;

  return (
    <div className="picker">
      <div className="input-wrap">
        <Search size={18} className="input-icon" />
        <input
          className="input has-icon"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label="Search books"
          data-autofocus={autoFocus ? '' : undefined}
          autoComplete="off"
          enterKeyHint="search"
        />
        {q && (
          <button className="icon-btn input-action" onClick={() => setQ('')} aria-label="Clear search">
            <X size={16} />
          </button>
        )}
      </div>

      {showQuick && (
        <div className="picker-quick">
          <p className="t-label">Currently reading</p>
          <div className="h-scroll">
            {reading.data!.map((e) => (
              <button key={e.book.id} className="picker-quick-item" onClick={() => onPick(e.book)}>
                <BookCover book={e.book} width={64} />
                <span className="t-tiny clamp-2">{e.book.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {dq.length >= 2 && (
        <div className="picker-results" aria-busy={search.isFetching}>
          {search.isLoading && <p className="picker-status muted">Searching…</p>}
          {search.isError && <p className="picker-status muted">Search isn’t responding. Try again in a moment.</p>}
          {search.data?.length === 0 && <p className="picker-status muted">No books match “{dq}”.</p>}
          {search.data?.map((b) => (
            <BookRow key={b.id} book={b} onSelect={onPick} />
          ))}
        </div>
      )}
    </div>
  );
}
