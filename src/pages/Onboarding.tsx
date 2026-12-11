import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Check, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Book, Me, ShelfStatus } from '../../shared/types';
import { GENRES } from '../../shared/types';
import { BookCover } from '../components/BookCover';
import { BookPicker } from '../components/BookPicker';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { UserRow, FollowButton } from '../components/UserRow';
import { errorMessage, patch, put } from '../lib/api';
import { haptic } from '../lib/haptic';
import { queryClient, setMe, useSessionUser, useSuggested, useTrending } from '../lib/queries';
import { RowSkeleton } from '../components/Skeletons';

type Pick = Exclude<ShelfStatus, 'want'>;

export default function Onboarding() {
  const me = useSessionUser();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [genres, setGenres] = useState<string[]>(me.favoriteGenres);
  const [picks, setPicks] = useState<Map<string, { book: Book; status: Pick }>>(new Map());
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const trending = useTrending(null, 60);
  const suggested = useSuggested(step === 2);

  const books = useMemo(() => {
    const all = trending.data ?? [];
    const extra = [...picks.values()].map((p) => p.book).filter((b) => !all.some((a) => a.id === b.id));
    const score = (b: Book) => (b.categories.some((c) => genres.includes(c)) ? 0 : 1);
    return [...extra, ...[...all].sort((a, b) => score(a) - score(b))];
  }, [trending.data, genres, picks]);

  const cycle = (book: Book) => {
    haptic.tap();
    setPicks((prev) => {
      const next = new Map(prev);
      const cur = next.get(book.id)?.status;
      if (!cur) next.set(book.id, { book, status: 'read' });
      else if (cur === 'read') next.set(book.id, { book, status: 'reading' });
      else next.delete(book.id);
      return next;
    });
  };

  const finish = async () => {
    setSaving(true);
    try {
      await Promise.all([...picks.values()].map((p) => put(`/shelves/${p.book.id}`, { status: p.status })));
      const { user } = await patch<{ user: Me }>('/me', { favoriteGenres: genres, onboarded: true });
      haptic.success();
      queryClient.invalidateQueries();
      setMe(queryClient, user);
    } catch (e) {
      toast(errorMessage(e), { tone: 'error' });
      setSaving(false);
    }
  };

  const steps = [
    {
      title: (
        <>
          Hi {me.name.split(' ')[0]}. <em>What do you like to read?</em>
        </>
      ),
      sub: 'Pick a few. We’ll use them to tune what you see first.',
      body: (
        <div className="chips">
          {GENRES.map((g) => (
            <button
              key={g}
              className="chip"
              aria-pressed={genres.includes(g)}
              onClick={() => {
                haptic.tap();
                setGenres((xs) => (xs.includes(g) ? xs.filter((x) => x !== g) : [...xs, g]));
              }}
            >
              {genres.includes(g) && <Check size={15} strokeWidth={2.5} />}
              {g}
            </button>
          ))}
        </div>
      ),
      next: { label: 'Continue', disabled: genres.length === 0, onClick: () => setStep(1) },
    },
    {
      title: (
        <>
          Start your shelves. <em>What have you read?</em>
        </>
      ),
      sub: 'Tap once for read, twice if you’re reading it now.',
      body: (
        <>
          <button className="btn btn-outline btn-block onb-search" onClick={() => setSearching(true)}>
            <Search size={18} /> Search for a book
          </button>
          <div className="onb-grid">
            {trending.isLoading &&
              Array.from({ length: 12 }, (_, i) => <span key={i} className="sk" style={{ aspectRatio: '2/3', borderRadius: 4 }} />)}
            {books.map((b) => {
              const s = picks.get(b.id)?.status;
              return (
                <button key={b.id} className={`onb-book ${s ? 'is-picked' : ''}`} onClick={() => cycle(b)} aria-pressed={!!s} aria-label={`${b.title}${s ? `, marked ${s}` : ''}`}>
                  <BookCover book={b} width={104} className="onb-cover" />
                  <AnimatePresence>
                    {s && (
                      <motion.span
                        key={s}
                        className={`onb-badge is-${s}`}
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.4, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 600, damping: 26 }}
                      >
                        {s === 'read' ? <Check size={14} strokeWidth={3} /> : <BookOpen size={13} strokeWidth={2.5} />}
                        {s === 'read' ? 'Read' : 'Reading'}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
              );
            })}
          </div>
        </>
      ),
      next: {
        label: picks.size ? `Continue with ${picks.size} ${picks.size === 1 ? 'book' : 'books'}` : 'Skip for now',
        disabled: false,
        onClick: () => setStep(2),
      },
    },
    {
      title: (
        <>
          Follow a few readers. <em>Their shelves become your feed.</em>
        </>
      ),
      sub: 'You can always find more people from Search.',
      body: suggested.isLoading ? (
        <RowSkeleton count={4} />
      ) : suggested.data?.length ? (
        <div className="stack-rows">
          {suggested.data.map((u) => (
            <UserRow key={u.id} user={u} sub={u.bio || `@${u.username}`} to={null} trailing={<FollowButton user={u} following={false} />} />
          ))}
        </div>
      ) : (
        <div className="onb-early">
          <p className="serif" style={{ fontSize: 20 }}>
            You’re one of the first readers here.
          </p>
          <p className="muted">Invite a friend or two — book clubs are better with company. You can share your profile link from Settings.</p>
        </div>
      ),
      next: { label: 'Start reading', disabled: saving, onClick: finish },
    },
  ];
  const s = steps[step]!;

  return (
    <div className="onb">
      <div className="onb-top">
        {step > 0 ? (
          <button className="btn btn-ghost btn-sm" onClick={() => setStep(step - 1)}>
            Back
          </button>
        ) : (
          <span />
        )}
        <div className="onb-dots" aria-label={`Step ${step + 1} of 3`}>
          {steps.map((_, i) => (
            <span key={i} className={i <= step ? 'on' : ''} />
          ))}
        </div>
        <span style={{ width: 52 }} />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          className="onb-step"
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          <h1 className="t-title onb-title">{s.title}</h1>
          <p className="muted onb-sub">{s.sub}</p>
          {s.body}
        </motion.div>
      </AnimatePresence>

      <div className="onb-cta">
        <button className="btn btn-primary btn-lg btn-block" disabled={s.next.disabled} onClick={s.next.onClick}>
          {saving && step === 2 ? <span className="spinner" /> : s.next.label}
        </button>
      </div>

      <Sheet open={searching} onClose={() => setSearching(false)} title="Find a book" size="tall">
        <BookPicker
          onPick={(b) => {
            setPicks((prev) => new Map(prev).set(b.id, { book: b, status: 'read' }));
            setSearching(false);
            haptic.success();
          }}
        />
      </Sheet>
    </div>
  );
}
