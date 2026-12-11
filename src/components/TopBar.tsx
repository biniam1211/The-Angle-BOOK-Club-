import { ChevronLeft } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

export function useScrolled(threshold = 4) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > threshold);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [threshold]);
  return scrolled;
}

/** Sticky, translucent header. Back goes to history when possible, else `fallback`. */
export function TopBar({
  title,
  back,
  fallback = '/',
  actions,
  left,
  showTitleOnScroll = false,
}: {
  title?: ReactNode;
  back?: boolean;
  fallback?: string;
  actions?: ReactNode;
  left?: ReactNode;
  showTitleOnScroll?: boolean;
}) {
  const navigate = useNavigate();
  const scrolled = useScrolled();
  const titleVisible = !showTitleOnScroll || scrolled;
  return (
    <header className={`topbar ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="topbar-side">
        {back && (
          <button
            className="icon-btn topbar-back"
            aria-label="Back"
            onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }))}
          >
            <ChevronLeft size={24} />
          </button>
        )}
        {left}
      </div>
      <div className={`topbar-title ${titleVisible ? 'is-visible' : ''}`}>{title}</div>
      <div className="topbar-side topbar-actions">{actions}</div>
    </header>
  );
}
