import { BookOpen, X } from 'lucide-react';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Book } from '../../shared/types';
import { errorMessage } from '../lib/api';
import { haptic } from '../lib/haptic';
import { useCreatePost, useMe } from '../lib/queries';
import { Avatar } from './Avatar';
import { BookCover } from './BookCover';
import { BookPicker } from './BookPicker';
import { Sheet } from './Sheet';
import { useToast } from './Toast';

type OpenComposer = (opts?: { book?: Book | null }) => void;
const ComposerContext = createContext<OpenComposer>(() => {});
export const useComposer = () => useContext(ComposerContext);

const MAX = 2000;
const DRAFT_KEY = 'angle.draft';

export function ComposerProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [book, setBook] = useState<Book | null>(null);
  const openComposer = useCallback<OpenComposer>((opts) => {
    setBook(opts?.book ?? null);
    setOpen(true);
  }, []);
  return (
    <ComposerContext.Provider value={openComposer}>
      {children}
      <ComposerSheet open={open} initialBook={book} onClose={() => setOpen(false)} />
    </ComposerContext.Provider>
  );
}

function ComposerSheet({ open, initialBook, onClose }: { open: boolean; initialBook: Book | null; onClose: () => void }) {
  const { data: me } = useMe();
  const create = useCreatePost();
  const toast = useToast();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [book, setBook] = useState<Book | null>(null);
  const [picking, setPicking] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setBook(initialBook);
    setPicking(false);
    try {
      setText(sessionStorage.getItem(DRAFT_KEY) ?? '');
    } catch {
      setText('');
    }
  }, [open, initialBook]);

  useEffect(() => {
    try {
      if (open) sessionStorage.setItem(DRAFT_KEY, text);
    } catch {
      /* ignore */
    }
  }, [text, open]);

  // Grow the textarea with its content.
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, [text, open, picking]);

  if (!me) return null;
  const trimmed = text.trim();
  const remaining = MAX - text.length;

  const submit = () => {
    if (!trimmed || create.isPending) return;
    create.mutate(
      { text: trimmed, bookId: book?.id ?? null },
      {
        onSuccess: (p) => {
          haptic.success();
          try {
            sessionStorage.removeItem(DRAFT_KEY);
          } catch {
            /* ignore */
          }
          setText('');
          onClose();
          toast('Posted', { tone: 'success', action: { label: 'View', onClick: () => navigate(`/p/${p.id}`) } });
        },
        onError: (e) => toast(errorMessage(e), { tone: 'error' }),
      },
    );
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={picking ? 'Attach a book' : 'New post'}
      size="tall"
      footer={
        picking ? (
          <button className="btn btn-ghost btn-block" onClick={() => setPicking(false)}>
            Back to post
          </button>
        ) : (
          <div className="composer-footer">
            <button className="btn btn-soft btn-sm" onClick={() => setPicking(true)}>
              <BookOpen size={16} />
              {book ? 'Change book' : 'Add a book'}
            </button>
            <span className={`composer-count ${remaining < 100 ? 'is-warn' : ''}`} aria-live="polite">
              {remaining < 200 ? remaining : ''}
            </span>
            <button className="btn btn-primary btn-sm" onClick={submit} disabled={!trimmed || remaining < 0 || create.isPending}>
              {create.isPending ? <span className="spinner" /> : 'Post'}
            </button>
          </div>
        )
      }
    >
      {picking ? (
        <BookPicker
          onPick={(b) => {
            setBook(b);
            setPicking(false);
            setTimeout(() => ta.current?.focus(), 50);
          }}
        />
      ) : (
        <div className="composer">
          <Avatar user={me} size={40} />
          <div className="composer-main">
            <textarea
              ref={ta}
              className="composer-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && submit()}
              placeholder={book ? `What do you think of ${book.title}?` : 'What are you reading? What stayed with you?'}
              aria-label="Post text"
              maxLength={MAX + 200}
              rows={3}
              data-autofocus
            />
            {book && (
              <div className="composer-book">
                <BookCover book={book} width={44} />
                <div className="composer-book-meta">
                  <span className="serif clamp-2">{book.title}</span>
                  <span className="muted t-small ellipsis">{book.author}</span>
                </div>
                <button className="icon-btn" onClick={() => setBook(null)} aria-label="Remove book">
                  <X size={18} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
