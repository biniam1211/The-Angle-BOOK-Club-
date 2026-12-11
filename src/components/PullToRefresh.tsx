import { RefreshCw } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { haptic } from '../lib/haptic';

const THRESHOLD = 72;

/** Touch pull-to-refresh for the window scroller. No-op on pointer devices. */
export function PullToRefresh({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: ReactNode }) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<number | null>(null);
  const armed = useRef(false);
  const pullRef = useRef(0);

  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || refreshing) return;
      start.current = e.touches[0]!.clientY;
      armed.current = false;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0]!.clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) {
        if (pullRef.current) setPull((pullRef.current = 0));
        return;
      }
      const eased = Math.min(120, dy * 0.45);
      pullRef.current = eased;
      setPull(eased);
      if (eased >= THRESHOLD && !armed.current) {
        armed.current = true;
        haptic.tap();
      } else if (eased < THRESHOLD) armed.current = false;
    };
    const onEnd = async () => {
      if (start.current === null) return;
      start.current = null;
      if (pullRef.current >= THRESHOLD) {
        setRefreshing(true);
        setPull(THRESHOLD * 0.75);
        try {
          await onRefresh();
        } finally {
          setRefreshing(false);
          setPull((pullRef.current = 0));
        }
      } else setPull((pullRef.current = 0));
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [onRefresh, refreshing]);

  const progress = Math.min(1, pull / THRESHOLD);
  return (
    <div className="ptr">
      <div className="ptr-indicator" style={{ height: pull, opacity: progress }} aria-hidden={!refreshing}>
        <span className={refreshing ? 'ptr-spin' : ''} style={{ transform: `rotate(${progress * 270}deg)` }}>
          <RefreshCw size={18} />
        </span>
      </div>
      <div style={{ transform: pull ? undefined : 'none' }}>{children}</div>
    </div>
  );
}
