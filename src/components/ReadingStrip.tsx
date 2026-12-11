import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ShelfEntry } from '../../shared/types';
import { BookCover } from './BookCover';
import { ShelfSheet } from './ShelfSheet';

function pct(e: ShelfEntry) {
  return e.book.pageCount ? Math.min(100, Math.round((e.progress / e.book.pageCount) * 100)) : null;
}

/** Horizontal "Currently reading" strip; tapping progress opens the shelf editor. */
export function ReadingStrip({ entries, editable }: { entries: ShelfEntry[]; editable: boolean }) {
  const [editing, setEditing] = useState<ShelfEntry | null>(null);
  if (!entries.length) return null;
  return (
    <section className="reading-strip" aria-label="Currently reading">
      <div className="h-scroll">
        {entries.map((e) => {
          const p = pct(e);
          return (
            <div key={e.book.id} className="reading-card">
              <Link to={`/b/${e.book.id}`} className="reading-card-cover">
                <BookCover book={e.book} width={editable ? 84 : 76} />
              </Link>
              <div className="reading-card-meta">
                <Link to={`/b/${e.book.id}`} className="serif reading-card-title clamp-2">
                  {e.book.title}
                </Link>
                <span className="t-tiny muted ellipsis">{e.book.author}</span>
                {editable ? (
                  <button className="reading-progress" onClick={() => setEditing(e)} aria-label={`Update progress for ${e.book.title}`}>
                    <span className="bar">
                      <span style={{ width: `${p ?? 0}%` }} />
                    </span>
                    <span className="t-tiny">{!e.progress ? 'Log progress' : p !== null ? `${p}%` : `p. ${e.progress}`}</span>
                  </button>
                ) : (
                  p !== null && (
                    <span className="reading-progress is-static">
                      <span className="bar">
                        <span style={{ width: `${p}%` }} />
                      </span>
                      <span className="t-tiny">{p}%</span>
                    </span>
                  )
                )}
              </div>
            </div>
          );
        })}
      </div>
      {editing && <ShelfSheet open book={editing.book} entry={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
