import { useEffect, useState } from 'react';
import type { Book, ShelfEntry, ShelfStatus } from '../../shared/types';
import { errorMessage } from '../lib/api';
import { haptic } from '../lib/haptic';
import { useRemoveFromShelf, useUpdateShelf } from '../lib/queries';
import { BookCover } from './BookCover';
import { Segmented } from './Segmented';
import { Sheet } from './Sheet';
import { StarInput } from './Stars';
import { useToast } from './Toast';

export const STATUS_LABEL: Record<ShelfStatus, string> = { want: 'Want to read', reading: 'Reading', read: 'Read' };

type Entry = Omit<ShelfEntry, 'book'> | null;

/** Edit where a book sits on your shelves: status, progress, rating, and an optional feed update. */
export function ShelfSheet({ book, entry, open, onClose, initialStatus }: { book: Book; entry: Entry; open: boolean; onClose: () => void; initialStatus?: ShelfStatus }) {
  const update = useUpdateShelf();
  const remove = useRemoveFromShelf();
  const toast = useToast();
  const [status, setStatus] = useState<ShelfStatus>('reading');
  const [progress, setProgress] = useState(0);
  const [rating, setRating] = useState<number | null>(null);
  const [share, setShare] = useState(true);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setStatus(initialStatus ?? entry?.status ?? 'reading');
    setProgress(entry?.progress ?? 0);
    setRating(entry?.rating ?? null);
    setShare(true);
    setNote('');
  }, [open, entry, initialStatus]);

  const pages = book.pageCount ?? 0;
  const statusChanged = status !== entry?.status;
  const canShare = statusChanged && status !== 'want';
  const pct = pages ? Math.round((Math.min(progress, pages) / pages) * 100) : 0;

  const save = () => {
    update.mutate(
      {
        bookId: book.id,
        status,
        progress: status === 'reading' ? progress : undefined,
        rating: status === 'read' ? rating : undefined,
        share: canShare && share,
        note: canShare && share ? note.trim() : undefined,
      },
      {
        onSuccess: (res) => {
          haptic.success();
          onClose();
          const s = res.entry.status;
          toast(
            s === 'read' && entry?.status !== 'read' ? `Finished ${book.title}` : statusChanged ? `Added to ${STATUS_LABEL[s]}` : 'Progress saved',
            { tone: 'success' },
          );
        },
        onError: (e) => toast(errorMessage(e), { tone: 'error' }),
      },
    );
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={entry ? 'Update shelf' : 'Add to shelf'}
      footer={
        <div className="shelf-footer">
          {entry && (
            <button
              className="btn btn-ghost btn-danger"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(book.id, {
                  onSuccess: () => {
                    onClose();
                    toast('Removed from your shelves');
                  },
                  onError: (e) => toast(errorMessage(e), { tone: 'error' }),
                })
              }
            >
              Remove
            </button>
          )}
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={save} disabled={update.isPending}>
            {update.isPending ? <span className="spinner" /> : 'Save'}
          </button>
        </div>
      }
    >
      <div className="shelf-sheet">
        <div className="shelf-sheet-book">
          <BookCover book={book} width={52} />
          <div>
            <p className="serif shelf-sheet-title clamp-2">{book.title}</p>
            <p className="muted t-small">{book.author}</p>
          </div>
        </div>

        <Segmented
          label="Shelf"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'want', label: 'Want to read' },
            { value: 'reading', label: 'Reading' },
            { value: 'read', label: 'Read' },
          ]}
        />

        {status === 'reading' && (
          <div className="shelf-progress">
            <div className="shelf-progress-row">
              <label htmlFor="progress-page" className="t-small muted">
                {pages ? 'You’re on page' : 'Current page'}
              </label>
              <span className="shelf-progress-num">
                <input
                  id="progress-page"
                  className="input"
                  inputMode="numeric"
                  value={progress || ''}
                  placeholder="0"
                  onChange={(e) => {
                    const n = parseInt(e.target.value.replace(/\D/g, '') || '0', 10);
                    setProgress(pages ? Math.min(n, pages) : Math.min(n, 99999));
                  }}
                />
                {pages > 0 && <span className="muted t-small">of {pages}</span>}
              </span>
            </div>
            {pages > 0 && (
              <>
                <input
                  type="range"
                  className="range"
                  min={0}
                  max={pages}
                  value={Math.min(progress, pages)}
                  onChange={(e) => setProgress(parseInt(e.target.value, 10))}
                  aria-label="Reading progress"
                  style={{ ['--pct' as string]: `${pct}%` }}
                />
                <p className="t-tiny faint">{pct === 100 ? 'Reaching the last page marks it as read.' : `${pct}% through`}</p>
              </>
            )}
          </div>
        )}

        {status === 'read' && (
          <div className="shelf-rating">
            <p className="t-small muted">How was it?</p>
            <StarInput value={rating} onChange={setRating} />
          </div>
        )}

        {canShare && (
          <div className="shelf-share">
            <button type="button" className="shelf-share-toggle" onClick={() => setShare((s) => !s)}>
              <span>
                <span className="t-h3" style={{ fontSize: 15 }}>
                  Share to your feed
                </span>
                <span className="t-small muted">{status === 'read' ? 'Let your followers know you finished it' : 'Let your followers know you started it'}</span>
              </span>
              <span className="switch" role="switch" aria-checked={share} aria-label="Share to your feed" />
            </button>
            {share && (
              <textarea
                className="textarea"
                rows={2}
                style={{ minHeight: 0 }}
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={status === 'read' ? 'A line about it (optional)' : 'Why this one? (optional)'}
                aria-label="Add a note"
              />
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
