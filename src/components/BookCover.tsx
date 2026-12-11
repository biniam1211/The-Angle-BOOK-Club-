import { useState } from 'react';
import type { Book } from '../../shared/types';
import { swatch } from '../lib/format';

type CoverBook = Pick<Book, 'title' | 'author' | 'coverUrl'>;

/**
 * A book cover with a subtle spine and shadow. When there is no image (or it fails),
 * renders a typeset cover in the book's own deterministic color instead of a gray box.
 */
export function BookCover({ book, width, className = '', eager = false }: { book: CoverBook; width: number; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const height = Math.round(width * 1.5);
  const showImage = book.coverUrl && !failed;
  const [fg, bg] = swatch(book.title + book.author);
  const small = width < 70;

  return (
    <span className={`cover ${className}`} style={{ width, height }} role="img" aria-label={`Cover of ${book.title}`}>
      {showImage ? (
        <img
          src={book.coverUrl!}
          alt=""
          width={width}
          height={height}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className={loaded ? 'is-loaded' : ''}
          onLoad={(e) => {
            // Open Library returns a 1x1 placeholder for missing covers.
            if ((e.currentTarget.naturalWidth || 0) < 10) setFailed(true);
            else setLoaded(true);
          }}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="cover-typeset" style={{ background: fg, color: bg }}>
          <span className="cover-typeset-title" style={{ fontSize: Math.max(9, width / (small ? 7 : 8.5)) }}>
            {book.title}
          </span>
          {!small && (
            <span className="cover-typeset-author" style={{ fontSize: Math.max(8, width / 13) }}>
              {book.author}
            </span>
          )}
        </span>
      )}
      <span className="cover-spine" />
    </span>
  );
}
