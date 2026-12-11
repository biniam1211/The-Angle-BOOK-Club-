import { MessageCircle, PenSquare } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { Sheet } from '../components/Sheet';
import { RowSkeleton } from '../components/Skeletons';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { UserRow } from '../components/UserRow';
import { errorMessage } from '../lib/api';
import { timeAgo } from '../lib/format';
import { useOpenThread, usePeopleSearch, useSessionUser, useThreads } from '../lib/queries';
import { useDebounced } from '../lib/useDebounced';

export default function MessagesPage() {
  const threads = useThreads();
  const [composing, setComposing] = useState(false);
  const visible = threads.data?.filter((t) => t.lastMessage) ?? [];

  return (
    <div className="messages">
      <TopBar
        back
        title="Messages"
        actions={
          <button className="icon-btn" onClick={() => setComposing(true)} aria-label="New message">
            <PenSquare size={21} />
          </button>
        }
      />
      {threads.isLoading && <RowSkeleton />}
      {threads.isError && <ErrorState message={errorMessage(threads.error)} onRetry={() => threads.refetch()} />}
      {threads.data && visible.length === 0 && (
        <EmptyState
          icon={<MessageCircle size={28} />}
          title="No conversations yet"
          action={
            <button className="btn btn-ink" onClick={() => setComposing(true)}>
              Start one
            </button>
          }
        >
          Talk books one-on-one with people you follow.
        </EmptyState>
      )}
      <div className="thread-list">
        {visible.map((t) => (
          <Link key={t.id} to={`/messages/${t.id}`} className={`thread ${t.unread ? 'is-unread' : ''}`}>
            <Avatar user={t.other} size={52} />
            <span className="thread-text">
              <span className="thread-top">
                <span className="thread-name ellipsis">{t.other.name}</span>
                <span className="thread-time">{t.lastMessage ? timeAgo(t.lastMessage.createdAt) : ''}</span>
              </span>
              <span className="thread-preview ellipsis">
                {t.lastMessage?.fromMe && 'You: '}
                {t.lastMessage?.text}
              </span>
            </span>
            {t.unread > 0 && <span className="thread-dot" aria-label={`${t.unread} unread`} />}
          </Link>
        ))}
      </div>
      <NewMessageSheet open={composing} onClose={() => setComposing(false)} />
    </div>
  );
}

function NewMessageSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useSessionUser();
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim(), 250);
  const people = usePeopleSearch(dq);
  const openThread = useOpenThread();
  const navigate = useNavigate();
  const toast = useToast();
  const results = people.data?.filter((u) => u.id !== me.id) ?? [];
  return (
    <Sheet open={open} onClose={onClose} title="New message" size="tall">
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or @username" data-autofocus aria-label="Search people" autoComplete="off" />
      <div className="stack-rows" style={{ marginTop: 8 }}>
        {dq && results.length === 0 && !people.isFetching && <p className="muted t-small" style={{ padding: '12px 4px' }}>No readers match “{dq}”.</p>}
        {results.map((u) => (
          <button
            key={u.id}
            className="row-button"
            disabled={openThread.isPending}
            onClick={() =>
              openThread.mutate(u.id, {
                onSuccess: (t) => {
                  onClose();
                  navigate(`/messages/${t.id}`);
                },
                onError: (e) => toast(errorMessage(e), { tone: 'error' }),
              })
            }
          >
            <UserRow user={u} to={null} />
          </button>
        ))}
      </div>
    </Sheet>
  );
}
