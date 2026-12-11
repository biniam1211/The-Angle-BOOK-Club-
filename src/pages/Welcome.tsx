import { Link } from 'react-router-dom';
import { BookCover } from '../components/BookCover';
import { Wordmark } from '../components/Logo';
import { useTrending } from '../lib/queries';

export default function Welcome() {
  const { data: books = [] } = useTrending(null, 45);
  const withCovers = books.filter((b) => b.coverUrl);
  const cols = [0, 1, 2, 3].map((c) => withCovers.filter((_, i) => i % 4 === c));

  return (
    <div className="welcome">
      <div className="welcome-mosaic" aria-hidden="true">
        <div className="welcome-mosaic-track">
        {cols.map((col, i) => (
          <div key={i} className={`welcome-col ${i % 2 ? 'is-down' : ''}`} style={{ animationDuration: `${70 + i * 12}s` }}>
            {[...col, ...col].map((b, j) => (
              <BookCover key={`${b.id}-${j}`} book={b} width={112} eager />
            ))}
          </div>
        ))}
        </div>
        <div className="welcome-fade" />
      </div>

      <div className="welcome-body">
        <Wordmark size={24} />
        <h1 className="t-display welcome-title">
          Read together.
          <br />
          <em>Choose better books.</em>
        </h1>
        <p className="welcome-sub">
          Keep track of what you’re reading, share the lines that stay with you, and find your next favorite through people whose taste you trust.
        </p>
        <div className="welcome-actions">
          <Link to="/signup" className="btn btn-primary btn-lg btn-block">
            Create your account
          </Link>
          <Link to="/signin" className="btn btn-ghost btn-lg btn-block">
            I already have an account
          </Link>
        </div>
      </div>
    </div>
  );
}
