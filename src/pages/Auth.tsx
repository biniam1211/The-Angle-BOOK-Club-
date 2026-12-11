import { Eye, EyeOff } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { Me } from '../../shared/types';
import { LogoMark } from '../components/Logo';
import { TopBar } from '../components/TopBar';
import { ApiError, post } from '../lib/api';
import { haptic } from '../lib/haptic';
import { queryClient, setMe } from '../lib/queries';

function AuthLayout({ title, sub, children, footer }: { title: string; sub: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="auth">
      <TopBar back fallback="/welcome" />
      <div className="auth-body">
        <span className="auth-mark">
          <LogoMark size={36} />
        </span>
        <h1 className="t-title">{title}</h1>
        <p className="muted auth-sub">{sub}</p>
        {children}
        <p className="auth-footer muted">{footer}</p>
      </div>
    </div>
  );
}

function PasswordInput({ id, value, onChange, autoComplete, invalid }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; invalid?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="input-wrap">
      <input
        id={id}
        className="input"
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={invalid}
        required
      />
      <button type="button" className="icon-btn input-action" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

function useAuthSubmit() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  const run = async (path: string, body: unknown) => {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const { user } = await post<{ user: Me }>(path, body);
      haptic.success();
      setMe(queryClient, user);
      const next = params.get('next');
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/', { replace: true });
    } catch (e) {
      haptic.warn();
      if (e instanceof ApiError) {
        setFields(e.fields);
        if (!Object.keys(e.fields).length) setError(e.message);
      } else setError('Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, error, fields };
}

export function SignIn() {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const { run, busy, error, fields } = useAuthSubmit();
  const [params] = useSearchParams();
  const next = params.get('next');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run('/auth/login', { login, password });
  };

  return (
    <AuthLayout
      title="Welcome back"
      sub="Sign in to pick up where you left off."
      footer={
        <>
          New here? <Link to={`/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Email or username</span>
          <input className="input" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" required aria-invalid={!!fields.login} />
          {fields.login && <span className="field-error">{fields.login}</span>}
        </label>
        <div className="field">
          <label htmlFor="pw">
            <span className="t-small" style={{ fontWeight: 600, color: 'var(--ink-2)' }}>
              Password
            </span>
          </label>
          <PasswordInput id="pw" value={password} onChange={setPassword} autoComplete="current-password" invalid={!!fields.password} />
          {fields.password && <span className="field-error">{fields.password}</span>}
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy || !login || !password}>
          {busy ? <span className="spinner" /> : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  );
}

const suggestUsername = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);

export function SignUp() {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [touchedUsername, setTouchedUsername] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { run, busy, error, fields } = useAuthSubmit();
  const handle = touchedUsername ? username : suggestUsername(name);
  const [params] = useSearchParams();
  const next = params.get('next');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run('/auth/register', { name, username: handle, email, password });
  };

  return (
    <AuthLayout
      title="Join The Angle"
      sub="It takes a minute. Bring your reading history with you as you go."
      footer={
        <>
          Already a member? <Link to={`/signin${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Sign in</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Your name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required aria-invalid={!!fields.name} />
          {fields.name && <span className="field-error">{fields.name}</span>}
        </label>
        <label className="field">
          <span>Username</span>
          <div className="input-wrap">
            <span className="input-icon" style={{ fontWeight: 600 }}>
              @
            </span>
            <input
              className="input has-icon"
              value={handle}
              onChange={(e) => {
                setTouchedUsername(true);
                setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20));
              }}
              autoComplete="username"
              autoCapitalize="none"
              required
              aria-invalid={!!fields.username}
            />
          </div>
          {fields.username ? <span className="field-error">{fields.username}</span> : <span className="field-hint">Letters, numbers and underscores.</span>}
        </label>
        <label className="field">
          <span>Email</span>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="none" required aria-invalid={!!fields.email} />
          {fields.email && <span className="field-error">{fields.email}</span>}
        </label>
        <div className="field">
          <label htmlFor="pw-new">
            <span className="t-small" style={{ fontWeight: 600, color: 'var(--ink-2)' }}>
              Password
            </span>
          </label>
          <PasswordInput id="pw-new" value={password} onChange={setPassword} autoComplete="new-password" invalid={!!fields.password} />
          {fields.password ? <span className="field-error">{fields.password}</span> : <span className="field-hint">At least 8 characters.</span>}
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy || !name || !handle || !email || password.length < 8}>
          {busy ? <span className="spinner" /> : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  );
}
