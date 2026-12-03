import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PlanArt from '../components/PlanArt.jsx';
import { supabase, authConfigured } from '../lib/supabase.js';
import { getAccount, checkoutPlan, redeemCouponCode, sendWelcome, PLAN_NAME, PLAN_TIER } from '../lib/account.js';
import { PLAN_INR, PLAN_DAYS, fmtINR } from '../data/pricing.js';
import { VERSIONS } from '../data/versions.js';
import { EditorMock } from '../components/landing/Mock.jsx';
import './auth.css';
import './dash.css';

/* ------------------------------------------------------------------ */
/* URL state                                                           */
/* ------------------------------------------------------------------ */
const AUTH_VIEWS = ['signin', 'signup', 'verify', 'forgot', 'reset'];
const params = () => new URLSearchParams(location.search);
const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') && !n.includes('\\') ? n : null);
const nextParam = () => safeNext(params().get('next'));

/** Where auth emails / Google send the user back to (keeps ?next=). */
function returnUrl(view = 'dashboard') {
  const u = new URL('/account.html', location.origin);
  u.searchParams.set('view', view);
  const next = nextParam();
  if (next) u.searchParams.set('next', next);
  const buy = params().get('buy');
  if (buy) u.searchParams.set('buy', buy);
  return u.toString();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function passwordProblem(pw) {
  if (pw.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number.';
  return null;
}
function strength(pw) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s);
}
const STRENGTH = ['Too weak', 'Weak', 'Fair', 'Strong', 'Excellent'];

function friendly(error) {
  const m = String(error?.message || error || '');
  if (/invalid login credentials/i.test(m)) return 'Incorrect email or password.';
  if (/email not confirmed/i.test(m)) return 'Please verify your email first — check your inbox for the link.';
  if (/already registered|already exists/i.test(m)) return 'An account with this email already exists. Sign in instead.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a minute and try again.';
  if (/failed to fetch|network/i.test(m)) return 'Can’t reach the server. Check your connection and try again.';
  return m || 'Something went wrong. Please try again.';
}

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */
const I = {
  eye: <path d="M1.8 8S4.2 3.5 8 3.5 14.2 8 14.2 8 11.8 12.5 8 12.5 1.8 8 1.8 8Z M8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />,
  eyeOff: <path d="M2.5 2.5l11 11M6.6 6.7A2 2 0 0 0 9.3 9.4M4.4 4.6C2.8 5.8 1.8 8 1.8 8s2.4 4.5 6.2 4.5c1.2 0 2.3-.4 3.2-1M7 3.6c.3 0 .7-.1 1-.1 3.8 0 6.2 4.5 6.2 4.5s-.5 1-1.5 2.1" />,
  check: <path d="M3.5 8.4 6.6 11.4 12.5 5" />,
  arrow: <path d="M3 8h10M9 4l4 4-4 4" />,
  bell: <path d="M4 11.5V7.3a4 4 0 0 1 8 0v4.2l1.2 1.3H2.8L4 11.5ZM6.5 14.2a1.6 1.6 0 0 0 3 0" />,
  card: <path d="M2 4.5h12v8H2zM2 7h12M4.5 10.5h2.5" />,
  user: <path d="M8 8a2.8 2.8 0 1 0 0-5.6A2.8 2.8 0 0 0 8 8Zm-5 6c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" />,
  bolt: <path d="M9 1.8 3.5 9h4L7 14.2 12.5 7h-4L9 1.8Z" />,
  out: <path d="M6 2.5H3.5v11H6M10.5 5l3 3-3 3M13.5 8H6.5" />,
  mail: <path d="M2 3.8h12v8.4H2zM2.3 4.2 8 8.6l5.7-4.4" />,
  lock: <path d="M3.5 7h9v6.5h-9zM5.5 7V5a2.5 2.5 0 0 1 5 0v2" />,
  grid: <path d="M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z" />,
  crown: <path d="M2.5 5l3 3 2.5-4.5L10.5 8l3-3-1.2 7.5H3.7L2.5 5Z" />,
  receipt: <path d="M3.5 1.8h9v12.4l-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1V1.8ZM5.8 5h4.4M5.8 7.8h4.4M5.8 10.5h2.6" />,
  gear: <path d="M8 10.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4ZM8 1.5v1.8M8 12.7v1.8M1.5 8h1.8M12.7 8h1.8M3.4 3.4l1.3 1.3M11.3 11.3l1.3 1.3M3.4 12.6l1.3-1.3M11.3 4.7l1.3-1.3" />,
  home: <path d="M2.5 7.2 8 2.5l5.5 4.7v6.3h-3.8V9.8H6.3v3.7H2.5V7.2Z" />,
  film: <path d="M2 3h12v10H2zM5 3v10M11 3v10M2 6h3M2 10h3M11 6h3M11 10h3" />,
  search: <path d="M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM10.7 10.7 14 14" />,
  chev: <path d="M6 3.5 10.5 8 6 12.5" />,
  collapse: <path d="M8.5 4 4.5 8l4 4M12.5 4l-4 4 4 4" />,
  updown: <path d="M5 6l3-3 3 3M5 10l3 3 3-3" />,
  menu: <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />,
  key: <path d="M10 9.5a3.5 3.5 0 1 0-3.3-2.3L2 12v2h2.5v-1.5H6V11h1.5l1.3-1.6c.4.1.8.1 1.2.1ZM11 5h.01" />,
  refresh: <path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.6h-2.6" />,
  spark: <path d="M8 1.8 9.4 6.6 14.2 8 9.4 9.4 8 14.2 6.6 9.4 1.8 8 6.6 6.6Z" />,
  shield: <path d="M8 1.8 13 3.8v4c0 3.2-2.2 5.4-5 6.4-2.8-1-5-3.2-5-6.4v-4L8 1.8Z" />,
  x: <path d="M4 4l8 8M12 4l-8 8" />,
};
const Svg = ({ d, size = 16 }) => (
  <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
const Google = () => (
  <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
    <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
    <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33Z" />
    <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
  </svg>
);

/* ------------------------------------------------------------------ */
/* Form bits                                                           */
/* ------------------------------------------------------------------ */
function Field({ label, error, type = 'text', value, onChange, hint, right, ...rest }) {
  const [show, setShow] = useState(false);
  const isPw = type === 'password';
  return (
    <label className={`acc-field ${error ? 'has-error' : ''}`}>
      <span className="acc-field__top">
        <span>{label}</span>
        {right}
      </span>
      <span className="acc-field__box">
        <input type={isPw && show ? 'text' : type} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} {...rest} />
        {isPw && (
          <button type="button" className="acc-field__eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
            <Svg d={show ? I.eyeOff : I.eye} />
          </button>
        )}
      </span>
      {error ? <span className="acc-field__err">{error}</span> : hint ? <span className="acc-field__hint">{hint}</span> : null}
    </label>
  );
}

function Notice({ msg }) {
  if (!msg) return null;
  return (
    <p className={`acc-notice acc-notice--${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>
      {msg.text}
      {msg.action && (
        <button type="button" onClick={msg.action.run}>
          {msg.action.label}
        </button>
      )}
    </p>
  );
}

function GoogleButton({ label = 'Continue with Google' }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  return (
    <>
      <button
        type="button"
        className="acc-google"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          const { error } = await supabase().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: returnUrl('dashboard') } });
          if (error) {
            setErr(friendly(error));
            setBusy(false);
          }
        }}
      >
        <Google />
        {busy ? 'Redirecting to Google…' : label}
      </button>
      {err && <Notice msg={{ kind: 'error', text: err }} />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Auth views                                                          */
/* ------------------------------------------------------------------ */
function SignIn({ go }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const resend = async () => {
    const { error } = await supabase().auth.resend({ type: 'signup', email, options: { emailRedirectTo: returnUrl('dashboard') } });
    setMsg(error ? { kind: 'error', text: friendly(error) } : { kind: 'ok', text: `Verification link sent to ${email}.` });
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!EMAIL_RE.test(email.trim())) er.email = 'Enter a valid email address.';
    if (!password) er.password = 'Enter your password.';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    setMsg(null);
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      const unconfirmed = /email not confirmed/i.test(error.message);
      setMsg({ kind: 'error', text: friendly(error), action: unconfirmed ? { label: 'Resend link', run: resend } : null });
    }
  };

  return (
    <form className="acc-form" onSubmit={submit} noValidate>
      <header className="acc-form__head">
        <h1>Log In to FLARE EDIT</h1>
        <p>Welcome back — enter your details to open your studio.</p>
      </header>
      <GoogleButton />
      <div className="acc-or">
        <span>Or</span>
      </div>
      <Field label="Email" type="email" value={email} onChange={setEmail} error={errors.email} autoComplete="email" placeholder="you@example.com" autoFocus />
      <Field
        label="Password"
        type="password"
        value={password}
        onChange={setPassword}
        error={errors.password}
        autoComplete="current-password"
        placeholder="Your password"
        right={
          <button type="button" className="acc-link" onClick={() => go('forgot')}>
            Forgot password?
          </button>
        }
      />
      <Notice msg={msg} />
      <button className="acc-submit" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
        <Svg d={I.arrow} />
      </button>
      <p className="acc-switch">
        New to FLARE EDIT?{' '}
        <button type="button" className="acc-link" onClick={() => go('signup')}>
          Create an account
        </button>
      </p>
    </form>
  );
}

function SignUp({ go, setPendingEmail }) {
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' });
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const st = strength(f.password);

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    const name = f.name.trim().replace(/\s+/g, ' ');
    if (name.length < 2) er.name = 'Enter your full name.';
    else if (name.length > 80) er.name = 'Use 80 characters or fewer.';
    if (!EMAIL_RE.test(f.email.trim())) er.email = 'Enter a valid email address.';
    const pp = passwordProblem(f.password);
    if (pp) er.password = pp;
    if (!f.confirm) er.confirm = 'Confirm your password.';
    else if (f.confirm !== f.password) er.confirm = 'Passwords don’t match.';
    if (!agree) er.agree = 'Please accept the terms to continue.';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    setMsg(null);
    const email = f.email.trim().toLowerCase();
    const { data, error } = await supabase().auth.signUp({
      email,
      password: f.password,
      options: { data: { full_name: name }, emailRedirectTo: returnUrl('dashboard') },
    });
    setBusy(false);
    if (error) return setMsg({ kind: 'error', text: friendly(error) });
    // With email confirmation on, an existing address comes back with no identities.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return setMsg({ kind: 'error', text: 'An account with this email already exists.', action: { label: 'Sign in', run: () => go('signin') } });
    }
    if (!data.session) {
      setPendingEmail(email);
      go('verify');
    }
  };

  return (
    <form className="acc-form" onSubmit={submit} noValidate>
      <header className="acc-form__head">
        <h1>Create Your Account</h1>
        <p>Enter your details to start editing — free forever, upgrades just ₹3.</p>
      </header>
      <GoogleButton label="Sign up with Google" />
      <div className="acc-or">
        <span>Or</span>
      </div>
      <Field label="Full name" value={f.name} onChange={set('name')} error={errors.name} autoComplete="name" placeholder="Your full name" maxLength={80} autoFocus />
      <Field label="Email" type="email" value={f.email} onChange={set('email')} error={errors.email} autoComplete="email" placeholder="you@example.com" />
      <Field label="Password" type="password" value={f.password} onChange={set('password')} error={errors.password} autoComplete="new-password" placeholder="At least 8 characters" />
      {f.password && (
        <div className={`acc-meter acc-meter--${st}`} aria-live="polite">
          <span>
            <i />
            <i />
            <i />
            <i />
          </span>
          {STRENGTH[st]}
        </div>
      )}
      <Field label="Confirm password" type="password" value={f.confirm} onChange={set('confirm')} error={errors.confirm} autoComplete="new-password" placeholder="Repeat your password" />
      <label className={`acc-check ${errors.agree ? 'has-error' : ''}`}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span className="acc-check__box">
          <Svg d={I.check} size={12} />
        </span>
        <span>I agree to the FLAMESONE Terms of Service and Privacy Policy.</span>
      </label>
      {errors.agree && <span className="acc-field__err">{errors.agree}</span>}
      <Notice msg={msg} />
      <button className="acc-submit" disabled={busy}>
        {busy ? 'Creating account…' : 'Create account'}
        <Svg d={I.arrow} />
      </button>
      <p className="acc-switch">
        Already have an account?{' '}
        <button type="button" className="acc-link" onClick={() => go('signin')}>
          Sign in
        </button>
      </p>
    </form>
  );
}

function Verify({ go, email }) {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="acc-form acc-form--center">
      <span className="acc-badge-icon">
        <Svg d={I.mail} size={26} />
      </span>
      <header className="acc-form__head">
        <h1>Verify your email</h1>
        <p>
          We sent a verification link to <b>{email || 'your inbox'}</b>. Open it to activate your account — you’ll land straight in your dashboard.
        </p>
      </header>
      <Notice msg={msg} />
      {email && (
        <button
          type="button"
          className="acc-ghost"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const { error } = await supabase().auth.resend({ type: 'signup', email, options: { emailRedirectTo: returnUrl('dashboard') } });
            setBusy(false);
            setMsg(error ? { kind: 'error', text: friendly(error) } : { kind: 'ok', text: 'A new link is on its way. Check spam if you don’t see it.' });
          }}
        >
          {busy ? 'Sending…' : 'Resend verification email'}
        </button>
      )}
      <p className="acc-switch">
        Verified already?{' '}
        <button type="button" className="acc-link" onClick={() => go('signin')}>
          Sign in
        </button>
      </p>
    </div>
  );
}

function Forgot({ go }) {
  const [email, setEmail] = useState('');
  const [err, setErr] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) return setErr('Enter a valid email address.');
    setErr(null);
    setBusy(true);
    const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: returnUrl('reset') });
    setBusy(false);
    setMsg(error ? { kind: 'error', text: friendly(error) } : { kind: 'ok', text: `If an account exists for ${email.trim()}, a reset link is on its way.` });
  };
  return (
    <form className="acc-form" onSubmit={submit} noValidate>
      <header className="acc-form__head">
        <h1>Reset your password</h1>
        <p>Enter your account email and we’ll send you a secure reset link.</p>
      </header>
      <Field label="Email" type="email" value={email} onChange={setEmail} error={err} autoComplete="email" placeholder="you@example.com" autoFocus />
      <Notice msg={msg} />
      <button className="acc-submit" disabled={busy}>
        {busy ? 'Sending…' : 'Send reset link'}
        <Svg d={I.arrow} />
      </button>
      <p className="acc-switch">
        <button type="button" className="acc-link" onClick={() => go('signin')}>
          ← Back to sign in
        </button>
      </p>
    </form>
  );
}

function Reset({ go, session }) {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!session)
    return (
      <div className="acc-form acc-form--center">
        <header className="acc-form__head">
          <h1>Link expired</h1>
          <p>This password reset link is invalid or has expired. Request a new one.</p>
        </header>
        <button type="button" className="acc-submit" onClick={() => go('forgot')}>
          Send a new link
          <Svg d={I.arrow} />
        </button>
      </div>
    );
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    const pp = passwordProblem(pw);
    if (pp) er.pw = pp;
    if (confirm !== pw) er.confirm = 'Passwords don’t match.';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const { error } = await supabase().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setMsg({ kind: 'error', text: friendly(error) });
    setMsg({ kind: 'ok', text: 'Password updated. Taking you to your dashboard…' });
    setTimeout(() => go('dashboard'), 900);
  };
  return (
    <form className="acc-form" onSubmit={submit} noValidate>
      <header className="acc-form__head">
        <h1>Choose a new password</h1>
        <p>For {session.user.email}</p>
      </header>
      <Field label="New password" type="password" value={pw} onChange={setPw} error={errors.pw} autoComplete="new-password" placeholder="At least 8 characters" autoFocus />
      <Field label="Confirm new password" type="password" value={confirm} onChange={setConfirm} error={errors.confirm} autoComplete="new-password" placeholder="Repeat your password" />
      <Notice msg={msg} />
      <button className="acc-submit" disabled={busy}>
        {busy ? 'Saving…' : 'Update password'}
        <Svg d={I.arrow} />
      </button>
    </form>
  );
}

/* Promo bento for the auth pages (photos: Unsplash License — see public/auth & public/landing CREDITS.txt). */
const CURSOR = 'M2 1.5 13 6.6 7.8 8 5.9 13.4Z';
// Portraits graded with different looks (Unsplash License — public/auth/CREDITS.txt).
const AVATARS = [
  { src: '/auth/avatar-1.jpg', f: 'none', look: 'Natural' },
  { src: '/auth/avatar-2.jpg', f: 'sepia(0.35) saturate(1.3) hue-rotate(-10deg)', look: 'Warm Film' },
  { src: '/auth/avatar-3.jpg', f: 'saturate(1.35) contrast(1.08)', look: 'Vivid' },
  { src: '/auth/avatar-4.jpg', f: 'grayscale(1) contrast(1.2)', look: 'Noir' },
  { src: '/auth/avatar-5.jpg', f: 'saturate(1.2) hue-rotate(8deg) contrast(1.05)', look: 'Cinematic Teal' },
];

function Cursor({ className, label }) {
  return (
    <span className={`acc-cursor ${className}`} aria-hidden="true">
      <svg viewBox="0 0 15 15" width="16" height="16">
        <path d={CURSOR} fill="currentColor" />
      </svg>
      <b>{label}</b>
    </span>
  );
}

/** Scales the full-size editor mock-up (designed at 1000px) to the stage width. */
function useFitScale(base = 1000) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => el.style.setProperty('--s', (e.contentRect.width / base).toFixed(4)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [base]);
  return ref;
}

function AuthPromo() {
  const stage = useFitScale();
  return (
    <aside className="acc-auth__brand acc-bento">
      <section className="acc-tile acc-tile--hero">
        <a className="acc-wordmark" href="/">
          <b>FLAMESONE</b>
          <i>|</i>
          <span>FLARE EDIT</span>
        </a>
        <h2>
          Ready to Create Your
          <br />
          <span>Next Cinematic Story?</span>
        </h2>
        <p>Cut, colour-grade and export studio-quality videos right in your browser. It’s as easy as dragging a clip.</p>
        <div className="acc-stage" ref={stage}>
          <div className="acc-stage__tilt">
            <EditorMock />
          </div>
        </div>
        <Cursor className="acc-cursor--a" label="Trim" />
        <Cursor className="acc-cursor--b" label="Colour grade" />
        <Cursor className="acc-cursor--c" label="FLARE AI" />
      </section>

      <section className="acc-tile acc-tile--looks">
        <span className="acc-looks__bg" style={{ backgroundImage: 'url(/auth/studio-neon-set.jpg)' }} aria-hidden="true" />
        <h3>
          Create Faster
          <br />
          <span>Than Ever</span>
        </h3>
        <p>Pro looks, LUTs, titles and transitions — applied in a single click.</p>
        <div className="acc-looks" aria-label="Look presets">
          {AVATARS.map((a) => (
            <span key={a.src} style={{ backgroundImage: `url(${a.src})`, filter: a.f }} data-look={a.look} />
          ))}
          <em>+12</em>
        </div>
        <div className="acc-applied" aria-hidden="true">
          <i className="acc-applied__dot" />
          <span>
            <b>Look applied</b>
            <small>Cinematic Teal · 80%</small>
          </span>
          <span className="acc-applied__check">✓</span>
        </div>
      </section>

      <section className="acc-tile acc-tile--flow">
        <h3>
          Your Whole Workflow
          <br />
          <span>In One Studio</span>
        </h3>
        <p>Plan, edit and export every project from one place.</p>
        <div className="acc-chips" aria-hidden="true">
          <span>4K export</span>
          <span>Auto captions</span>
          <span>LUTs</span>
        </div>
        <div className="acc-minis">
          <div className="acc-mini">
            <div className="acc-mini__head">
              <span className="acc-mini__logo">F</span>
              <span>
                <b>Travel Reel</b>
                <small>4K export</small>
              </span>
            </div>
            <div className="acc-mini__strip" aria-hidden="true">
              {['/landing/player-frame.jpg', '/auth/studio-neon-set.jpg', '/landing/filmstrip.jpg', '/landing/filmmaker.jpg'].map((s) => (
                <i key={s} style={{ backgroundImage: `url(${s})` }} />
              ))}
            </div>
            <div className="acc-mini__bar">
              <span>Exporting</span>
              <span>75%</span>
            </div>
            <i className="acc-mini__progress">
              <b />
            </i>
            <div className="acc-mini__foot">
              <span className="acc-mini__thumbs">
                {AVATARS.slice(0, 3).map((a) => (
                  <i key={a.src} style={{ backgroundImage: `url(${a.src})` }} />
                ))}
              </span>
              <small>5 clips</small>
            </div>
          </div>
          <div className="acc-mini">
            <div className="acc-mini__head">
              <span className="acc-mini__logo acc-mini__logo--teal">✦</span>
              <span>
                <b>Edit Checklist</b>
                <small>Brand promo</small>
              </span>
            </div>
            <ul>
              <li className="is-done">Trim the clips</li>
              <li className="is-done">Grade the colour</li>
              <li className="is-next">Add captions with AI</li>
            </ul>
            <div className="acc-mini__foot">
              <span className="acc-mini__thumbs">
                {AVATARS.slice(3).map((a) => (
                  <i key={a.src} style={{ backgroundImage: `url(${a.src})` }} />
                ))}
              </span>
              <small>3 tasks</small>
            </div>
          </div>
        </div>
      </section>
    </aside>
  );
}

function AuthShell({ children }) {
  return (
    <div className="acc-auth">
      <AuthPromo />
      <main className="acc-auth__main">
        <a className="acc-wordmark acc-wordmark--mobile" href="/">
          <b>FLAMESONE</b>
          <i>|</i>
          <span>FLARE EDIT</span>
        </a>
        <div className="acc-card">{children}</div>
        <p className="acc-foot">
          <Svg d={I.lock} size={13} /> Secured by Supabase Auth · Payments by Razorpay
        </p>
      </main>
    </div>
  );
}


/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */
const PLANS = VERSIONS.map((v) => ({ id: v.id, name: PLAN_NAME[v.id], tier: PLAN_TIER[v.id], inr: PLAN_INR[v.id], edition: v.edition, desc: v.desc, features: v.features }));

const TABS = [
  ['overview', 'Overview', I.grid],
  ['subscription', 'Subscription', I.crown],
  ['payments', 'Payments', I.receipt],
  ['notifications', 'Notifications', I.bell],
  ['settings', 'Settings', I.gear],
];
const PLAN_ICON = { lionz: I.film, plus: I.spark, pro: I.bolt, ultra: I.crown };
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayKey = (d) => new Date(d).toDateString();
function lastDays(n) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (n - 1 - i));
    return d;
  });
}

function StatusPill({ status }) {
  const label = { paid: 'Paid', failed: 'Failed', created: 'Pending', refunded: 'Refunded' }[status] || status;
  return <span className={`acc-status acc-status--${status}`}>{label}</span>;
}

export function Dashboard({ session, demo }) {
  const [acc, setAcc] = useState(null);
  const [payments, setPayments] = useState([]);
  const [notes, setNotes] = useState([]);
  const [reads, setReads] = useState(() => new Set());
  const [loadErr, setLoadErr] = useState(null);
  const [busy, setBusy] = useState(null); // plan id | 'coupon' | 'name' | 'pw'
  const [flash, setFlash] = useState(null);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(false);
  const [code, setCode] = useState('');
  const [codePlan, setCodePlan] = useState('ultra');
  const autoBuy = useRef(false);
  const sb = supabase();
  const uid = session.user.id;

  const load = useCallback(async () => {
    if (demo) {
      setAcc(demo.acc);
      setName(demo.acc.full_name || '');
      setPayments(demo.payments);
      setNotes(demo.notes);
      setReads(new Set(demo.reads));
      return demo.acc;
    }
    try {
      const [a, p, n, r] = await Promise.all([
        getAccount(),
        sb.from('payments').select('id,plan_id,amount_paise,currency,status,razorpay_payment_id,receipt_no,method,failure_reason,created_at,paid_at').order('created_at', { ascending: false }).limit(50),
        sb.from('notifications').select('id,user_id,kind,title,body,link,created_at').order('created_at', { ascending: false }).limit(30),
        sb.from('notification_reads').select('notification_id'),
      ]);
      if (!a) throw new Error('Your profile is still being created. Refresh in a moment.');
      setAcc(a);
      setName(a.full_name || '');
      setPayments(p.data || []);
      setNotes(n.data || []);
      setReads(new Set((r.data || []).map((x) => x.notification_id)));
      setLoadErr(null);
      return a;
    } catch (e) {
      setLoadErr(friendly(e));
      return null;
    }
  }, [sb, demo]);

  const buy = useCallback(
    async (planId) => {
      setBusy(planId);
      setFlash(null);
      try {
        const r = await checkoutPlan(planId);
        await load();
        setFlash({ kind: 'ok', text: `${PLAN_NAME[planId]} is active${r.expiresAt ? ` until ${fmtDate(r.expiresAt)}` : ''}. A receipt is on its way to your inbox.` });
      } catch (e) {
        if (!e.cancelled) setFlash({ kind: 'error', text: e.message });
        await load();
      } finally {
        setBusy(null);
      }
    },
    [load],
  );

  useEffect(() => {
    load().then((a) => {
      // Arrived from a plan card on the website (?buy=pro) → open checkout once.
      const want = params().get('buy');
      if (a && want && !autoBuy.current && PLAN_INR[want] > 0 && PLAN_TIER[want] >= a.tier) {
        autoBuy.current = true;
        const u = new URL(location.href);
        u.searchParams.delete('buy');
        history.replaceState(null, '', u);
        buy(want);
      }
    });
    if (session.user.email_confirmed_at && !demo) sendWelcome();
  }, [load, buy, session.user.email_confirmed_at, demo]);

  const unread = notes.filter((n) => !reads.has(n.id));
  const markRead = async (ids) => {
    const fresh = ids.filter((id) => !reads.has(id));
    if (!fresh.length) return;
    setReads((s) => new Set([...s, ...fresh]));
    await sb.from('notification_reads').upsert(fresh.map((id) => ({ user_id: uid, notification_id: id })), { onConflict: 'user_id,notification_id', ignoreDuplicates: true });
  };

  const saveName = async () => {
    const v = name.trim().replace(/\s+/g, ' ');
    if (v.length < 2 || v.length > 80) return setFlash({ kind: 'error', text: 'Enter a name between 2 and 80 characters.' });
    setBusy('name');
    const { error } = await sb.from('profiles').update({ full_name: v }).eq('id', uid);
    setBusy(null);
    if (error) return setFlash({ kind: 'error', text: friendly(error) });
    setEditing(false);
    setAcc((a) => ({ ...a, full_name: v }));
    setFlash({ kind: 'ok', text: 'Name updated.' });
  };

  const toggleUpdates = async () => {
    const v = !acc.email_updates;
    setAcc((a) => ({ ...a, email_updates: v }));
    const { error } = await sb.from('profiles').update({ email_updates: v }).eq('id', uid);
    if (error) {
      setAcc((a) => ({ ...a, email_updates: !v }));
      setFlash({ kind: 'error', text: friendly(error) });
    }
  };

  const changePassword = async () => {
    setBusy('pw');
    const { error } = await sb.auth.resetPasswordForEmail(acc.email, { redirectTo: `${location.origin}/account.html?view=reset` });
    setBusy(null);
    setFlash(error ? { kind: 'error', text: friendly(error) } : { kind: 'ok', text: `We sent a secure password-change link to ${acc.email}.` });
  };

  const applyCode = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy('coupon');
    setFlash(null);
    try {
      const r = await redeemCouponCode(codePlan, code.trim());
      setCode('');
      await load();
      setFlash({ kind: 'ok', text: `${PLAN_NAME[codePlan]} unlocked with your code${r.expiresAt ? ` — valid until ${fmtDate(r.expiresAt)}` : ''}.` });
    } catch (err) {
      setFlash({ kind: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const signOut = async () => {
    await sb.auth.signOut();
    location.href = '/';
  };

  const validity = useMemo(() => {
    if (!acc?.plan_expires_at || acc.expired) return null;
    const ms = new Date(acc.plan_expires_at) - Date.now();
    const days = Math.max(0, Math.ceil(ms / 864e5));
    return { days, pct: Math.max(4, Math.min(100, (ms / (PLAN_DAYS * 864e5)) * 100)) };
  }, [acc]);

  const [tab, setTabState] = useState(() => {
    const h = location.hash.slice(1);
    return TABS.some((t) => t[0] === h) ? h : 'overview';
  });
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState('');
  const [seg, setSeg] = useState('all');
  const setTab = useCallback((t) => {
    setTabState(t);
    setMenu(false);
    history.replaceState(null, '', `${location.pathname}${location.search}#${t}`);
    window.scrollTo({ top: 0 });
  }, []);
  useEffect(() => {
    const onHash = () => {
      const h = location.hash.slice(1);
      if (TABS.some((t) => t[0] === h)) setTabState(h);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 901px)');
    const close = () => mq.matches && setMenu(false);
    mq.addEventListener('change', close);
    return () => mq.removeEventListener('change', close);
  }, []);

  if (!acc)
    return (
      <div className="acc-dash acc-dash--loading">
        {loadErr ? (
          <div className="acc-card acc-card--msg">
            <h1>We couldn’t load your account</h1>
            <p>{loadErr}</p>
            <button className="acc-submit" onClick={load}>
              Try again
            </button>
          </div>
        ) : (
          <span className="acc-spinner" aria-label="Loading your account" />
        )}
      </div>
    );

  /* ---------- derived data ---------- */
  const displayName = acc.full_name || (acc.email || '').split('@')[0];
  const first = (acc.full_name || acc.email || '').split(/[\s@]/)[0];
  const initial = (first[0] || '?').toUpperCase();
  const current = PLANS.find((p) => p.id === acc.plan_id) || PLANS[0];
  const paid = current.inr > 0;
  const verified = !!session.user.email_confirmed_at;
  const now = Date.now();
  const end = paid && acc.plan_expires_at ? new Date(acc.plan_expires_at).getTime() : null;
  const start = end ? (acc.plan_started_at ? new Date(acc.plan_started_at).getTime() : end - PLAN_DAYS * 864e5) : null;
  const span = end && start ? Math.max(864e5, end - start) : PLAN_DAYS * 864e5;
  const usedPct = end ? Math.max(0, Math.min(100, ((now - start) / span) * 100)) : 0;
  const leftMs = end ? Math.max(0, end - now) : 0;
  const leftLabel = end ? `${Math.floor(leftMs / 864e5)}d ${Math.floor((leftMs % 864e5) / 36e5)}h` : '∞';
  const paidRows = payments.filter((p) => p.status === 'paid');
  const totalPaid = paidRows.reduce((s, p) => s + (p.amount_paise || 0), 0) / 100;
  const providers = (session.user.app_metadata?.providers || [session.user.app_metadata?.provider || 'email']).map((p) => (p === 'google' ? 'Google' : 'Email & password')).join(' · ');
  const q = query.trim().toLowerCase();
  const payList = q ? payments.filter((p) => [PLAN_NAME[p.plan_id], p.status, p.receipt_no, p.method, p.razorpay_payment_id].join(' ').toLowerCase().includes(q)) : payments;
  const noteList = q ? notes.filter((n) => [n.title, n.body, n.kind].join(' ').toLowerCase().includes(q)) : notes;
  const nextPlan = PLANS.find((p) => p.tier > current.tier && p.inr > 0);
  const upsell = PLANS[PLANS.length - 1];
  const planState = (p) => (p.id === current.id ? 'current' : p.tier < current.tier || p.inr === 0 ? 'included' : 'upgrade');

  const days7 = lastDays(7);
  const dayCount = (d, src) => src.filter((x) => dayKey(x.paid_at || x.created_at) === dayKey(d)).length;
  const actSrc = seg === 'payments' ? payments : seg === 'updates' ? notes : [...payments, ...notes];
  const act = days7.map((d) => dayCount(d, actSrc));
  const actMax = Math.max(1, ...act);
  const notes10 = lastDays(10).map((d) => dayCount(d, notes));
  const notesMax = Math.max(1, ...notes10);
  const months = Array.from({ length: 8 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (7 - i));
    return paidRows.filter((p) => {
      const t = new Date(p.paid_at || p.created_at);
      return t.getMonth() === d.getMonth() && t.getFullYear() === d.getFullYear();
    }).reduce((s, p) => s + p.amount_paise, 0);
  });
  const monthMax = Math.max(1, ...months);

  const recent = [
    ...payments.map((p) => ({
      id: `p${p.id}`,
      at: p.paid_at || p.created_at,
      icon: I.receipt,
      tone: p.status === 'paid' ? 'ok' : p.status === 'failed' ? 'bad' : 'mid',
      text: `${PLAN_NAME[p.plan_id]} · ₹${(p.amount_paise / 100).toLocaleString('en-IN')} — ${{ paid: 'payment received', failed: 'payment failed', created: 'checkout started', refunded: 'refunded' }[p.status] || p.status}`,
      go: 'payments',
    })),
    ...notes.map((n) => ({ id: `n${n.id}`, at: n.created_at, icon: n.kind === 'feature' ? I.spark : I.bell, tone: reads.has(n.id) ? '' : 'new', text: n.title, go: 'notifications' })),
  ]
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 6);

  /* ---------- small visuals ---------- */
  const tierViz = (
    <svg className="fd-viz" viewBox="0 0 170 62" aria-hidden="true">
      {[0, 1, 2, 3].map((g) =>
        [0, 1, 2, 3].map((c) => {
          const n = 3 + g * 2 + (c % 2);
          return Array.from({ length: n }, (_, k) => <rect key={`${g}${c}${k}`} x={g * 44 + c * 8} y={58 - k * 5} width="4" height="3" rx="1" className={g < current.tier ? 'is-on' : ''} />);
        }),
      )}
    </svg>
  );
  const arcPct = end ? Math.max(2, 100 - usedPct) : 100;
  const arcViz = (
    <svg className="fd-viz fd-viz--arc" viewBox="0 0 170 70" aria-hidden="true">
      <defs>
        <linearGradient id="fdArc" x1="0" x2="1">
          <stop offset="0" stopColor="#3d6bff" />
          <stop offset="1" stopColor="#a07bff" />
        </linearGradient>
      </defs>
      <path d="M15 64 A70 56 0 0 1 155 64" className="fd-arc-bg" pathLength="100" />
      <path d="M15 64 A70 56 0 0 1 155 64" className="fd-arc" pathLength="100" strokeDasharray={`${arcPct} 100`} />
      <circle cx="15" cy="64" r="3" className="fd-arc-dot" />
    </svg>
  );
  const spendViz = (
    <svg className="fd-viz" viewBox="0 0 170 62" aria-hidden="true">
      {months.map((m, i) => {
        const n = m ? 3 + Math.round((m / monthMax) * 8) : 2;
        return [0, 1].map((c) => Array.from({ length: n }, (_, k) => <rect key={`${i}${c}${k}`} x={i * 21 + c * 7} y={58 - k * 5} width="4" height="3" rx="1" className={m ? 'is-on' : ''} />));
      })}
    </svg>
  );
  const notesViz = (
    <svg className="fd-viz" viewBox="0 0 170 62" aria-hidden="true">
      {notes10.map((n, i) => {
        const x = 8 + i * 17;
        const h = 8 + (n / notesMax) * 40;
        const top = n === notesMax && n > 0;
        return (
          <g key={i} className={top ? 'is-top' : n ? 'is-on' : ''}>
            <line x1={x} x2={x} y1={60} y2={60 - h} />
            <circle cx={x} cy={60 - h} r={top ? 3.2 : 2} />
          </g>
        );
      })}
    </svg>
  );

  // Big "plan validity" chart — remaining access from start to expiry, today highlighted.
  const W = 700;
  const H = 190;
  const xOf = (t) => 24 + ((t - start) / span) * (W - 48);
  const yOf = (rem) => 26 + (1 - rem) * (H - 52);
  const ticks = end ? Array.from({ length: 7 }, (_, i) => start + (span * i) / 6) : lastDays(7).map((d) => d.getTime());
  const todayX = end ? xOf(Math.min(Math.max(now, start), end)) : W - 24;
  const todayY = end ? yOf((end - Math.min(Math.max(now, start), end)) / span) : 60;
  const linePts = end ? `24,${yOf(1)} ${W - 24},${yOf(0)}` : `24,60 ${W - 24},60`;
  const validityChart = (
    <div className="fd-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="fdArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7b4dff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#3d6bff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="fdBand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a07bff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#3d6bff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => {
          const x = 24 + (i * (W - 48)) / 6;
          return <line key={i} x1={x} x2={x} y1="14" y2={H - 10} className="fd-grid" />;
        })}
        <polygon points={`${linePts} ${W - 24},${H - 10} 24,${H - 10}`} fill="url(#fdArea)" />
        <polyline points={linePts} className="fd-line" vectorEffect="non-scaling-stroke" />
        <rect x={todayX - 9} y={todayY} width="18" height={H - 10 - todayY} fill="url(#fdBand)" rx="4" />
      </svg>
      <span className="fd-chart__dot" style={{ left: `${(todayX / W) * 100}%`, top: `${(todayY / H) * 100}%` }}>
        <em>{end ? `Today · ${Math.ceil(leftMs / 864e5)} days left` : 'Free forever'}</em>
      </span>
      <div className="fd-chart__x">
        {ticks.map((t, i) => (
          <span key={i}>{end ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : WD[new Date(t).getDay()]}</span>
        ))}
      </div>
    </div>
  );
  const usedBars = 46;
  const usedCount = Math.round((usedPct / 100) * usedBars);
  const timeViz = (
    <div className="fd-bars" aria-hidden="true">
      {Array.from({ length: usedBars }, (_, i) => {
        const near = end && Math.abs(i - usedCount) < 3;
        return <i key={i} className={!end ? '' : i < usedCount ? 'is-used' : near ? 'is-now' : 'is-left'} />;
      })}
    </div>
  );

  /* ---------- pieces ---------- */
  const planRow = (p) => {
    const st = planState(p);
    const action = st === 'upgrade' || (st === 'current' && p.inr > 0);
    return (
      <li key={p.id}>
        <button
          className="fd-row"
          disabled={action ? !!busy || !verified : false}
          onClick={() => (action ? buy(p.id) : (location.href = `/editor.html?v=${p.id}`))}
          title={action ? `${st === 'current' ? 'Renew' : 'Upgrade to'} ${p.name}` : `Open ${p.name}`}
        >
          <span className="fd-row__ic" style={{ '--c1': VERSIONS[p.tier - 1].colors[0], '--c2': VERSIONS[p.tier - 1].colors[1] }}>
            <Svg d={PLAN_ICON[p.id]} size={15} />
          </span>
          <span className="fd-row__txt">
            <small>{p.name}</small>
            <b>{p.inr ? `₹${p.inr} / ${PLAN_DAYS} days` : 'Free forever'}</b>
          </span>
          <span className={`fd-tag fd-tag--${st}`}>{busy === p.id ? 'Opening…' : st === 'current' ? 'Active' : st === 'included' ? 'Included' : 'Upgrade'}</span>
          <Svg d={I.chev} size={14} />
        </button>
      </li>
    );
  };

  const codeForm = (
    <form className="fd-code" onSubmit={applyCode}>
      <div className="fd-code__fields">
        <select value={codePlan} onChange={(e) => setCodePlan(e.target.value)} aria-label="Plan for the code">
          {PLANS.filter((p) => p.inr > 0).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter access code" autoComplete="off" spellCheck={false} aria-label="Access code" />
      </div>
      <button className="fd-btn fd-btn--grad" disabled={busy === 'coupon' || !code.trim()}>
        {busy === 'coupon' ? 'Checking…' : 'Apply code'}
      </button>
    </form>
  );

  const notesListEl = noteList.length ? (
    <ul className="fd-notes">
      {noteList.map((n) => (
        <li key={n.id} className={reads.has(n.id) ? '' : 'is-unread'}>
          <a
            href={n.link || '#notifications'}
            onClick={(e) => {
              markRead([n.id]);
              if (!n.link || n.link.startsWith('/account.html') || n.link.startsWith('#')) e.preventDefault();
            }}
          >
            <span className="fd-notes__ic">
              <Svg d={n.kind === 'feature' ? I.spark : I.bell} size={15} />
            </span>
            <span className="fd-notes__body">
              <span className={`fd-kind fd-kind--${n.kind}`}>{n.user_id ? n.kind : n.kind === 'feature' ? 'New feature' : 'Announcement'}</span>
              <b>{n.title}</b>
              {n.body && <span>{n.body}</span>}
            </span>
            <time dateTime={n.created_at}>{fmtDateTime(n.created_at)}</time>
          </a>
        </li>
      ))}
    </ul>
  ) : (
    <p className="fd-empty">{q ? 'No updates match your search.' : 'You’re all caught up. New features and announcements show up here.'}</p>
  );

  const payTable = payList.length ? (
    <div className="fd-table-wrap">
      <table className="fd-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Plan</th>
            <th>Amount</th>
            <th>Method</th>
            <th>Status</th>
            <th>Receipt</th>
          </tr>
        </thead>
        <tbody>
          {payList.map((p) => (
            <tr key={p.id}>
              <td>{fmtDateTime(p.paid_at || p.created_at)}</td>
              <td>{PLAN_NAME[p.plan_id]}</td>
              <td>₹{(p.amount_paise / 100).toLocaleString('en-IN')}</td>
              <td className="fd-cap">{{ upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', emi: 'EMI', coupon: 'Access code' }[p.method] || p.method || '—'}</td>
              <td>
                <StatusPill status={p.status} />
              </td>
              <td className="fd-mono" title={p.razorpay_payment_id || p.failure_reason || ''}>
                {p.receipt_no || (p.status === 'failed' ? p.failure_reason || '—' : '—')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="fd-empty">{q ? 'No payments match your search.' : 'No payments yet. Upgrades and renewals will appear here with their receipts.'}</p>
  );

  const more = (t) => (
    <button className="fd-more" onClick={() => setTab(t)} aria-label="Open details">
      <i />
      <i />
      <i />
    </button>
  );

  /* ---------- tabs ---------- */
  const overview = (
    <>
      <div className="fd-stats">
        <article className="fd-card fd-stat">
          <header>
            <span>Current Plan</span>
            {more('subscription')}
          </header>
          <strong>{current.name.replace('FLARE EDIT ', '') || 'FREE'}</strong>
          {tierViz}
          <footer>
            <b>Tier {current.tier}</b> of 4 · {current.edition}
          </footer>
        </article>
        <article className="fd-card fd-stat">
          <header>
            <span>Plan Validity</span>
            {more('subscription')}
          </header>
          <strong>{end ? `${Math.ceil(leftMs / 864e5)} days` : 'No expiry'}</strong>
          {arcViz}
          <footer>
            <b>{end ? `Until ${fmtDate(end)}` : 'Free forever'}</b>
          </footer>
        </article>
        <article className="fd-card fd-stat">
          <header>
            <span>Total Paid</span>
            {more('payments')}
          </header>
          <strong>₹{totalPaid.toLocaleString('en-IN')}</strong>
          {spendViz}
          <footer>
            <b>{paidRows.length}</b> {paidRows.length === 1 ? 'payment' : 'payments'} · last 8 months
          </footer>
        </article>
        <article className="fd-card fd-stat">
          <header>
            <span>Notifications</span>
            {more('notifications')}
          </header>
          <strong>{unread.length} unread</strong>
          {notesViz}
          <footer>
            <b>{notes.length}</b> updates · last 10 days shown
          </footer>
        </article>
      </div>

      <div className="fd-split">
        <article className="fd-card fd-hero">
          <header className="fd-hero__head">
            <h2>Your plan validity</h2>
            <span>
              Current plan: <b>{current.name}</b>
            </span>
          </header>
          {validityChart}
          {!end && (
            <div className="fd-hero__cta">
              <p>Unlock PLUS, PRO or ULTRA for ₹3 · {PLAN_DAYS} days.</p>
              <button className="fd-btn fd-btn--grad" onClick={() => setTab('subscription')}>
                Compare plans <Svg d={I.arrow} size={14} />
              </button>
            </div>
          )}
        </article>
        <article className="fd-card fd-time">
          <header>
            <span>Access Time Left</span>
            {more('subscription')}
          </header>
          <strong>{end ? leftLabel : 'Unlimited'}</strong>
          {timeViz}
          <footer>
            <span>Used: {end ? `${Math.round(usedPct)}%` : '—'}</span>
            <span>Left: {end ? `${100 - Math.round(usedPct)}%` : '100%'}</span>
          </footer>
        </article>
      </div>

      <div className="fd-trio">
        <article className="fd-card fd-profile">
          <header>
            <span>Account</span>
            {more('settings')}
          </header>
          <div className="fd-profile__id">
            <span className="fd-avatar fd-avatar--lg">{acc.avatar_url ? <img src={acc.avatar_url} alt="" referrerPolicy="no-referrer" /> : initial}</span>
            <span>
              <b>{displayName}</b>
              <small>{acc.email}</small>
            </span>
          </div>
          <dl className="fd-kv fd-kv--compact">
            <div>
              <dt>Email</dt>
              <dd>{verified ? <span className="fd-tag fd-tag--current">Verified</span> : <span className="fd-tag fd-tag--warn">Unverified</span>}</dd>
            </div>
            <div>
              <dt>Sign-in</dt>
              <dd>{providers}</dd>
            </div>
            <div>
              <dt>Member since</dt>
              <dd>{fmtDate(acc.created_at)}</dd>
            </div>
          </dl>
        </article>

        <article className="fd-card fd-activity">
          <header>
            <span className="fd-title">Account Activity</span>
            {more('payments')}
          </header>
          <div className="fd-activity__bar">
            <span>Last 7 days</span>
            <div className="fd-seg" role="tablist" aria-label="Activity type">
              {[
                ['all', 'All'],
                ['payments', 'Payments'],
                ['updates', 'Updates'],
              ].map(([k, l]) => (
                <button key={k} role="tab" aria-selected={seg === k} className={seg === k ? 'is-on' : ''} onClick={() => setSeg(k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="fd-pills">
            {days7.map((d, i) => (
              <div key={i} className={act[i] === actMax && act[i] > 0 ? 'is-top' : act[i] ? 'is-on' : ''} title={`${act[i]} on ${fmtDate(d)}`}>
                <span style={{ height: `${18 + (act[i] / actMax) * 70}%` }} />
                <i />
                <small>{WD[d.getDay()]}</small>
              </div>
            ))}
          </div>
        </article>

        <article className="fd-card fd-planlist">
          <header>
            <span className="fd-title">Plans</span>
            {more('subscription')}
          </header>
          <ul>{PLANS.map(planRow)}</ul>
        </article>
      </div>

      <div className="fd-split fd-split--even">
        <article className="fd-card fd-recent">
          <header>
            <span className="fd-title">Recent Activity</span>
            {more('notifications')}
          </header>
          {recent.length ? (
            <ul>
              {recent.map((r) => (
                <li key={r.id}>
                  <button className="fd-row" onClick={() => setTab(r.go)}>
                    <span className={`fd-row__ic fd-row__ic--${r.tone || 'plain'}`}>
                      <Svg d={r.icon} size={15} />
                    </span>
                    <span className="fd-row__txt">
                      <b className="fd-clamp">{r.text}</b>
                      <small>{fmtDateTime(r.at)}</small>
                    </span>
                    <Svg d={I.chev} size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fd-empty">Your payments and FLARE EDIT updates will appear here.</p>
          )}
        </article>
        <article className="fd-card fd-codecard">
          <header>
            <span className="fd-title">Access Code</span>
            <span className="fd-row__ic fd-row__ic--plain">
              <Svg d={I.key} size={15} />
            </span>
          </header>
          <p>Have a FLAMESONE access code? Apply it to unlock a plan instantly.</p>
          {codeForm}
        </article>
      </div>
    </>
  );

  const subscription = (
    <>
      <div className="fd-split">
        <article className={`fd-card fd-current fd-current--${current.id}`}>
          <span className="fd-kicker">Current plan</span>
          <h2>{current.name}</h2>
          <p className="fd-current__ed">{current.edition}</p>
          <dl className="fd-facts">
            <div>
              <dt>Status</dt>
              <dd>
                <span className="fd-tag fd-tag--current">Active</span>
              </dd>
            </div>
            <div>
              <dt>Price</dt>
              <dd>{paid ? `₹${current.inr} / ${PLAN_DAYS} days` : 'Free forever'}</dd>
            </div>
            <div>
              <dt>{paid ? 'Started' : 'Member since'}</dt>
              <dd>{fmtDate(paid ? acc.plan_started_at : acc.created_at)}</dd>
            </div>
            <div>
              <dt>Valid until</dt>
              <dd>{paid ? fmtDate(acc.plan_expires_at) : 'No expiry'}</dd>
            </div>
          </dl>
          {validity && (
            <div className="fd-progress">
              <span>
                <b>{validity.days}</b> {validity.days === 1 ? 'day' : 'days'} left
              </span>
              <i>
                <s style={{ width: `${Math.max(3, 100 - usedPct)}%` }} />
              </i>
            </div>
          )}
          <div className="fd-actions">
            <a className="fd-btn fd-btn--grad" href={`/editor.html?v=${current.id}`}>
              Open {current.name} <Svg d={I.arrow} size={14} />
            </a>
            {paid && (
              <button className="fd-btn" disabled={!!busy || !verified} onClick={() => buy(current.id)}>
                <Svg d={I.refresh} size={14} /> {busy === current.id ? 'Opening checkout…' : `Renew · ₹${current.inr}`}
              </button>
            )}
            {nextPlan && (
              <button className="fd-btn" disabled={!!busy || !verified} onClick={() => buy(nextPlan.id)}>
                <Svg d={I.crown} size={14} /> {busy === nextPlan.id ? 'Opening checkout…' : `Upgrade to ${nextPlan.name.replace('FLARE EDIT ', '')}`}
              </button>
            )}
          </div>
        </article>
        <article className="fd-card fd-time">
          <header>
            <span>Renewal</span>
          </header>
          <strong>{end ? leftLabel : 'Unlimited'}</strong>
          {timeViz}
          <p className="fd-note">Renewing adds {PLAN_DAYS} days on top of the time you have left — nothing is lost. Payments are secured by Razorpay (UPI &amp; cards).</p>
        </article>
      </div>

      <section className="fd-section" aria-labelledby="cmp-h">
        <div className="fd-section__head">
          <h2 id="cmp-h">Compare plans</h2>
          <p>Free forever, or unlock PLUS, PRO or ULTRA for ₹3 · {PLAN_DAYS} days. Every edition includes everything before it.</p>
        </div>
        <div className="fd-compare">
          {PLANS.map((p) => {
            const st = planState(p);
            const v = VERSIONS[p.tier - 1];
            return (
              <article key={p.id} className={`fd-card fd-plan ${st === 'current' ? 'is-current' : ''}`} style={{ '--c1': v.colors[0], '--c2': v.colors[1] }}>
                <div className="fd-plan__top">
                  <span className="fd-row__ic">
                    <Svg d={PLAN_ICON[p.id]} size={16} />
                  </span>
                  <span className="fd-meter" aria-label={`Tier ${p.tier} of 4`}>
                    {[1, 2, 3, 4].map((t) => (
                      <i key={t} className={t <= p.tier ? 'is-on' : ''} />
                    ))}
                  </span>
                </div>
                <h3>{p.name}</h3>
                <p className="fd-plan__ed">{p.edition}</p>
                <span className="fd-plan__price">
                  {fmtINR(p.inr)}
                  {p.inr > 0 && <small> / {PLAN_DAYS} days</small>}
                </span>
                <small className="fd-plan__inc">{v.includes}</small>
                <ul>
                  {p.features.map((x) => (
                    <li key={x}>
                      <Svg d={I.check} size={13} />
                      {x}
                    </li>
                  ))}
                </ul>
                {st === 'current' ? (
                  p.inr > 0 ? (
                    <button className="fd-btn" disabled={!!busy || !verified} onClick={() => buy(p.id)}>
                      {busy === p.id ? 'Opening…' : `Renew · ₹${p.inr}`}
                    </button>
                  ) : (
                    <span className="fd-plan__tag">Current plan</span>
                  )
                ) : st === 'included' ? (
                  <span className="fd-plan__tag">Included</span>
                ) : (
                  <button className="fd-btn fd-btn--grad" disabled={!!busy || !verified} onClick={() => buy(p.id)}>
                    {busy === p.id ? 'Opening…' : `Upgrade · ₹${p.inr}`}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <article className="fd-card fd-codecard fd-codecard--wide">
        <header>
          <span className="fd-title">Have an access code?</span>
          <span className="fd-row__ic fd-row__ic--plain">
            <Svg d={I.key} size={15} />
          </span>
        </header>
        {codeForm}
      </article>
    </>
  );

  const paymentsTab = (
    <>
      <div className="fd-stats fd-stats--3">
        <article className="fd-card fd-mini">
          <span className="fd-row__ic">
            <Svg d={I.card} size={15} />
          </span>
          <span>
            <small>Total paid</small>
            <b>₹{totalPaid.toLocaleString('en-IN')}</b>
          </span>
        </article>
        <article className="fd-card fd-mini">
          <span className="fd-row__ic fd-row__ic--ok">
            <Svg d={I.check} size={15} />
          </span>
          <span>
            <small>Successful</small>
            <b>{paidRows.length}</b>
          </span>
        </article>
        <article className="fd-card fd-mini">
          <span className="fd-row__ic fd-row__ic--bad">
            <Svg d={I.x} size={15} />
          </span>
          <span>
            <small>Failed or pending</small>
            <b>{payments.length - paidRows.length}</b>
          </span>
        </article>
      </div>
      <article className="fd-card">
        <header className="fd-cardhead">
          <span className="fd-title">Payment history &amp; receipts</span>
          <small>Receipts are also emailed after every payment</small>
        </header>
        {payTable}
      </article>
    </>
  );

  const notificationsTab = (
    <article className="fd-card">
      <header className="fd-cardhead">
        <span className="fd-title">Notifications &amp; updates</span>
        {unread.length > 0 && (
          <button className="fd-link" onClick={() => markRead(unread.map((n) => n.id))}>
            Mark all read
          </button>
        )}
      </header>
      {notesListEl}
    </article>
  );

  const settingsTab = (
    <div className="fd-settings">
      <article className="fd-card">
        <header className="fd-cardhead">
          <span className="fd-title">
            <Svg d={I.user} /> Profile
          </span>
        </header>
        <div className="fd-profile__id">
          <span className="fd-avatar fd-avatar--lg">{acc.avatar_url ? <img src={acc.avatar_url} alt="" referrerPolicy="no-referrer" /> : initial}</span>
          <span>
            <b>{displayName}</b>
            <small>{current.name}</small>
          </span>
        </div>
        <dl className="fd-kv">
          <div>
            <dt>Full name</dt>
            <dd>
              {editing ? (
                <span className="fd-inline">
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus onKeyDown={(e) => e.key === 'Enter' && saveName()} aria-label="Full name" />
                  <button className="fd-btn fd-btn--grad fd-btn--sm" onClick={saveName} disabled={busy === 'name'}>
                    Save
                  </button>
                  <button
                    className="fd-btn fd-btn--sm"
                    onClick={() => {
                      setEditing(false);
                      setName(acc.full_name || '');
                    }}
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <>
                  {acc.full_name || '—'}{' '}
                  <button className="fd-link" onClick={() => setEditing(true)}>
                    Edit
                  </button>
                </>
              )}
            </dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>
              {acc.email} {verified ? <span className="fd-tag fd-tag--current">Verified</span> : <span className="fd-tag fd-tag--warn">Unverified</span>}
            </dd>
          </div>
          <div>
            <dt>Sign-in</dt>
            <dd>{providers}</dd>
          </div>
          <div>
            <dt>Member since</dt>
            <dd>{fmtDate(acc.created_at)}</dd>
          </div>
        </dl>
      </article>
      <div className="fd-settings__side">
        <article className="fd-card">
          <header className="fd-cardhead">
            <span className="fd-title">
              <Svg d={I.mail} /> Preferences
            </span>
          </header>
          <div className="fd-pref">
            <span>
              <b>Product updates by email</b>
              <small>New features, announcements and tips.</small>
            </span>
            <button className={`fd-switch ${acc.email_updates ? 'is-on' : ''}`} role="switch" aria-checked={!!acc.email_updates} aria-label="Product updates by email" onClick={toggleUpdates}>
              <i />
            </button>
          </div>
        </article>
        <article className="fd-card">
          <header className="fd-cardhead">
            <span className="fd-title">
              <Svg d={I.shield} /> Security
            </span>
          </header>
          <p className="fd-note">We’ll email a secure link to change your password.</p>
          <div className="fd-actions">
            <button className="fd-btn" onClick={changePassword} disabled={busy === 'pw'}>
              <Svg d={I.lock} size={14} /> {busy === 'pw' ? 'Sending…' : 'Change password'}
            </button>
            <button className="fd-btn fd-btn--danger" onClick={signOut}>
              <Svg d={I.out} size={14} /> Sign out
            </button>
          </div>
        </article>
      </div>
    </div>
  );

  const tabInfo = {
    overview: ['Overview', 'Account — your plan, payments and updates in one place.'],
    subscription: ['Subscription', 'Your current plan, validity, renewals and upgrades.'],
    payments: ['Payments', 'Every payment and receipt for your FLARE EDIT account.'],
    notifications: ['Notifications', 'New features, announcements and account updates.'],
    settings: ['Settings', 'Your profile, preferences and security.'],
  }[tab];

  return (
    <div className={`fd ${collapsed ? 'is-collapsed' : ''} ${menu ? 'is-menu' : ''}`}>
      <aside className="fd-side" aria-label="Dashboard navigation">
        <div className="fd-side__top">
          <a className="fd-brand" href="/">
            <span className="fd-logo">
              <Svg d={I.bolt} size={15} />
            </span>
            <b>FLARE EDIT</b>
          </a>
          <button className="fd-iconbtn fd-side__collapse" onClick={() => (menu ? setMenu(false) : setCollapsed((c) => !c))} aria-label={menu ? 'Close menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <Svg d={menu ? I.x : I.collapse} size={15} />
          </button>
        </div>

        <button className="fd-switcher" onClick={() => setTab('overview')}>
          <Svg d={I.grid} size={15} />
          <b>Account Dashboard</b>
          <Svg d={I.updown} size={13} />
        </button>

        <nav className="fd-nav">
          {TABS.map(([id, label, icon]) => (
            <button key={id} className={tab === id ? 'is-on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)} title={label}>
              <Svg d={icon} size={16} />
              <span>{label}</span>
              {id === 'notifications' && unread.length > 0 && <em>{unread.length}</em>}
            </button>
          ))}
          <p className="fd-nav__label">Studio</p>
          <a href={`/editor.html?v=${current.id}`} title="Open editor">
            <Svg d={I.film} size={16} />
            <span>Open Editor</span>
          </a>
          <a href="/#versions" title="Plans & pricing">
            <Svg d={I.crown} size={16} />
            <span>Plans &amp; Pricing</span>
          </a>
          <a href="/" title="Website">
            <Svg d={I.home} size={16} />
            <span>Website</span>
          </a>
        </nav>

        <div className="fd-promo">
          <span className="fd-logo fd-logo--lg">
            <Svg d={I.crown} size={18} />
          </span>
          {current.id === upsell.id ? (
            <>
              <h3>You’re on ULTRA</h3>
              <p>Every FLARE EDIT feature is unlocked{end ? ` until ${fmtDate(end)}` : ''}. Renew anytime to add {PLAN_DAYS} more days.</p>
              <button className="fd-promo__btn" disabled={!!busy || !verified} onClick={() => buy(upsell.id)}>
                {busy === upsell.id ? 'Opening…' : `Renew · ₹${upsell.inr}`} <Svg d={I.arrow} size={14} />
              </button>
            </>
          ) : (
            <>
              <h3>Unlock ULTRA</h3>
              <p>Every FLARE EDIT feature in one edition — ₹{upsell.inr} for {PLAN_DAYS} days.</p>
              <button className="fd-promo__btn" disabled={!!busy || !verified} onClick={() => buy(upsell.id)}>
                {busy === upsell.id ? 'Opening…' : 'Upgrade Now'} <Svg d={I.arrow} size={14} />
              </button>
            </>
          )}
        </div>

        <div className="fd-me">
          <span className="fd-avatar">{acc.avatar_url ? <img src={acc.avatar_url} alt="" referrerPolicy="no-referrer" /> : initial}</span>
          <span className="fd-me__txt">
            <b>{displayName}</b>
            <small>{current.name.replace('FLARE EDIT', '').trim() || 'FREE'} Plan</small>
          </span>
          <button className="fd-iconbtn" onClick={signOut} title="Sign out" aria-label="Sign out">
            <Svg d={I.out} size={15} />
          </button>
        </div>
      </aside>
      <button className="fd-scrim" aria-label="Close menu" onClick={() => setMenu(false)} tabIndex={menu ? 0 : -1} />

      <div className="fd-main">
        <header className="fd-top">
          <button className="fd-iconbtn fd-top__menu" onClick={() => setMenu(true)} aria-label="Open menu">
            <Svg d={I.menu} size={17} />
          </button>
          <h1>{tabInfo[0]}</h1>
          <label className="fd-search">
            <Svg d={I.search} size={15} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search payments & updates…" aria-label="Search payments and updates" onKeyDown={(e) => e.key === 'Enter' && query.trim() && tab !== 'payments' && tab !== 'notifications' && setTab('payments')} />
          </label>
          <button className={`fd-iconbtn fd-bell ${tab === 'notifications' ? 'is-on' : ''}`} onClick={() => setTab('notifications')} aria-label={`${unread.length} unread notifications`}>
            <Svg d={I.bell} size={16} />
            {unread.length > 0 && <b>{unread.length}</b>}
          </button>
          <a className="fd-btn fd-btn--grad fd-top__cta" href={`/editor.html?v=${current.id}`}>
            Open editor <Svg d={I.arrow} size={14} />
          </a>
          <button className="fd-avatar fd-top__avatar" onClick={() => setTab('settings')} title="Settings" aria-label="Settings">
            {acc.avatar_url ? <img src={acc.avatar_url} alt="" referrerPolicy="no-referrer" /> : initial}
          </button>
        </header>

        <main className="fd-content">
          <p className="fd-sub">
            <span>{tab === 'overview' ? `Welcome back, ${first}` : tabInfo[0]}</span> — {tabInfo[1]}
          </p>
          {!verified && <Notice msg={{ kind: 'warn', text: 'Verify your email address to purchase plans. Check your inbox for the link.' }} />}
          {acc.expired && <Notice msg={{ kind: 'warn', text: `Your ${PLAN_NAME[acc.paid_plan_id]} plan expired on ${fmtDate(acc.plan_expires_at)}. You’re on the Free plan — renew for ₹3 to get every feature back.` }} />}
          <Notice msg={flash} />
          <div className="fd-tab" key={tab}>
            {tab === 'overview' ? overview : tab === 'subscription' ? subscription : tab === 'payments' ? paymentsTab : tab === 'notifications' ? notificationsTab : settingsTab}
          </div>
        </main>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */
let DEMO;
const demoData = () => (DEMO ||= buildDemo());
function buildDemo() {
  const d = (days) => new Date(Date.now() - days * 864e5).toISOString();
  const plan = params().get('plan') || 'pro';
  const paidPlan = plan !== 'lionz';
  return {
    session: { user: { id: 'demo', email_confirmed_at: d(40), app_metadata: { providers: ['google'] } } },
    acc: { id: 'demo', full_name: 'Demo Creator', email: 'creator@example.com', plan_id: plan, tier: PLAN_TIER[plan], plan_started_at: paidPlan ? d(12) : null, plan_expires_at: paidPlan ? d(12 - PLAN_DAYS) : null, expired: false, created_at: d(60), email_updates: true },
    payments: [
      { id: 1, plan_id: plan === 'lionz' ? 'plus' : plan, amount_paise: 300, status: 'paid', receipt_no: 'FE-2026-0142', method: 'upi', created_at: d(12), paid_at: d(12) },
      { id: 2, plan_id: 'plus', amount_paise: 300, status: 'failed', failure_reason: 'Payment cancelled', method: 'card', created_at: d(3) },
      { id: 3, plan_id: 'plus', amount_paise: 300, status: 'paid', receipt_no: 'FE-2026-0097', method: 'upi', created_at: d(48), paid_at: d(48) },
    ],
    notes: [
      { id: 'a', kind: 'feature', title: 'Keyframes now support easing curves', body: 'Smoother motion for titles and effects.', created_at: d(1) },
      { id: 'b', kind: 'payment', user_id: 'demo', title: 'Payment received — receipt FE-2026-0142', created_at: d(12) },
      { id: 'c', kind: 'announcement', title: 'FLARE AI captions are rolling out', created_at: d(5) },
      { id: 'd', kind: 'feature', title: 'Faster 4K exports', created_at: d(2) },
    ],
    reads: ['b'],
  };
}

export default function AccountApp() {
  const [view, setView] = useState(() => {
    const v = params().get('view');
    return v === 'dashboard' || AUTH_VIEWS.includes(v) ? v : 'signin';
  });
  const [session, setSession] = useState(undefined); // undefined = still loading
  const [pendingEmail, setPendingEmail] = useState('');
  const recovering = useRef(false);

  const go = useCallback((v) => {
    setView(v);
    const u = new URL(location.href);
    u.searchParams.set('view', v);
    ['code', 'error', 'error_code', 'error_description'].forEach((k) => u.searchParams.delete(k));
    history.replaceState(null, '', u);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!authConfigured()) return setSession(null);
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') {
        recovering.current = true;
        go('reset');
      }
      setSession(s || null);
    });
    return () => sub.subscription.unsubscribe();
  }, [go]);

  // Signed in on an auth page → continue to ?next= or the dashboard. Signed out on the dashboard → sign in.
  useEffect(() => {
    if (session === undefined) return;
    if (session && ['signin', 'signup', 'verify'].includes(view)) {
      const next = nextParam();
      if (next) location.replace(next);
      else go('dashboard');
    } else if (!session && view === 'dashboard') {
      go('signin');
    }
  }, [session, view, go]);

  useEffect(() => {
    document.title = `${{ signin: 'Sign in', signup: 'Create account', verify: 'Verify your email', forgot: 'Reset password', reset: 'New password', dashboard: 'Dashboard' }[view]} — FLARE EDIT by FLAMESONE`;
  }, [view]);

  const urlError = params().get('error_description');

  // Local preview of the dashboard with sample data (dev server only — removed from production builds).
  if (import.meta.env.DEV && params().get('view') === 'demo') return <Dashboard session={demoData().session} demo={demoData()} />;

  if (!authConfigured())
    return (
      <AuthShell>
        <div className="acc-form acc-form--center">
          <header className="acc-form__head">
            <h1>Accounts are being set up</h1>
            <p>Sign-in isn’t configured on this deployment yet. Please check back shortly.</p>
          </header>
        </div>
      </AuthShell>
    );

  if (session === undefined)
    return (
      <div className="acc-dash acc-dash--loading">
        <span className="acc-spinner" aria-label="Loading" />
      </div>
    );

  if (view === 'dashboard' && session) return <Dashboard session={session} />;

  return (
    <AuthShell>
      {urlError && <Notice msg={{ kind: 'error', text: urlError.replace(/\+/g, ' ') }} />}
      {view === 'signup' ? (
        <SignUp go={go} setPendingEmail={setPendingEmail} />
      ) : view === 'verify' ? (
        <Verify go={go} email={pendingEmail} />
      ) : view === 'forgot' ? (
        <Forgot go={go} />
      ) : view === 'reset' ? (
        <Reset go={go} session={session} />
      ) : (
        <SignIn go={go} />
      )}
    </AuthShell>
  );
}
