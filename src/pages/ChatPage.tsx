import { ArrowUp, RotateCw } from 'lucide-react';
import { Fragment, type FormEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Message } from '../../shared/types';
import { Avatar } from '../components/Avatar';
import { ErrorState } from '../components/EmptyState';
import { PageSpinner } from '../components/Skeletons';
import { TopBar } from '../components/TopBar';
import { errorMessage, post } from '../lib/api';
import { clockTime, dayLabel } from '../lib/format';
import { haptic } from '../lib/haptic';
import { fetchMessages, type PendingMessage, queryClient, useSessionUser, useThread } from '../lib/queries';

const POLL_MS = 2500;
const GROUP_GAP = 5 * 60_000;

const isLocal = (m: PendingMessage) => !!(m.pending || m.failed);

/** Adds new server messages in time order; unsent local messages stay at the end. */
function merge(current: PendingMessage[], incoming: Message[]): PendingMessage[] {
  const ids = new Set(current.map((m) => m.id));
  const fresh = incoming.filter((m) => !ids.has(m.id));
  if (!fresh.length) return current;
  const confirmed = [...current.filter((m) => !isLocal(m)), ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return [...confirmed, ...current.filter(isLocal)];
}

export default function ChatPage() {
  const { id = '' } = useParams();
  const me = useSessionUser();
  const thread = useThread(id);
  const [msgs, setMsgs] = useState<PendingMessage[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const msgsRef = useRef<PendingMessage[] | null>(null);
  msgsRef.current = msgs;
  const tmp = useRef(0);

  const markRead = useCallback(() => {
    post(`/threads/${id}/read`)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['badge'] });
        queryClient.invalidateQueries({ queryKey: ['threads'] });
      })
      .catch(() => {});
  }, [id]);

  const scrollToEnd = (smooth = true) =>
    requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }));

  // Initial load
  useEffect(() => {
    let alive = true;
    setMsgs(null);
    fetchMessages(id)
      .then((m) => {
        if (!alive) return;
        setMsgs(m);
        markRead();
      })
      .catch((e) => alive && setLoadError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [id, markRead]);

  useLayoutEffect(() => {
    if (msgs && msgs.length) scrollToEnd(false);
    // only on first render of the list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs === null]);

  // Poll for new messages while the conversation is open and visible.
  useEffect(() => {
    const tick = async () => {
      const cur = msgsRef.current;
      if (!cur || document.hidden) return;
      const last = [...cur].reverse().find((m) => !m.pending && !m.failed);
      try {
        const incoming = await fetchMessages(id, last?.createdAt);
        if (incoming.length) {
          const nearBottom = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 160;
          setMsgs((m) => (m ? merge(m, incoming) : m));
          if (incoming.some((m) => m.userId !== me.id)) {
            markRead();
            if (nearBottom) scrollToEnd();
          }
        }
      } catch {
        /* transient; next tick retries */
      }
    };
    const t = setInterval(tick, POLL_MS);
    const onVis = () => !document.hidden && tick();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [id, me.id, markRead]);

  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text]);

  const deliver = async (local: PendingMessage) => {
    try {
      const saved = await post<Message>(`/threads/${id}/messages`, { text: local.text });
      setMsgs((m) => (m ? merge(m.filter((x) => x.id !== local.id), [saved]) : m));
      queryClient.invalidateQueries({ queryKey: ['threads'] });
    } catch {
      setMsgs((m) => m?.map((x) => (x.id === local.id ? { ...x, pending: false, failed: true } : x)) ?? m);
    }
  };

  const send = (e?: FormEvent) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t) return;
    haptic.tap();
    const local: PendingMessage = { id: `tmp-${++tmp.current}`, threadId: id, userId: me.id, text: t, createdAt: new Date().toISOString(), pending: true };
    setMsgs((m) => [...(m ?? []), local]);
    setText('');
    scrollToEnd();
    deliver(local);
  };

  const retry = (m: PendingMessage) => {
    setMsgs((xs) => xs?.map((x) => (x.id === m.id ? { ...x, pending: true, failed: false } : x)) ?? xs);
    deliver({ ...m, pending: true, failed: false });
  };

  const other = thread.data?.other;

  return (
    <div className="chat">
      <TopBar
        back
        fallback="/messages"
        title={
          other ? (
            <Link to={`/u/${other.username}`} className="chat-title">
              <Avatar user={other} size={28} />
              <span className="ellipsis">{other.name}</span>
            </Link>
          ) : null
        }
      />
      {(thread.isError || loadError) && <ErrorState message={loadError ?? errorMessage(thread.error)} />}
      {!msgs && !loadError && <PageSpinner />}
      {msgs && (
        <div className="chat-list" ref={list} aria-live="polite">
          {msgs.length === 0 && other && (
            <div className="chat-intro">
              <Avatar user={other} size={72} />
              <p className="t-h2">{other.name}</p>
              <p className="muted t-small">Say hello — maybe ask what they’re reading.</p>
            </div>
          )}
          {msgs.map((m, i) => {
            const prev = msgs[i - 1];
            const next = msgs[i + 1];
            const mine = m.userId === me.id;
            const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
            const joinPrev = !!prev && !newDay && prev.userId === m.userId && +new Date(m.createdAt) - +new Date(prev.createdAt) < GROUP_GAP;
            const joinNext = !!next && next.userId === m.userId && +new Date(next.createdAt) - +new Date(m.createdAt) < GROUP_GAP && new Date(next.createdAt).toDateString() === new Date(m.createdAt).toDateString();
            return (
              <Fragment key={m.id}>
                {newDay && <div className="chat-day">{dayLabel(m.createdAt)}</div>}
                <div className={`bubble-row ${mine ? 'is-mine' : ''} ${joinPrev ? 'join-prev' : ''} ${joinNext ? 'join-next' : ''}`}>
                  <div className={`bubble ${m.pending ? 'is-pending' : ''} ${m.failed ? 'is-failed' : ''}`} title={clockTime(m.createdAt)}>
                    {m.text}
                  </div>
                  {!joinNext && !m.failed && <span className="bubble-time">{m.pending ? 'Sending…' : clockTime(m.createdAt)}</span>}
                  {m.failed && (
                    <button className="bubble-retry" onClick={() => retry(m)}>
                      <RotateCw size={13} /> Not sent · Tap to retry
                    </button>
                  )}
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
      <form className="reply-bar chat-bar" onSubmit={send}>
        <textarea
          ref={ta}
          className="reply-input"
          rows={1}
          value={text}
          maxLength={4000}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Message"
          aria-label="Message"
          disabled={!msgs}
        />
        <button className="send-btn" disabled={!text.trim()} aria-label="Send">
          <ArrowUp size={18} strokeWidth={2.5} />
        </button>
      </form>
    </div>
  );
}
