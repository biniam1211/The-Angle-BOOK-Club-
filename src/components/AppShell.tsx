import { Bell, BookMarked, Home, MessageCircle, PenLine, Plus, Search, Settings, User } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useBadge, useMe } from '../lib/queries';
import { haptic } from '../lib/haptic';
import { Avatar } from './Avatar';
import { useComposer } from './Composer';
import { Wordmark } from './Logo';

function Count({ n }: { n: number | undefined }) {
  if (!n) return null;
  return <span className="dot-badge">{n > 9 ? '9+' : n}</span>;
}

export function AppShell() {
  const { data: me } = useMe();
  const { data: badge } = useBadge(!!me);
  const compose = useComposer();
  const { pathname } = useLocation();

  // New screen, start at the top (back/forward restores via browser).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const total = (badge?.notifications ?? 0) + (badge?.messages ?? 0);
    document.title = total ? `(${total}) The Angle` : 'The Angle — Book Club';
  }, [badge]);

  if (!me) return null;
  const hideTabs = /^\/messages\/[^/]+$/.test(pathname);

  const railItem = (to: string, icon: ReactNode, label: string, count?: number) => (
    <NavLink to={to} end={to === '/'} className="rail-item">
      <span className="rail-icon">
        {icon}
        <Count n={count} />
      </span>
      <span>{label}</span>
    </NavLink>
  );

  return (
    <div className="shell">
      <aside className="rail" aria-label="Main">
        <NavLink to="/" className="rail-brand" aria-label="The Angle home">
          <Wordmark size={22} />
        </NavLink>
        <nav className="rail-nav">
          {railItem('/', <Home size={22} />, 'Home')}
          {railItem('/search', <Search size={22} />, 'Search')}
          {railItem('/library', <BookMarked size={22} />, 'Library')}
          {railItem('/activity', <Bell size={22} />, 'Activity', badge?.notifications)}
          {railItem('/messages', <MessageCircle size={22} />, 'Messages', badge?.messages)}
          {railItem(`/u/${me.username}`, <User size={22} />, 'Profile')}
          {railItem('/settings', <Settings size={22} />, 'Settings')}
        </nav>
        <button className="btn btn-primary btn-lg rail-compose" onClick={() => compose()}>
          <PenLine size={18} /> New post
        </button>
        <NavLink to={`/u/${me.username}`} className="rail-me">
          <Avatar user={me} size={36} />
          <span className="row-text">
            <span className="row-title ellipsis">{me.name}</span>
            <span className="row-sub ellipsis">@{me.username}</span>
          </span>
        </NavLink>
      </aside>

      <main className="column">
        <Outlet />
      </main>

      {!hideTabs && (
        <nav className="tabbar" aria-label="Main">
          <NavLink to="/" end className="tab" aria-label="Home" onClick={haptic.tap}>
            <Home size={24} strokeWidth={1.9} />
          </NavLink>
          <NavLink to="/search" className="tab" aria-label="Search" onClick={haptic.tap}>
            <Search size={24} strokeWidth={1.9} />
          </NavLink>
          <button
            className="tab tab-compose"
            aria-label="New post"
            onClick={() => {
              haptic.tap();
              compose();
            }}
          >
            <span>
              <Plus size={24} strokeWidth={2.4} />
            </span>
          </button>
          <NavLink to="/library" className="tab" aria-label="Library" onClick={haptic.tap}>
            <BookMarked size={24} strokeWidth={1.9} />
          </NavLink>
          <NavLink to={`/u/${me.username}`} className="tab tab-me" aria-label="Profile" onClick={haptic.tap}>
            <Avatar user={me} size={28} />
          </NavLink>
        </nav>
      )}
    </div>
  );
}
