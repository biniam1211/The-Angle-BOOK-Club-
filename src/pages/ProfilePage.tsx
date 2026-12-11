import { Camera, MessageCircle, PenLine, Settings, Share } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Me } from '../../shared/types';
import { GENRES } from '../../shared/types';
import { Avatar } from '../components/Avatar';
import { BookCover } from '../components/BookCover';
import { useComposer } from '../components/Composer';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { PostList } from '../components/PostList';
import { ReadingStrip } from '../components/ReadingStrip';
import { Segmented } from '../components/Segmented';
import { Sheet } from '../components/Sheet';
import { PageSpinner } from '../components/Skeletons';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { FollowButton } from '../components/UserRow';
import { ApiError, del, errorMessage, patch, put } from '../lib/api';
import { compact } from '../lib/format';
import { squareImage } from '../lib/image';
import { queryClient, setMe, useOpenThread, useProfile, useSessionUser, useShelf, useUserPosts } from '../lib/queries';

export default function ProfilePage() {
  const { username = '' } = useParams();
  const me = useSessionUser();
  const profile = useProfile(username);
  const posts = useUserPosts(username);
  const reading = useShelf(username, 'reading');
  const read = useShelf(username, 'read');
  const compose = useComposer();
  const openThread = useOpenThread();
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState<'posts' | 'shelves'>('posts');
  const [editing, setEditing] = useState(false);

  if (profile.isLoading) return (<><TopBar back /><PageSpinner /></>);
  if (profile.isError || !profile.data)
    return (
      <>
        <TopBar back />
        <ErrorState message={profile.error instanceof ApiError && profile.error.status === 404 ? 'This reader doesn’t exist, or changed their username.' : errorMessage(profile.error)} />
      </>
    );
  const p = profile.data;
  const share = async () => {
    const url = `${location.origin}/u/${p.username}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ url, title: `${p.name} on The Angle` });
      else {
        await navigator.clipboard.writeText(url);
        toast('Profile link copied', { tone: 'success' });
      }
    } catch {
      /* cancelled */
    }
  };

  return (
    <div className="profile">
      <TopBar
        back={!p.isMe}
        title={<span className="ellipsis">{p.name}</span>}
        showTitleOnScroll
        actions={
          <>
            <button className="icon-btn" onClick={share} aria-label="Share profile">
              <Share size={20} />
            </button>
            {p.isMe && (
              <Link to="/settings" className="icon-btn" aria-label="Settings">
                <Settings size={21} />
              </Link>
            )}
          </>
        }
      />
      <section className="profile-head">
        <Avatar user={p} size={84} />
        <h1 className="t-title profile-name">{p.name}</h1>
        <p className="muted">
          @{p.username}
          {p.followsYou && <span className="follows-you">Follows you</span>}
        </p>
        {p.bio && <p className="profile-bio">{p.bio}</p>}
        <div className="profile-stats">
          <Link to={`/u/${p.username}/library`}>
            <strong>{compact(p.stats.read)}</strong>
            <span>read</span>
          </Link>
          <Link to={`/u/${p.username}/followers`}>
            <strong>{compact(p.stats.followers)}</strong>
            <span>{p.stats.followers === 1 ? 'follower' : 'followers'}</span>
          </Link>
          <Link to={`/u/${p.username}/following`}>
            <strong>{compact(p.stats.following)}</strong>
            <span>following</span>
          </Link>
        </div>
        <div className="profile-actions">
          {p.isMe ? (
            <>
              <button className="btn btn-outline" onClick={() => setEditing(true)}>
                Edit profile
              </button>
              <button className="btn btn-outline" onClick={() => compose()}>
                <PenLine size={16} /> Post
              </button>
            </>
          ) : (
            <>
              <FollowButton key={String(p.isFollowing)} user={p} following={p.isFollowing} size="md" />
              <button
                className="btn btn-outline"
                disabled={openThread.isPending}
                onClick={() => openThread.mutate(p.id, { onSuccess: (t) => navigate(`/messages/${t.id}`), onError: (e) => toast(errorMessage(e), { tone: 'error' }) })}
              >
                <MessageCircle size={16} /> Message
              </button>
            </>
          )}
        </div>
        {p.stats.readThisYear > 0 && (
          <p className="profile-year t-small">
            <strong>{p.stats.readThisYear}</strong> {p.stats.readThisYear === 1 ? 'book' : 'books'} finished in {new Date().getFullYear()}
          </p>
        )}
      </section>

      {!!reading.data?.length && (
        <section className="profile-section">
          <h2 className="t-label home-section-label">Currently reading</h2>
          <ReadingStrip entries={reading.data} editable={p.isMe} />
        </section>
      )}

      <div className="profile-tabs">
        <Segmented
          label="Profile sections"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'posts', label: `Posts${p.stats.posts ? ` ${p.stats.posts}` : ''}` },
            { value: 'shelves', label: 'Recently read' },
          ]}
        />
      </div>

      {tab === 'posts' ? (
        <PostList
          query={posts}
          empty={
            <EmptyState title={p.isMe ? 'You haven’t posted yet' : 'No posts yet'}>
              {p.isMe ? 'Share a thought about what you’re reading.' : `When ${p.name.split(' ')[0]} posts, it’ll show up here.`}
            </EmptyState>
          }
        />
      ) : read.data?.length ? (
        <>
          <div className="cover-grid">
            {read.data.slice(0, 12).map((e) => (
              <Link key={e.book.id} to={`/b/${e.book.id}`} className="cover-grid-item">
                <BookCover book={e.book} width={140} className="fluid" />
                <span className="cover-grid-title t-small clamp-2">{e.book.title}</span>
              </Link>
            ))}
          </div>
          <div className="center-pad">
            <Link to={`/u/${p.username}/library`} className="btn btn-outline">
              See full library
            </Link>
          </div>
        </>
      ) : (
        <EmptyState title="No finished books yet" />
      )}

      {p.isMe && <EditProfileSheet open={editing} me={me} onClose={() => setEditing(false)} />}
    </div>
  );
}

function EditProfileSheet({ open, me, onClose }: { open: boolean; me: Me; onClose: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(me.name);
  const [username, setUsername] = useState(me.username);
  const [bio, setBio] = useState(me.bio);
  const [genres, setGenres] = useState(me.favoriteGenres);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});

  const apply = (user: Me) => {
    setMe(queryClient, user);
    queryClient.invalidateQueries({ queryKey: ['profile'] });
    queryClient.invalidateQueries({ queryKey: ['userPosts'] });
    queryClient.invalidateQueries({ queryKey: ['feed'] });
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setUploading(true);
    try {
      const dataUrl = await squareImage(f, 320);
      const { user } = await put<{ user: Me }>('/me/avatar', { dataUrl });
      apply(user);
      toast('Photo updated', { tone: 'success' });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'That image couldn’t be used', { tone: 'error' });
    } finally {
      setUploading(false);
      if (file.current) file.current.value = '';
    }
  };

  const save = async () => {
    setBusy(true);
    setFields({});
    try {
      const { user } = await patch<{ user: Me }>('/me', { name, username, bio, favoriteGenres: genres });
      apply(user);
      toast('Profile saved', { tone: 'success' });
      onClose();
      if (user.username !== me.username) navigate(`/u/${user.username}`, { replace: true });
    } catch (e) {
      if (e instanceof ApiError) setFields(e.fields);
      toast(errorMessage(e), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Edit profile"
      size="tall"
      footer={
        <button className="btn btn-primary btn-block" onClick={save} disabled={busy || !name.trim() || username.length < 3}>
          {busy ? <span className="spinner" /> : 'Save'}
        </button>
      }
    >
      <div className="edit-profile">
        <div className="edit-avatar">
          <button className="edit-avatar-btn" onClick={() => file.current?.click()} aria-label="Change photo" disabled={uploading}>
            <Avatar user={me} size={84} />
            <span className="edit-avatar-cam">{uploading ? <span className="spinner" /> : <Camera size={16} />}</span>
          </button>
          {me.avatarUrl && (
            <button
              className="link-btn t-small"
              onClick={async () => {
                const { user } = await del<{ user: Me }>('/me/avatar');
                apply(user);
              }}
            >
              Remove photo
            </button>
          )}
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <label className="field">
          <span>Name</span>
          <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          {fields.name && <span className="field-error">{fields.name}</span>}
        </label>
        <label className="field">
          <span>Username</span>
          <div className="input-wrap">
            <span className="input-icon" style={{ fontWeight: 600 }}>
              @
            </span>
            <input className="input has-icon" value={username} autoCapitalize="none" onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20))} />
          </div>
          {fields.username && <span className="field-error">{fields.username}</span>}
        </label>
        <label className="field">
          <span>Bio</span>
          <textarea className="textarea" rows={3} style={{ minHeight: 0 }} value={bio} maxLength={280} onChange={(e) => setBio(e.target.value)} placeholder="What do you love to read?" />
          <span className="field-hint">{280 - bio.length} characters left</span>
        </label>
        <div className="field">
          <span>Favorite genres</span>
          <div className="chips">
            {GENRES.map((g) => (
              <button key={g} type="button" className="chip" aria-pressed={genres.includes(g)} onClick={() => setGenres((xs) => (xs.includes(g) ? xs.filter((x) => x !== g) : [...xs, g]))}>
                {g}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
