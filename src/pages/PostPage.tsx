import { ArrowUp, Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { ErrorState } from '../components/EmptyState';
import { PostCard } from '../components/PostCard';
import { FeedSkeleton, RowSkeleton } from '../components/Skeletons';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { errorMessage } from '../lib/api';
import { timeAgo } from '../lib/format';
import { haptic } from '../lib/haptic';
import { useAddComment, useComments, useDeleteComment, usePost, useSessionUser } from '../lib/queries';

export default function PostPage() {
  const { id = '' } = useParams();
  const me = useSessionUser();
  const post = usePost(id);
  const comments = useComments(id);
  const add = useAddComment(id);
  const remove = useDeleteComment(id);
  const toast = useToast();
  const [text, setText] = useState('');
  const ta = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t || add.isPending) return;
    add.mutate(t, {
      onSuccess: () => {
        haptic.tap();
        setText('');
        setTimeout(() => end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 50);
      },
      onError: (err) => toast(errorMessage(err), { tone: 'error' }),
    });
  };

  return (
    <div className="post-page">
      <TopBar back title="Post" />
      {post.isLoading && <FeedSkeleton count={1} />}
      {post.isError && <ErrorState message={errorMessage(post.error)} />}
      {post.data && (
        <>
          <PostCard post={post.data} detail />
          <section className="comments" aria-label="Comments">
            {comments.isLoading && <RowSkeleton count={2} />}
            {comments.data?.length === 0 && <p className="comments-empty muted">No comments yet. Start the conversation.</p>}
            {comments.data?.map((c) => {
              const canDelete = c.author.id === me.id || post.data!.author.id === me.id;
              return (
                <div key={c.id} className="comment">
                  <Link to={`/u/${c.author.username}`} aria-label={c.author.name}>
                    <Avatar user={c.author} size={34} />
                  </Link>
                  <div className="comment-body">
                    <div className="comment-head">
                      <Link to={`/u/${c.author.username}`} className="post-name">
                        {c.author.name}
                      </Link>
                      <span className="faint t-small">{timeAgo(c.createdAt)}</span>
                      {canDelete && (
                        <button
                          className="icon-btn comment-delete"
                          aria-label="Delete comment"
                          onClick={() => remove.mutate(c.id, { onError: (err) => toast(errorMessage(err), { tone: 'error' }) })}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                    <p className="comment-text">{c.text}</p>
                  </div>
                </div>
              );
            })}
            <div ref={end} />
          </section>
          <form className="reply-bar" onSubmit={submit}>
            <Avatar user={me} size={32} />
            <textarea
              ref={ta}
              className="reply-input"
              rows={1}
              value={text}
              maxLength={1000}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={`Reply to ${post.data.author.name.split(' ')[0]}…`}
              aria-label="Write a comment"
            />
            <button className="send-btn" disabled={!text.trim() || add.isPending} aria-label="Send comment">
              {add.isPending ? <span className="spinner" /> : <ArrowUp size={18} strokeWidth={2.5} />}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
