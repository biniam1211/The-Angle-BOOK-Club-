import { Bell, Heart, MessageCircle, UserPlus } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { AppNotification } from '../../shared/types';
import { Avatar } from '../components/Avatar';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { InfiniteSentinel } from '../components/InfiniteSentinel';
import { RowSkeleton } from '../components/Skeletons';
import { TopBar } from '../components/TopBar';
import { FollowButton } from '../components/UserRow';
import { post as apiPost, errorMessage } from '../lib/api';
import { timeAgo } from '../lib/format';
import { queryClient, useNotifications } from '../lib/queries';

function group(items: AppNotification[]) {
  const now = Date.now();
  const out: { label: string; items: AppNotification[] }[] = [];
  for (const n of items) {
    const age = now - new Date(n.createdAt).getTime();
    const label = age < 86_400_000 ? 'Today' : age < 7 * 86_400_000 ? 'This week' : 'Earlier';
    const last = out[out.length - 1];
    if (last?.label === label) last.items.push(n);
    else out.push({ label, items: [n] });
  }
  return out;
}

function Line({ n }: { n: AppNotification }) {
  const who = <strong>{n.actor.name}</strong>;
  const about = n.post?.bookTitle ? (
    <>
      {' '}
      about <em className="serif">{n.post.bookTitle}</em>
    </>
  ) : null;
  if (n.type === 'like') return <>{who} liked your post{about}</>;
  if (n.type === 'comment') return <>{who} commented on your post{about}</>;
  return <>{who} started following you</>;
}

const ICON = {
  like: <Heart size={12} fill="currentColor" strokeWidth={0} />,
  comment: <MessageCircle size={12} fill="currentColor" strokeWidth={0} />,
  follow: <UserPlus size={12} strokeWidth={2.6} />,
};

export default function ActivityPage() {
  const q = useNotifications();
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const unread = items.some((n) => !n.read);

  // Opening the page clears the badge, but keeps the "new" highlight for this visit.
  useEffect(() => {
    if (!unread) return;
    const t = setTimeout(() => {
      apiPost('/notifications/read')
        .then(() => queryClient.setQueryData(['badge'], (b: { notifications: number; messages: number } | undefined) => (b ? { ...b, notifications: 0 } : b)))
        .catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [unread]);

  return (
    <div className="activity">
      <TopBar back title="Activity" />
      {q.isLoading && <RowSkeleton count={6} />}
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />}
      {q.data && items.length === 0 && (
        <EmptyState icon={<Bell size={28} />} title="Nothing yet">
          When people like or comment on your posts, or follow you, you’ll see it here.
        </EmptyState>
      )}
      {group(items).map((g) => (
        <section key={g.label} className="activity-group">
          <h2 className="t-label activity-label">{g.label}</h2>
          {g.items.map((n) => (
            <div key={n.id} className={`notif ${n.read ? '' : 'is-new'}`}>
              <Link to={`/u/${n.actor.username}`} className="notif-avatar" aria-label={n.actor.name}>
                <Avatar user={n.actor} size={44} />
                <span className={`notif-kind is-${n.type}`}>{ICON[n.type]}</span>
              </Link>
              <Link to={n.post ? `/p/${n.post.id}` : `/u/${n.actor.username}`} className="notif-body">
                <p>
                  <Line n={n} /> <span className="faint">{timeAgo(n.createdAt)}</span>
                </p>
                {n.type === 'comment' && n.commentText && <p className="notif-quote clamp-2">“{n.commentText}”</p>}
                {n.type === 'like' && n.post?.text && <p className="notif-snippet muted clamp-2">{n.post.text}</p>}
              </Link>
              {n.type === 'follow' && <FollowButton user={n.actor} following={n.youFollow} />}
            </div>
          ))}
        </section>
      ))}
      {q.data && <InfiniteSentinel onVisible={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()} loading={q.isFetchingNextPage} done={!q.hasNextPage} />}
    </div>
  );
}
