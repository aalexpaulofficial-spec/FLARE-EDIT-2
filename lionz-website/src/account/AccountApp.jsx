import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PlanArt from '../components/PlanArt.jsx';
import { supabase, authConfigured } from '../lib/supabase.js';
import { getAccount, checkoutPlan, redeemCouponCode, sendWelcome, PLAN_NAME, PLAN_TIER } from '../lib/account.js';
import { PLAN_INR, PLAN_DAYS, fmtINR } from '../data/pricing.js';
import { VERSIONS } from '../data/versions.js';
import { EditorMock } from '../components/landing/Mock.jsx';
import './auth.css';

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
              {['/landing/player-frame.jpg', '/auth/studio-neon-set.jpg', '/landing/filmstrip.jpg', '/landing/creator-portrait.jpg'].map((s) => (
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

function StatusPill({ status }) {
  const label = { paid: 'Paid', failed: 'Failed', created: 'Pending', refunded: 'Refunded' }[status] || status;
  return <span className={`acc-status acc-status--${status}`}>{label}</span>;
}

export function Dashboard({ session }) {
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
  }, [sb]);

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
    if (session.user.email_confirmed_at) sendWelcome();
  }, [load, buy, session.user.email_confirmed_at]);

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

  const first = (acc.full_name || acc.email || '').split(/[\s@]/)[0];
  const current = PLANS.find((p) => p.id === acc.plan_id) || PLANS[0];
  const paid = current.inr > 0;

  return (
    <div className="acc-dash">
      <header className="acc-top">
        <a className="acc-wordmark" href="/">
          <b>FLAMESONE</b>
          <i>|</i>
          <span>FLARE EDIT</span>
        </a>
        <nav className="acc-top__nav">
          <a href="#notifications" className="acc-bell" aria-label={`${unread.length} unread notifications`}>
            <Svg d={I.bell} size={18} />
            {unread.length > 0 && <b>{unread.length}</b>}
          </a>
          <a className="acc-top__open" href="/editor.html">
            Open editor <Svg d={I.arrow} size={14} />
          </a>
          <button className="acc-avatar" onClick={signOut} title="Sign out">
            {acc.avatar_url ? <img src={acc.avatar_url} alt="" referrerPolicy="no-referrer" /> : <span>{(first[0] || '?').toUpperCase()}</span>}
            <Svg d={I.out} size={15} />
          </button>
        </nav>
      </header>

      <main className="acc-dash__main">
        <section className="acc-hello">
          <span className="acc-pill">
            <Svg d={I.bolt} size={13} /> {current.name}
          </span>
          <h1>
            Welcome back, <em>{first}.</em>
          </h1>
          <p>Your plan, payments and updates — all in one place.</p>
        </section>

        {!session.user.email_confirmed_at && <Notice msg={{ kind: 'warn', text: 'Verify your email address to purchase plans. Check your inbox for the link.' }} />}
        {acc.expired && <Notice msg={{ kind: 'warn', text: `Your ${PLAN_NAME[acc.paid_plan_id]} plan expired on ${fmtDate(acc.plan_expires_at)}. You’re on the Free plan — renew for ₹3 to get every feature back.` }} />}
        <Notice msg={flash} />

        <div className="acc-grid">
          <section className={`acc-plan acc-plan--${current.id}`} aria-labelledby="plan-h">
            <PlanArt plan={current.id} className="acc-plan__art" />
            <div className="acc-plan__body">
              <span className="acc-kicker">Current plan</span>
              <h2 id="plan-h">{current.name}</h2>
              <p className="acc-plan__ed">{current.edition}</p>
              <dl className="acc-plan__facts">
                <div>
                  <dt>Status</dt>
                  <dd>
                    <span className="acc-status acc-status--paid">Active</span>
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
                <div className="acc-validity">
                  <span>
                    <b>{validity.days}</b> {validity.days === 1 ? 'day' : 'days'} left
                  </span>
                  <i>
                    <s style={{ width: `${validity.pct}%` }} />
                  </i>
                </div>
              )}
              <div className="acc-plan__cta">
                <a className="acc-submit acc-submit--sm" href={`/editor.html?v=${current.id}`}>
                  Open {current.name}
                  <Svg d={I.arrow} size={14} />
                </a>
                {paid && (
                  <button className="acc-ghost acc-ghost--sm" disabled={!!busy} onClick={() => buy(current.id)}>
                    {busy === current.id ? 'Opening checkout…' : `Renew · ₹${current.inr}`}
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="acc-panel" aria-labelledby="me-h">
            <h2 id="me-h">
              <Svg d={I.user} /> Account
            </h2>
            <dl className="acc-kv">
              <div>
                <dt>Full name</dt>
                <dd>
                  {editing ? (
                    <span className="acc-inline">
                      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus onKeyDown={(e) => e.key === 'Enter' && saveName()} />
                      <button onClick={saveName} disabled={busy === 'name'}>
                        Save
                      </button>
                      <button
                        className="is-quiet"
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
                      <button className="acc-link" onClick={() => setEditing(true)}>
                        Edit
                      </button>
                    </>
                  )}
                </dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>
                  {acc.email}{' '}
                  {session.user.email_confirmed_at ? <span className="acc-status acc-status--paid">Verified</span> : <span className="acc-status acc-status--created">Unverified</span>}
                </dd>
              </div>
              <div>
                <dt>Sign-in</dt>
                <dd>{(session.user.app_metadata?.providers || [session.user.app_metadata?.provider || 'email']).map((p) => (p === 'google' ? 'Google' : 'Email & password')).join(' · ')}</dd>
              </div>
              <div>
                <dt>Member since</dt>
                <dd>{fmtDate(acc.created_at)}</dd>
              </div>
              <div>
                <dt>Product updates by email</dt>
                <dd>
                  <button className={`acc-switchbtn ${acc.email_updates ? 'is-on' : ''}`} role="switch" aria-checked={acc.email_updates} onClick={toggleUpdates}>
                    <i />
                  </button>
                </dd>
              </div>
            </dl>
            <div className="acc-panel__actions">
              <button className="acc-ghost acc-ghost--sm" onClick={changePassword} disabled={busy === 'pw'}>
                {busy === 'pw' ? 'Sending…' : 'Change password'}
              </button>
              <button className="acc-ghost acc-ghost--sm" onClick={signOut}>
                <Svg d={I.out} size={14} /> Sign out
              </button>
            </div>
          </section>
        </div>

        <section className="acc-section" aria-labelledby="plans-h">
          <div className="acc-section__head">
            <h2 id="plans-h">Plans</h2>
            <p>Free forever, or unlock PLUS, PRO or ULTRA for ₹3 · {PLAN_DAYS} days. Renewing adds {PLAN_DAYS} days to your remaining time.</p>
          </div>
          <div className="acc-plans">
            {PLANS.map((p) => {
              const isCurrent = p.id === current.id;
              const included = p.tier < current.tier || (p.inr === 0 && !isCurrent);
              return (
                <article key={p.id} className={`acc-mini acc-mini--${p.id} ${isCurrent ? 'is-current' : ''}`}>
                  <PlanArt plan={p.id} className="acc-mini__art" />
                  <div className="acc-mini__body">
                    <h3>{p.name}</h3>
                    <span className="acc-mini__price">
                      {fmtINR(p.inr)}
                      {p.inr > 0 && <small> / {PLAN_DAYS} days</small>}
                    </span>
                    <ul>
                      {p.features.slice(0, 3).map((x) => (
                        <li key={x}>
                          <Svg d={I.check} size={12} />
                          {x}
                        </li>
                      ))}
                    </ul>
                    {isCurrent ? (
                      p.inr > 0 ? (
                        <button className="acc-mini__btn" disabled={!!busy || !session.user.email_confirmed_at} onClick={() => buy(p.id)}>
                          {busy === p.id ? 'Opening…' : `Renew · ₹${p.inr}`}
                        </button>
                      ) : (
                        <span className="acc-mini__tag">Current plan</span>
                      )
                    ) : included ? (
                      <span className="acc-mini__tag">Included</span>
                    ) : (
                      <button className="acc-mini__btn is-primary" disabled={!!busy || !session.user.email_confirmed_at} onClick={() => buy(p.id)}>
                        {busy === p.id ? 'Opening…' : `Upgrade · ₹${p.inr}`}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          <form className="acc-code" onSubmit={applyCode}>
            <span>Have an access code?</span>
            <select value={codePlan} onChange={(e) => setCodePlan(e.target.value)} aria-label="Plan for the code">
              {PLANS.filter((p) => p.inr > 0).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter code" autoComplete="off" spellCheck={false} aria-label="Access code" />
            <button disabled={busy === 'coupon' || !code.trim()}>{busy === 'coupon' ? 'Checking…' : 'Apply'}</button>
          </form>
        </section>

        <div className="acc-grid acc-grid--lower">
          <section className="acc-panel" aria-labelledby="pay-h">
            <h2 id="pay-h">
              <Svg d={I.card} /> Payment history
            </h2>
            {payments.length ? (
              <div className="acc-table-wrap">
                <table className="acc-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Plan</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td>{fmtDateTime(p.paid_at || p.created_at)}</td>
                        <td>{PLAN_NAME[p.plan_id]}</td>
                        <td>₹{(p.amount_paise / 100).toLocaleString('en-IN')}</td>
                        <td>
                          <StatusPill status={p.status} />
                        </td>
                        <td className="acc-mono" title={p.razorpay_payment_id || p.failure_reason || ''}>
                          {p.receipt_no || (p.status === 'failed' ? p.failure_reason || '—' : '—')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="acc-empty">No payments yet. Upgrades and renewals will appear here with their receipts.</p>
            )}
          </section>

          <section className="acc-panel" id="notifications" aria-labelledby="notes-h">
            <h2 id="notes-h">
              <Svg d={I.bell} /> Notifications
              {unread.length > 0 && (
                <button className="acc-link acc-link--right" onClick={() => markRead(unread.map((n) => n.id))}>
                  Mark all read
                </button>
              )}
            </h2>
            {notes.length ? (
              <ul className="acc-notes">
                {notes.map((n) => (
                  <li key={n.id} className={reads.has(n.id) ? '' : 'is-unread'}>
                    <a
                      href={n.link || '#notifications'}
                      onClick={(e) => {
                        markRead([n.id]);
                        if (!n.link || n.link.startsWith('/account.html')) e.preventDefault();
                      }}
                    >
                      <span className={`acc-notes__kind acc-notes__kind--${n.kind}`}>{n.user_id ? n.kind : n.kind === 'feature' ? 'New feature' : 'Announcement'}</span>
                      <b>{n.title}</b>
                      {n.body && <span>{n.body}</span>}
                      <time dateTime={n.created_at}>{fmtDateTime(n.created_at)}</time>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="acc-empty">You’re all caught up. New features and announcements show up here.</p>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */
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
