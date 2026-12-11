import { Star } from 'lucide-react';
import { haptic } from '../lib/haptic';

export function Stars({ value, size = 14 }: { value: number | null; size?: number }) {
  const v = value ?? 0;
  return (
    <span className="stars" aria-label={value ? `${value} out of 5 stars` : 'Not rated'}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} strokeWidth={1.75} className={i <= Math.round(v) ? 'on' : ''} aria-hidden="true" />
      ))}
    </span>
  );
}

export function StarInput({ value, onChange, size = 32 }: { value: number | null; onChange: (v: number | null) => void; size?: number }) {
  return (
    <div className="star-input" role="radiogroup" aria-label="Your rating">
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i} star${i > 1 ? 's' : ''}`}
          className={value && i <= value ? 'on' : ''}
          onClick={() => {
            haptic.tap();
            onChange(value === i ? null : i);
          }}
        >
          <Star size={size} strokeWidth={1.5} />
        </button>
      ))}
    </div>
  );
}
