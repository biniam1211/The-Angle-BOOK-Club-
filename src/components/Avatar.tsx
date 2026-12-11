import type { UserSummary } from '../../shared/types';
import { initials, swatch } from '../lib/format';

export function Avatar({ user, size = 40, ring = false }: { user: Pick<UserSummary, 'name' | 'username' | 'avatarUrl'>; size?: number; ring?: boolean }) {
  const [fg, bg] = swatch(user.username);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  return (
    <span className={`avatar${ring ? ' avatar-ring' : ''}`} style={style} aria-hidden="true">
      {user.avatarUrl ? (
        <img src={user.avatarUrl} alt="" width={size} height={size} loading="lazy" decoding="async" />
      ) : (
        <span className="avatar-mono" style={{ color: fg, background: bg }}>
          {initials(user.name)}
        </span>
      )}
    </span>
  );
}
