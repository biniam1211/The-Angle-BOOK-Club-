import { Link } from 'react-router-dom';
import type { Book } from '../../shared/types';
import { BookCover } from './BookCover';
import type { ReactNode } from 'react';

export function BookRow({ book, onSelect, trailing, sub }: { book: Book; onSelect?: (b: Book) => void; trailing?: ReactNode; sub?: ReactNode }) {
  const inner = (
    <>
      <BookCover book={book} width={46} />
      <span className="row-text">
        <span className="row-title serif clamp-2">{book.title}</span>
        <span className="row-sub ellipsis">
          {sub ?? (
            <>
              {book.author}
              {book.publishedYear ? ` · ${book.publishedYear}` : ''}
            </>
          )}
        </span>
      </span>
    </>
  );
  return (
    <div className="row book-row">
      {onSelect ? (
        <button type="button" className="row-link" onClick={() => onSelect(book)}>
          {inner}
        </button>
      ) : (
        <Link to={`/b/${book.id}`} className="row-link">
          {inner}
        </Link>
      )}
      {trailing}
    </div>
  );
}

export function CoverGrid({ books, render }: { books: Book[]; render?: (b: Book) => ReactNode }) {
  return <div className="cover-grid">{books.map((b) => render?.(b))}</div>;
}
