import { ChevronRight, LogOut, Moon, Share, Sun, SunMoon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Segmented } from '../components/Segmented';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { queryClient, signOut, useSessionUser } from '../lib/queries';
import { setThemePref, type ThemePref, useThemePref } from '../lib/theme';

export default function SettingsPage() {
  const me = useSessionUser();
  const theme = useThemePref();
  const toast = useToast();

  const invite = async () => {
    const url = `${location.origin}/u/${me.username}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ url, title: 'Join me on The Angle', text: 'I’m keeping my reading on The Angle. Come follow along.' });
      else {
        await navigator.clipboard.writeText(url);
        toast('Invite link copied', { tone: 'success' });
      }
    } catch {
      /* cancelled */
    }
  };

  return (
    <div className="settings">
      <TopBar back title="Settings" fallback={`/u/${me.username}`} />
      <section className="settings-group">
        <h2 className="t-label">Appearance</h2>
        <div className="settings-card">
          <div className="settings-row">
            <span className="settings-row-label">
              {theme === 'dark' ? <Moon size={18} /> : theme === 'light' ? <Sun size={18} /> : <SunMoon size={18} />} Theme
            </span>
          </div>
          <div style={{ padding: '0 14px 14px' }}>
            <Segmented<ThemePref>
              label="Theme"
              value={theme}
              onChange={setThemePref}
              options={[
                { value: 'system', label: 'System' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </div>
        </div>
      </section>

      <section className="settings-group">
        <h2 className="t-label">Account</h2>
        <div className="settings-card">
          <Link to={`/u/${me.username}`} className="settings-row">
            <span className="settings-row-label">Profile</span>
            <span className="muted t-small">@{me.username}</span>
            <ChevronRight size={18} className="faint" />
          </Link>
          <div className="settings-row">
            <span className="settings-row-label">Email</span>
            <span className="muted t-small ellipsis">{me.email}</span>
          </div>
          <button className="settings-row" onClick={invite}>
            <span className="settings-row-label">
              <Share size={18} /> Invite friends
            </span>
            <ChevronRight size={18} className="faint" />
          </button>
        </div>
      </section>

      <section className="settings-group">
        <div className="settings-card">
          <button className="settings-row is-danger" onClick={() => signOut(queryClient)}>
            <span className="settings-row-label">
              <LogOut size={18} /> Sign out
            </span>
          </button>
        </div>
      </section>
      <p className="settings-foot faint t-tiny">The Angle · Book Club · v1.0</p>
    </div>
  );
}
