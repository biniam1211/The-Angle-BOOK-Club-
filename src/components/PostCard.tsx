import { motion } from 'motion/react';
import { BookmarkPlus, CircleCheck, Heart, Link2, MessageCircle, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { memo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Post } from '../../shared/types';
import { errorMessage } from '../lib/api';
import { compact, timeAgo } from '../lib/format';
import { haptic } from '../lib/haptic';
import { useDeletePost, useEditPost, useLike, useMe } from '../lib/queries';
import { Avatar } from './Avatar';
import { BookCover } from './BookCover';
import { Action, ActionList, Sheet } from './Sheet';
import { Stars } from './Stars';
import { useToast } from './Toast';

function KindLine({ post }: { post: Post }) {
  if (post.kind === 'post' || !post.book) return null;
  const finished = post.kind === 'finished';
  return (
    <div className={`post-kind ${finished ? 'is-finished' : 'is-started'}`}>
      {finished ? <CircleCheck size={15} strokeWidth={2.2} /> : <BookmarkPlus size={15} strokeWidth={2.2} />}
      <span>{finished ? 'Finished reading' : 'Started reading'}</span>
      {finished && post.rating ? <Stars value={post.rating} size={13} /> : null}
    </div>
  );
}

export const PostCard = memo(function PostCard({ post, detail = false }: { post: Post; detail?: boolean }) {
  const { data: me } = useMe();
  const like = useLike();
  const navigate = useNavigate();
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const mine = me?.id === post.author.id;
  const href = `/p/${post.id}`;

  const onLike = () => {
    if (!me) return navigate('/welcome');
    haptic.tap();
    like.mutate(post);
  };

  const copyLink = async () => {
    const url = `${location.origin}${href}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ url, title: post.book?.title ?? 'The Angle' });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied', { tone: 'success' });
      }
    } catch {
      /* share cancelled */
    }
  };

  // Whole card opens the post, except interactive children.
  const openPost = (e: React.MouseEvent) => {
    if (detail) return;
    const el = e.target as HTMLElement;
    if (el.closest('a,button') || window.getSelection()?.toString()) return;
    navigate(href);
  };

  return (
    <article className={`post ${detail ? 'is-detail' : ''}`} onClick={openPost}>
      <div className="post-gutter">
        <Link to={`/u/${post.author.username}`} aria-label={post.author.name}>
          <Avatar user={post.author} size={detail ? 44 : 40} />
        </Link>
      </div>
      <div className="post-main">
        <header className="post-head">
          <Link to={`/u/${post.author.username}`} className="post-name ellipsis">
            {post.author.name}
          </Link>
          <span className="post-handle ellipsis">@{post.author.username}</span>
          <span className="post-dot" aria-hidden="true">
            ·
          </span>
          <Link to={href} className="post-time">
            <time dateTime={post.createdAt}>{timeAgo(post.createdAt)}</time>
          </Link>
          <button className="icon-btn post-more" aria-label="More" onClick={() => setMenu(true)}>
            <MoreHorizontal size={18} />
          </button>
        </header>

        <KindLine post={post} />
        {post.text && <p className={`post-text ${detail ? 'is-large' : ''}`}>{post.text}</p>}

        {post.book && (
          <Link to={`/b/${post.book.id}`} className="post-book">
            <BookCover book={post.book} width={detail ? 64 : 52} />
            <span className="post-book-meta">
              <span className="post-book-title serif clamp-2">{post.book.title}</span>
              <span className="post-book-author ellipsis">{post.book.author}</span>
            </span>
          </Link>
        )}

        <footer className="post-actions">
          <button className={`post-action like ${post.liked ? 'is-on' : ''}`} onClick={onLike} aria-pressed={post.liked} aria-label={post.liked ? 'Unlike' : 'Like'}>
            <motion.span key={String(post.liked)} initial={post.liked ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 14 }}>
              <Heart size={19} strokeWidth={1.9} fill={post.liked ? 'currentColor' : 'none'} />
            </motion.span>
            {post.likeCount > 0 && <span>{compact(post.likeCount)}</span>}
          </button>
          <Link to={href} className="post-action" aria-label={`${post.commentCount} comments`}>
            <MessageCircle size={19} strokeWidth={1.9} />
            {post.commentCount > 0 && <span>{compact(post.commentCount)}</span>}
          </Link>
          <button className="post-action" onClick={copyLink} aria-label="Share">
            <Link2 size={19} strokeWidth={1.9} />
          </button>
        </footer>
      </div>

      <PostMenu post={post} mine={mine} open={menu} onClose={() => setMenu(false)} onEdit={() => setEditing(true)} onCopy={copyLink} />
      {editing && <EditPostSheet post={post} onClose={() => setEditing(false)} />}
    </article>
  );
});

function PostMenu({ post, mine, open, onClose, onEdit, onCopy }: { post: Post; mine: boolean; open: boolean; onClose: () => void; onEdit: () => void; onCopy: () => void }) {
  const del = useDeletePost();
  const toast = useToast();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet open={open} onClose={() => { setConfirm(false); onClose(); }}>
      {confirm ? (
        <div className="confirm">
          <h3 className="t-h2">Delete this post?</h3>
          <p className="muted">Comments and likes on it will be removed too. This can’t be undone.</p>
          <div className="confirm-actions">
            <button className="btn btn-outline" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              disabled={del.isPending}
              onClick={() =>
                del.mutate(post, {
                  onSuccess: () => {
                    onClose();
                    toast('Post deleted');
                    if (location.pathname === `/p/${post.id}`) navigate(-1);
                  },
                  onError: (e) => toast(errorMessage(e), { tone: 'error' }),
                })
              }
            >
              {del.isPending ? <span className="spinner" /> : 'Delete'}
            </button>
          </div>
        </div>
      ) : (
        <ActionList>
          <Action icon={<Link2 size={20} />} onClick={() => { onClose(); onCopy(); }}>
            Share link
          </Action>
          {mine && (
            <>
              <Action icon={<Pencil size={20} />} onClick={() => { onClose(); onEdit(); }}>
                Edit post
              </Action>
              <Action icon={<Trash2 size={20} />} danger onClick={() => setConfirm(true)}>
                Delete post
              </Action>
            </>
          )}
        </ActionList>
      )}
    </Sheet>
  );
}

function EditPostSheet({ post, onClose }: { post: Post; onClose: () => void }) {
  const [text, setText] = useState(post.text);
  const edit = useEditPost();
  const toast = useToast();
  return (
    <Sheet
      open
      onClose={onClose}
      title="Edit post"
      footer={
        <button
          className="btn btn-primary btn-block"
          disabled={!text.trim() || text.trim() === post.text || edit.isPending}
          onClick={() =>
            edit.mutate(
              { id: post.id, text: text.trim() },
              { onSuccess: () => { toast('Post updated', { tone: 'success' }); onClose(); }, onError: (e) => toast(errorMessage(e), { tone: 'error' }) },
            )
          }
        >
          {edit.isPending ? <span className="spinner" /> : 'Save'}
        </button>
      }
    >
      <textarea className="textarea composer-text" data-autofocus value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} rows={6} aria-label="Post text" />
    </Sheet>
  );
}
