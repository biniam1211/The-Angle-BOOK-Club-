import { Bell, MessageCircle, Search, Users } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { Wordmark } from '../components/Logo';
import { PostList } from '../components/PostList';
import { PullToRefresh } from '../components/PullToRefresh';
import { ReadingStrip } from '../components/ReadingStrip';
import { Segmented } from '../components/Segmented';
import { TopBar } from '../components/TopBar';
import { useComposer } from '../components/Composer';
import { queryClient, useBadge, useFeed, useProfile, useSessionUser, useShelf } from '../lib/queries';

type Tab = 'following' | 'discover';
const TAB_KEY = 'angle.homeTab';

export function HomePage() {
  const me = useSessionUser();
  const profile = useProfile(me.username);
  const { data: badge } = useBadge(true);
  const reading = useShelf(me.username, 'reading');
  const compose = useComposer();
  const [chosen, setChosen] = useState<Tab | null>(() => {
    try {
      return (sessionStorage.getItem(TAB_KEY) as Tab) || null;
    } catch {
      return null;
    }
  });
  const tab: Tab = chosen ?? (profile.data && profile.data.stats.following === 0 ? 'discover' : 'following');
  const feed = useFeed(tab);

  const setTab = (t: Tab) => {
    setChosen(t);
    try {
      sessionStorage.setItem(TAB_KEY, t);
    } catch {
      /* ignore */
    }
  };

  const refresh = useCallback(
    () =>
      Promise.all([
        queryClient.resetQueries({ queryKey: ['feed', tab] }),
        queryClient.invalidateQueries({ queryKey: ['shelf', me.username] }),
        queryClient.invalidateQueries({ queryKey: ['badge'] }),
      ]),
    [tab, me.username],
  );

  return (
    <>
      <TopBar
        left={
          <>
            <span className="home-brand">
              <Wordmark size={21} />
            </span>
            <span className="home-title">Home</span>
          </>
        }
        actions={
          <>
            <Link to="/activity" className="icon-btn" aria-label={`Activity${badge?.notifications ? `, ${badge.notifications} new` : ''}`}>
              <Bell size={22} strokeWidth={1.9} />
              {!!badge?.notifications && <span className="dot-badge">{badge.notifications > 9 ? '9+' : badge.notifications}</span>}
            </Link>
            <Link to="/messages" className="icon-btn" aria-label={`Messages${badge?.messages ? `, ${badge.messages} unread` : ''}`}>
              <MessageCircle size={22} strokeWidth={1.9} />
              {!!badge?.messages && <span className="dot-badge">{badge.messages > 9 ? '9+' : badge.messages}</span>}
            </Link>
          </>
        }
      />
      <PullToRefresh onRefresh={refresh}>
        {!!reading.data?.length && (
          <div className="home-section">
            <h2 className="t-label home-section-label">Currently reading</h2>
            <ReadingStrip entries={reading.data} editable />
          </div>
        )}
        <div className="home-tabs">
          <Segmented
            label="Feed"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'following', label: 'Following' },
              { value: 'discover', label: 'Discover' },
            ]}
          />
        </div>
        <PostList
          query={feed}
          empty={
            tab === 'following' ? (
              <EmptyState
                icon={<Users size={28} />}
                title="Your feed is quiet"
                action={
                  <div className="row-gap">
                    <Link to="/search" className="btn btn-ink">
                      <Search size={17} /> Find readers
                    </Link>
                    <button className="btn btn-outline" onClick={() => setTab('discover')}>
                      See Discover
                    </button>
                  </div>
                }
              >
                Follow people whose taste you trust and their updates will show up here.
              </EmptyState>
            ) : (
              <EmptyState
                title="Be the first to post"
                action={
                  <button className="btn btn-primary" onClick={() => compose()}>
                    Write a post
                  </button>
                }
              >
                Share what you’re reading — a line that stopped you, a book you can’t stop recommending.
              </EmptyState>
            )
          }
        />
      </PullToRefresh>
    </>
  );
}
