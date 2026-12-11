import { LogoMark } from '../components/Logo';

export function Splash({ error, onRetry }: { error?: boolean; onRetry?: () => void }) {
  return (
    <div className="splash">
      <span className="splash-mark">
        <LogoMark size={56} />
      </span>
      {error && (
        <div className="splash-error">
          <p className="muted">We couldn’t reach The Angle.</p>
          <button className="btn btn-outline btn-sm" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
