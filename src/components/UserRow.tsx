import { Link } from 'react-router-dom';
import type { UserSummary } from '../../shared/types';
import { errorMessage } from '../lib/api';
import { haptic } from '../lib/haptic';
import { useFollow, useMe } from '../lib/queries';
import { Avatar } from './Avatar';
import { useToast } from './Toast';
import { useState, type ReactNode } from 'react';

export function FollowButton({ user, following, size = 'sm', onChange }: { user: UserSummary; following: boolean; size?: 'sm' | 'md'; onChange?: (v: boolean) => void }) {
  const follow = useFollow();
  const toast = useToast();
  const [state, setState] = useState(following);
  const { data: me } = useMe();
  if (me?.id === user.id) return null;
  const toggle = () => {
    const next = !state;
    haptic.tap();
    setState(next);
    onChange?.(next);
    follow.mutate(
      { user, follow: next },
      { onError: (e) => { setState(!next); onChange?.(!next); toast(errorMessage(e), { tone: 'error' }); } },
    );
  };
  return (
    <button className={`btn ${size === 'sm' ? 'btn-sm' : ''} ${state ? 'btn-outline' : 'btn-ink'}`} onClick={toggle} aria-pressed={state}>
      {state ? 'Following' : 'Follow'}
    </button>
  );
}

export function UserRow({ user, sub, trailing, to }: { user: UserSummary; sub?: ReactNode; trailing?: ReactNode; to?: string | null }) {
  const inner = (
    <>
      <Avatar user={user} size={44} />
      <span className="row-text">
        <span className="row-title ellipsis">{user.name}</span>
        <span className="row-sub ellipsis">{sub ?? `@${user.username}`}</span>
      </span>
    </>
  );
  return (
    <div className="row">
      {to === null ? (
        <span className="row-link">{inner}</span>
      ) : (
        <Link to={to ?? `/u/${user.username}`} className="row-link">
          {inner}
        </Link>
      )}
      {trailing}
    </div>
  );
}
