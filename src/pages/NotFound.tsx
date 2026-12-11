import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { TopBar } from '../components/TopBar';

export default function NotFound() {
  return (
    <>
      <TopBar back />
      <EmptyState
        title="This page is missing"
        action={
          <Link to="/" className="btn btn-ink">
            Back to home
          </Link>
        }
      >
        Like a book someone borrowed and never returned.
      </EmptyState>
    </>
  );
}
