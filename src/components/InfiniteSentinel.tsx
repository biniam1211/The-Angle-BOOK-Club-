import { useEffect, useRef } from 'react';

/** Calls onVisible when scrolled near; renders a quiet spinner while loading more. */
export function InfiniteSentinel({ onVisible, loading, done }: { onVisible: () => void; loading: boolean; done: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onVisible);
  cb.current = onVisible;

  useEffect(() => {
    if (done || !ref.current) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && cb.current(), { rootMargin: '600px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [done]);

  if (done) return <div className="list-end" aria-hidden="true" />;
  return (
    <div ref={ref} className="sentinel">
      {loading && <span className="spinner" />}
    </div>
  );
}
