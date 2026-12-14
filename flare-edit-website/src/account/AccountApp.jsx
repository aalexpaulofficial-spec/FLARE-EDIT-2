import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PlanArt from '../components/PlanArt.jsx';
import { supabase, authConfigured } from '../lib/supabase.js';
import { isDesktop, webOrigin, openExternal, desktopAuthRedirect, cancelDesktopAuth } from '../lib/platform.js';
import { LegalLink, LegalLinks } from '../legal/LegalLink.jsx';
import { listProjectsOf, ownerKey, fmtAgo as agoOf, resLabel, fmtDur } from '../lib/projectstore.js';
import { getAccount, redeemCouponCode, sendWelcome, claimFreePlus, restoreProfile, accountExists, watchAuth, PLAN_NAME, PLAN_TIER } from '../lib/account.js';
import { FREE_YEAR_OFFER_ENDS, PLAN_USD, PLAN_DAYS, fmtUSD, fmtMoney, normPeriod, priceIn, perMonthIn, dealIn, fmtIn, payCurrency, setPayCurrency, normCurrency, PAY_METHODS, BEST_PERIOD, BONUS_DAYS, checkoutUrl } from '../data/pricing.js';
import Checkout from './Checkout.jsx';
import Celebrate from './Celebrate.jsx';
import { VERSIONS } from '../data/versions.js';
import './auth.css';
import './auth-landing.css';
import './dash.css';
import './dash-landing.css';

/* ------------------------------------------------------------------ */
/* URL state                                                           */
/* ------------------------------------------------------------------ */
const AUTH_VIEWS = ['signin', 'signup', 'verify', 'forgot', 'reset'];
const params = () => new URLSearchParams(location.search);
const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') && !n.includes('\\') ? n : null);
const nextParam = () => safeNext(params().get('next'));

/** Where auth emails / Google send the user back to (keeps ?next=). */
function returnUrl(view = 'dashboard') {
  // On the desktop app, links in emails open in the browser → send them to the website.
  const u = new URL('/account.html', webOrigin());
  u.searchParams.set('view', view);
  const next = nextParam();
  if (next) u.searchParams.set('next', next);
  const buy = params().get('buy');
  if (buy) u.searchParams.set('buy', buy);
  return u.toString();
}

/**
 * Where a sign-up confirmation link returns to. In the Windows app it comes back to the app itself
 * (loopback callback), which signs the user in and opens their dashboard.
 */
const emailReturn = async () => (isDesktop() ? desktopAuthRedirect() : returnUrl('dashboard'));

/**
 * Where to go once signed in: always the dashboard (ENTER STUDIO opens the editor from there), on the
 * web and in the Windows app. A ?next= that isn't the editor (or carries a purchase) is still honoured.
 */
const afterSignIn = () => {
  const next = nextParam();
  if (!next) return null;
  const u = new URL(next, location.origin);
  if (u.pathname === '/editor.html' && !u.searchParams.has('buy')) return null;
  return next;
};

/** Windows app only: the password just used to sign up, kept in memory (never stored) so the app can
 * sign itself in as soon as the email is confirmed — even if the link was opened on another device. */
let signupSecret = null;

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
  const [waiting, setWaiting] = useState(false); // desktop: Google is open in the browser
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
          if (isDesktop()) {
            // Google doesn't allow sign-in inside embedded app windows: continue in the default browser,
            // which hands the result back to this app over a one-time loopback callback (see platform.js).
            try {
              const redirectTo = await desktopAuthRedirect();
              const { data, error } = await supabase().auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
              if (error || !data?.url) throw error || new Error('Google sign-in could not start.');
              await openExternal(data.url);
              setWaiting(true);
              setErr({ kind: 'ok', text: 'Continue in your browser — once you’ve chosen your Google account, FLARE EDIT signs you in and opens your editor.' });
            } catch (e) {
              setErr({ kind: 'error', text: friendly(e) });
            }
            setBusy(false);
            return;
          }
          const { error } = await supabase().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: returnUrl('dashboard') } });
          if (error) {
            setErr({ kind: 'error', text: friendly(error) });
            setBusy(false);
          }
        }}
      >
        <Google />
        {busy ? 'Redirecting to Google…' : waiting ? 'Waiting for Google in your browser…' : label}
      </button>
      {err && <Notice msg={err} />}
      {waiting && (
        <button
          type="button"
          className="acc-link acc-google-cancel"
          onClick={() => {
            cancelDesktopAuth();
            setWaiting(false);
            setErr(null);
          }}
        >
          Cancel Google sign-in
        </button>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Auth views                                                          */
/* ------------------------------------------------------------------ */
function SignIn({ go, prefill = '' }) {
  const [email, setEmail] = useState(prefill);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const resend = async () => {
    const { error } = await supabase().auth.resend({ type: 'signup', email, options: { emailRedirectTo: await emailReturn() } });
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
    const addr = email.trim().toLowerCase();
    const { error } = await supabase().auth.signInWithPassword({ email: addr, password });
    if (error) {
      const unconfirmed = /email not confirmed/i.test(error.message);
      if (!unconfirmed && /invalid login credentials/i.test(error.message)) {
        // Supabase gives the same error for "no such user" and "wrong password" — ask Auth which it is.
        const who = await accountExists(addr);
        setBusy(false);
        if (who && !who.exists)
          return setMsg({ kind: 'error', text: 'No FLARE EDIT account uses this email. Create one to get started.', action: { label: 'Create an account', run: () => go('signup', addr) } });
        if (who?.google && !who.password)
          return setMsg({ kind: 'error', text: 'This account signs in with Google. Use “Continue with Google” above.' });
        return setMsg({ kind: 'error', text: 'Incorrect password. Try again or reset it.', action: { label: 'Reset password', run: () => go('forgot') } });
      }
      setBusy(false);
      setMsg({ kind: 'error', text: friendly(error), action: unconfirmed ? { label: 'Resend link', run: resend } : null });
      return;
    }
    setBusy(false);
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

function SignUp({ go, setPendingEmail, prefill = '' }) {
  const [f, setF] = useState({ name: '', email: prefill, password: '', confirm: '' });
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
    // One account per email: check Supabase Auth first (covers Google accounts and accounts whose profile row is missing).
    const who = await accountExists(email);
    if (who?.exists) {
      setBusy(false);
      return setMsg({
        kind: 'error',
        text: who.google && !who.password ? 'This email already has a FLARE EDIT account that signs in with Google. Use “Sign up with Google” above.' : 'An account with this email already exists. Sign in instead.',
        action: who.google && !who.password ? null : { label: 'Sign in', run: () => go('signin', email) },
      });
    }
    const { data, error } = await supabase().auth.signUp({
      email,
      password: f.password,
      options: { data: { full_name: name }, emailRedirectTo: await emailReturn() },
    });
    setBusy(false);
    if (error) return setMsg({ kind: 'error', text: friendly(error) });
    // With email confirmation on, an existing address comes back with no identities.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return setMsg({ kind: 'error', text: 'An account with this email already exists.', action: { label: 'Sign in', run: () => go('signin') } });
    }
    if (!data.session) {
      if (isDesktop()) signupSecret = { email, password: f.password };
      setPendingEmail(email);
      go('verify');
    }
  };

  return (
    <form className="acc-form" onSubmit={submit} noValidate>
      <header className="acc-form__head">
        <h1>Create Your Account</h1>
        <p>Enter your details to start editing — free forever, upgrades from ₹99 / $1.49 a month.</p>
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
        <span>
          I agree to the FLAMESONE <LegalLink slug="terms">Terms &amp; Conditions</LegalLink>, <LegalLink slug="eula">License Agreement</LegalLink> and{' '}
          <LegalLink slug="privacy">Privacy Policy</LegalLink>.
        </span>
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

  // Windows app: sign in by itself as soon as the email is confirmed. The confirmation link normally
  // comes straight back to the app (loopback); this also covers a link opened on another device.
  useEffect(() => {
    const secret = signupSecret;
    if (!isDesktop() || !secret || secret.email !== email) return;
    let stop = false;
    const started = Date.now();
    const tick = async () => {
      if (stop || Date.now() - started > 20 * 60 * 1000) return;
      const { data, error } = await supabase().auth.signInWithPassword(secret);
      if (stop) return;
      if (data?.session) {
        signupSecret = null; // signed in → the auth watcher opens the editor
        return;
      }
      if (error && !/email not confirmed|fetch|network|rate/i.test(error.message)) return; // e.g. password changed elsewhere
      setTimeout(tick, 6000);
    };
    const t = setTimeout(tick, 6000);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [email]);
  return (
    <div className="acc-form acc-form--center">
      <span className="acc-badge-icon">
        <Svg d={I.mail} size={26} />
      </span>
      <header className="acc-form__head">
        <h1>Verify your email</h1>
        <p>
          We sent a verification link to <b>{email || 'your inbox'}</b>. {isDesktop() ? 'Open it to activate your account — FLARE EDIT signs you in here and opens your dashboard automatically.' : 'Open it to activate your account — you’ll land straight in your dashboard.'}
        </p>
      </header>
      <SpamHint />
      <Notice msg={msg} />
      {email && (
        <button
          type="button"
          className="acc-ghost"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const { error } = await supabase().auth.resend({ type: 'signup', email, options: { emailRedirectTo: await emailReturn() } });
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

/** Shown wherever we email a link: mail from a new sender often lands in spam or promotions. */
function SpamHint() {
  return (
    <p className="acc-spam-hint" role="note">
      <b>Didn’t get the email?</b> It can take a minute. Check your <b>Spam</b> or <b>Junk</b> folder (and Promotions in Gmail), and mark it as “Not spam” so the next one reaches your inbox.
    </p>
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
      {msg?.kind === 'ok' && <SpamHint />}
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
// Same photos as the landing page (free-licence Unsplash), cropped to faces.
const UNS = (id, q = 'auto=format&fit=crop&w=1200&q=80') => `https://images.unsplash.com/photo-${id}?${q}`;
const FACE = 'auto=format&fit=crop&crop=faces&w=160&h=160&q=70';
const AVATARS = [
  { src: UNS('1517466787929-bc90951d0974', FACE), f: 'none', look: 'Natural' },
  { src: UNS('1785807047387-423f3e00a030', FACE), f: 'sepia(0.35) saturate(1.3) hue-rotate(-10deg)', look: 'Warm Film' },
  { src: UNS('1644984785609-676ed703333e', FACE), f: 'saturate(1.35) contrast(1.08)', look: 'Vivid' },
  { src: UNS('1769755013274-09bcb0ff5038', FACE), f: 'grayscale(1) contrast(1.2)', look: 'Noir' },
  { src: UNS('1779896412277-c4fd15c7a89c', FACE), f: 'saturate(1.2) hue-rotate(8deg) contrast(1.05)', look: 'Cinematic Teal' },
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
        <span className="acc-hero__sky" style={{ backgroundImage: `url(${UNS('1618468355232-88a329df0182', 'auto=format&fit=crop&w=1600&q=80')})` }} aria-hidden="true" />
        <a className="acc-wordmark" href="/">
          <img className="fe-logo" src="/brand/flare-edit-icon-64.png" alt="" width="26" height="26" />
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
            <img className="acc-stage__shot" src="/hero/flare-edit-editor-v5.webp" alt="The FLARE EDIT editor" width="1440" height="1010" />
          </div>
        </div>
        <Cursor className="acc-cursor--a" label="Trim" />
        <Cursor className="acc-cursor--b" label="Colour grade" />
        <Cursor className="acc-cursor--c" label="FLARE AI" />
      </section>

      <section className="acc-tile acc-tile--looks">
        <span className="acc-looks__bg" style={{ backgroundImage: `url(${UNS('1522778119026-d647f0596c20')})` }} aria-hidden="true" />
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
              <img className="acc-mini__logo acc-mini__logo--img" src="/brand/flare-edit-icon-64.png" alt="" width="26" height="26" />
              <span>
                <b>Travel Reel</b>
                <small>4K export</small>
              </span>
            </div>
            <div className="acc-mini__strip" aria-hidden="true">
              {['1744060204728-f68e434a3edf', '1774289788730-dbfdc057b813', '1486425091969-f62210f08a26', '1722087642932-9b070e9a066e'].map((id) => UNS(id, 'auto=format&fit=crop&w=240&h=160&q=70')).map((s) => (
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
        <p className="acc-foot acc-foot--legal">
          <LegalLinks slugs={['terms', 'privacy', 'eula', 'cookies']} />
        </p>
      </main>
    </div>
  );
}


/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */
const PLANS = VERSIONS.map((v) => ({ id: v.id, name: PLAN_NAME[v.id], tier: PLAN_TIER[v.id], usd: PLAN_USD[v.id], edition: v.edition, desc: v.desc, features: v.features }));

const TABS = [
  ['overview', 'Overview'],
  ['subscription', 'Subscription'],
  ['payments', 'Payments'],
  ['settings', 'Settings'],
];

/**
 * The Supabase Auth account exists but its profiles row is gone (e.g. deleted in the dashboard).
 * Rebuild it on the server — keeping any paid plan that is still running — instead of treating the
 * person as a brand-new user or showing a stale cached profile.
 */
function RestoreProfile({ session, onRestored, onSignOut }) {
  const meta = session.user.user_metadata || {};
  const [name, setName] = useState(meta.full_name || meta.name || '');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const v = name.trim().replace(/\s+/g, ' ');
    if (v.length < 2 || v.length > 80) return setErr('Enter your full name (2–80 characters).');
    setBusy(true);
    setErr(null);
    try {
      await restoreProfile(v);
      const a = await onRestored();
      if (!a) throw new Error('Your profile could not be restored. Please try again.');
    } catch (x) {
      setErr(friendly(x));
      setBusy(false);
    }
  };
  return (
    <div className="acc-dash acc-dash--loading">
      <form className="acc-card acc-card--msg acc-restore" onSubmit={submit} noValidate>
        <h1>Restore your profile</h1>
        <p>
          You’re signed in as <b>{session.user.email}</b>, but this account’s FLARE EDIT profile is missing. Confirm your name to rebuild it — a paid plan that is still active on this account is kept.
        </p>
        <Field label="Full name" value={name} onChange={setName} error={err} autoComplete="name" placeholder="Your full name" maxLength={80} autoFocus />
        <button className="acc-submit" disabled={busy}>
          {busy ? 'Restoring…' : 'Restore my profile'}
          {busy ? <span className="acc-spin" aria-hidden="true" /> : <Svg d={I.arrow} />}
        </button>
        <button type="button" className="acc-link" onClick={onSignOut} disabled={busy}>
          Sign out
        </button>
      </form>
    </div>
  );
}

function StatusPill({ status }) {
  const label = { paid: 'Paid', failed: 'Failed', created: 'Pending', refunded: 'Refunded' }[status] || status;
  return <span className={`acc-status acc-status--${status}`}>{label}</span>;
}

const NAME_MIN = 2;
const NAME_MAX = 80;
function checkName(raw) {
  const v = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!v) return { error: 'Please enter your full name.' };
  if (v.length < NAME_MIN) return { error: `Your name needs at least ${NAME_MIN} characters.` };
  if (v.length > NAME_MAX) return { error: `Your name can be at most ${NAME_MAX} characters.` };
  if (/[<>{}\\]|[\u0000-\u001f\u007f]/.test(v)) return { error: 'Please use letters, spaces and common punctuation only.' };
  if (!/\p{L}/u.test(v)) return { error: 'Your name should include at least one letter.' };
  return { value: v };
}

/**
 * Full-name row of the profile settings: view ⇄ edit form. Every text sits in its own element so
 * browser translation / extensions that wrap text nodes can't break React's update (that used to
 * blank the whole page when Edit was clicked).
 */
function ProfileName({ value, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const open = () => {
    setDraft(value);
    setError('');
    setEditing(true);
  };
  const cancel = () => {
    if (saving) return;
    setEditing(false);
    setError('');
  };
  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const { value: v, error: bad } = checkName(draft);
    if (bad) return setError(bad);
    if (v === value) return setEditing(false);
    setSaving(true);
    setError('');
    try {
      await onSave(v);
      setEditing(false);
    } catch (err) {
      setError(err?.message || 'Couldn’t save your name. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (!editing)
    return (
      <span className="fed-name">
        <span className="fed-name__text">{value || 'Not set'}</span>
        <button type="button" className="fed-textbtn" onClick={open} aria-label="Edit full name">
          <span>Edit</span>
        </button>
      </span>
    );
  return (
    <form className="fed-name-form" onSubmit={submit} noValidate>
      <span className="fed-inline">
        <input
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError('');
          }}
          onKeyDown={(e) => e.key === 'Escape' && cancel()}
          maxLength={NAME_MAX + 20}
          autoFocus
          autoComplete="name"
          disabled={saving}
          aria-label="Full name"
          aria-invalid={!!error}
          aria-describedby={error ? 'fed-name-err' : undefined}
          placeholder="Your full name"
        />
        <button type="submit" className="lp-btn lp-btn--accent fed-btn-xs" disabled={saving}>
          <span>{saving ? 'Saving…' : 'Save'}</span>
        </button>
        <button type="button" className="lp-btn lp-btn--dark fed-btn-xs" onClick={cancel} disabled={saving}>
          <span>Cancel</span>
        </button>
      </span>
      {error && (
        <span id="fed-name-err" className="fed-name-form__err" role="alert">
          {error}
        </span>
      )}
    </form>
  );
}

/** Keeps a rendering error from blanking the whole dashboard. */
class DashboardBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    console.error('[dashboard]', error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="acc-dash acc-dash--loading">
        <div className="fed-crash" role="alert">
          <b>Something went wrong showing your dashboard.</b>
          <span>Your account and data are safe.</span>
          <button type="button" className="lp-btn lp-btn--accent lp-btn--sm" onClick={() => location.reload()}>
            Reload dashboard
          </button>
        </div>
      </div>
    );
  }
}

/** Projects saved by the editor on this device for this account — reopen or start a new one. */
function ProjectsCard({ userId, version }) {
  const [list, setList] = useState(null);
  useEffect(() => {
    listProjectsOf(ownerKey({ id: userId }))
      .then(setList)
      .catch(() => setList([]));
  }, [userId]);
  const open = (id) => `/editor.html?v=${version === 'lionz' ? 'free' : version}&project=${encodeURIComponent(id)}`;
  return (
    <section className="fed-card fed-projects" aria-labelledby="fed-prj-h">
      <div className="fed-cardhead">
        <h2 id="fed-prj-h">Your projects</h2>
        <a className="lp-btn lp-btn--accent lp-btn--sm" href={`/editor.html?v=${version === 'lionz' ? 'free' : version}&new=1`}>
          + New project
        </a>
      </div>
      {list === null ? (
        <p className="fed-empty">Loading…</p>
      ) : list.length ? (
        <ul className="fed-prj">
          {list.slice(0, 8).map((p) => (
            <li key={p.id}>
              <a href={open(p.id)} title={`Continue “${p.name}”`}>
                <span className="fed-prj__thumb">
                  {p.thumb ? <img src={p.thumb} alt="" /> : null}
                  <em>{fmtDur(p.duration)}</em>
                </span>
                <b>{p.name}</b>
                <small>
                  Edited {agoOf(p.updatedAt)} · {resLabel(p.resolution)}
                </small>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="fed-empty">Projects you edit in FLARE EDIT are saved automatically on this device and show up here.</p>
      )}
    </section>
  );
}

export function Dashboard({ session, demo }) {
  const [acc, setAcc] = useState(null);
  const [payments, setPayments] = useState([]);
  const [notes, setNotes] = useState([]);
  const [reads, setReads] = useState(() => new Set());
  const [loadErr, setLoadErr] = useState(null);
  const [missing, setMissing] = useState(false); // Auth account exists but its profiles row doesn't
  const [busy, setBusy] = useState(null); // plan id | 'coupon' | 'name' | 'pw'
  const [flash, setFlash] = useState(null);
  const [code, setCode] = useState('');
  const [offer, setOffer] = useState(false); // can claim PLUS free for 1 year
  const [party, setParty] = useState(null); // congratulations: { plan, until, kind, paid }
  const autoBuy = useRef(false);
  const sb = supabase();
  const uid = session.user.id;

  const load = useCallback(async () => {
    if (demo) {
      setAcc(demo.acc);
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
      if (!a) {
        // Never fall back to an old/cached profile: show the restore flow for this Auth account.
        setAcc(null);
        setMissing(true);
        setLoadErr(null);
        return null;
      }
      setMissing(false);
      setAcc(a);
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

  const [period, setPeriod] = useState(() => normPeriod(params().get('period')));
  const [cur, setCurState] = useState(payCurrency);
  const setCur = (c) => (setCurState(c), setPayCurrency(c));
  /** Buying or renewing happens on the checkout page (duration, coupon, order summary, Razorpay). */
  const buy = useCallback(
    async (planId, per = BEST_PERIOD, currency = 'USD') => {
      if (demo) return setFlash({ kind: 'ok', text: `Demo: this opens the checkout for ${PLAN_NAME[planId]}.` });
      setBusy(planId);
      location.href = checkoutUrl(planId, per, currency);
    },
    [demo],
  );

  useEffect(() => {
    const verifiedNow = !!session.user.email_confirmed_at;
    load().then((a) => {
      // Show the free-PLUS card as soon as the account loads — same rule as the server (api/account/welcome.js
      // canClaim): a Free account that never had a plan, not on the older promotion, before the offer ends.
      // The server's answer below still has the last word.
      if (!demo && verifiedNow && a && ['free', 'lionz'].includes(a.plan_id) && !a.plan_expires_at && !a.promo && Date.now() < Date.parse(FREE_YEAR_OFFER_ENDS)) setOffer(true);
      // Arrived from a plan card on the website (?buy=pro) → open checkout once.
      const want = params().get('buy');
      if (a && want && !autoBuy.current && PLAN_USD[want] > 0 && PLAN_TIER[want] >= a.tier) {
        autoBuy.current = true;
        const u = new URL(location.href);
        const per = normPeriod(u.searchParams.get('period'));
        const c = normCurrency(u.searchParams.get('cur') || payCurrency());
        setPeriod(per);
        setCurState(c);
        u.searchParams.delete('buy');
        u.searchParams.delete('period');
        u.searchParams.delete('cur');
        history.replaceState(null, '', u);
        buy(want, per, c);
      }
    });
    if (demo) setOffer(!!params().get('offer') && demo.acc.plan_id === 'free');
    else if (verifiedNow) sendWelcome().then((r) => r && setOffer(!!r.freeYearOffer));
  }, [load, buy, session.user.email_confirmed_at, demo]);

  /** Claim FLARE EDIT PLUS free for the first year (once per account), then celebrate. */
  const claimPlus = async () => {
    setBusy('claim');
    setFlash(null);
    try {
      let until;
      if (demo) {
        until = new Date(Date.now() + 365 * 864e5).toISOString();
        setAcc((a) => ({ ...a, plan_id: 'plus', tier: PLAN_TIER.plus, plan_started_at: new Date().toISOString(), plan_expires_at: until }));
      } else {
        until = (await claimFreePlus()).freeYearUntil;
        await load();
      }
      setOffer(false);
      setParty({ plan: 'plus', until, kind: 'claim' });
    } catch (e) {
      setFlash({ kind: 'error', text: e.message });
      if (/already/i.test(e.message)) setOffer(false);
    } finally {
      setBusy(null);
    }
  };

  const unread = notes.filter((n) => !reads.has(n.id));
  const markRead = async (ids) => {
    const fresh = ids.filter((id) => !reads.has(id));
    if (!fresh.length) return;
    setReads((s) => new Set([...s, ...fresh]));
    await sb.from('notification_reads').upsert(fresh.map((id) => ({ user_id: uid, notification_id: id })), { onConflict: 'user_id,notification_id', ignoreDuplicates: true });
  };

  /** Save a new full name to Supabase (RLS: own row only), then refresh the dashboard. Throws a readable error. */
  const saveName = async (v) => {
    if (demo) {
      setAcc((x) => ({ ...x, full_name: v }));
    } else {
      const { data, error } = await sb.from('profiles').update({ full_name: v }).eq('id', uid).select('full_name').maybeSingle();
      if (error) throw new Error(friendly(error));
      if (!data) throw new Error('Your profile could not be updated. Please sign in again and retry.');
      setAcc((x) => ({ ...x, full_name: data.full_name }));
      await load();
    }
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
    const { error } = await sb.auth.resetPasswordForEmail(acc.email, { redirectTo: `${webOrigin()}/account.html?view=reset` });
    setBusy(null);
    setFlash(error ? { kind: 'error', text: friendly(error) } : { kind: 'ok', text: `We sent a secure password-change link to ${acc.email}.` });
  };

  const applyCode = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy('coupon');
    setFlash(null);
    try {
      const r = await redeemCouponCode(code.trim());
      setCode('');
      await load();
      setParty({ plan: r.plan || 'ultra', until: r.expiresAt, kind: 'code', paid: `Unlocked with an access code${r.months ? ` · ${r.months} ${r.months === 1 ? 'month' : 'months'}` : ''} · nothing was charged.` });
    } catch (err) {
      setFlash({ kind: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const signOut = async () => {
    // If the account was already deleted the server call fails — still clear this browser's session.
    const { error } = await sb.auth.signOut().catch((e) => ({ error: e }));
    if (error) await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    location.href = isDesktop() ? '/account.html?view=signin' : '/';
  };

  const validity = useMemo(() => {
    if (!acc?.plan_expires_at || acc.expired) return null;
    const ms = new Date(acc.plan_expires_at) - Date.now();
    const days = Math.max(0, Math.ceil(ms / 864e5));
    const total = acc.plan_started_at ? (new Date(acc.plan_expires_at) - new Date(acc.plan_started_at)) / 864e5 : 0;
    const span = Math.max(PLAN_DAYS, total, days); // monthly, yearly or coupon period
    return { days, pct: Math.max(4, Math.min(100, (ms / (span * 864e5)) * 100)) };
  }, [acc]);

  const [tab, setTabState] = useState(() => {
    const h = location.hash.slice(1);
    return TABS.some((t) => t[0] === h) ? h : 'overview';
  });
  const [bell, setBell] = useState(() => location.hash === '#notifications');
  const bellRef = useRef(null);
  const setTab = useCallback((t) => {
    setTabState(t);
    setBell(false);
    history.replaceState(null, '', `${location.pathname}${location.search}#${t}`);
    window.scrollTo({ top: 0 });
  }, []);
  useEffect(() => {
    const onHash = () => {
      const h = location.hash.slice(1);
      if (h === 'notifications') setBell(true);
      else if (TABS.some((t) => t[0] === h)) setTabState(h);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (!bell) return;
    const away = (e) => bellRef.current && !bellRef.current.contains(e.target) && setBell(false);
    const esc = (e) => e.key === 'Escape' && setBell(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [bell]);

  if (!acc && missing) return <RestoreProfile session={session} onRestored={load} onSignOut={signOut} />;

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
  const paid = current.usd > 0;
  const promo = acc.promo || null; // plan comes from a running promotion (e.g. PLUS free for a year)
  const permanent = paid && !acc.plan_expires_at && !promo; // administrator access — never expires
  const verified = !!session.user.email_confirmed_at;
  const short = (p) => p.name.replace('FLARE EDIT', '').trim() || 'FREE';
  const providers = (session.user.app_metadata?.providers || [session.user.app_metadata?.provider || 'email']).map((p) => (p === 'google' ? 'Google' : 'Email & password')).join(' · ');
  const upgrades = PLANS.filter((p) => p.tier > current.tier && p.usd > 0);
  const paidRows = payments.filter((p) => p.status === 'paid');
  const totalsBy = paidRows.reduce((m, p) => ({ ...m, [p.currency || 'INR']: (m[p.currency || 'INR'] || 0) + (p.amount_paise || 0) }), {});
  const totalPaid = Object.entries(totalsBy).map(([c, v]) => fmtMoney(v, c)).join(' + ') || fmtUSD(0).replace('Free', '$0');
  const priceAt = (p) => perMonthIn(p.id, 'm1', cur); // regular 1-month price
  const periodToggle = (
    <div className="fed-toggles">
      <div className="prc-period fed-period" role="tablist" aria-label="Payment currency">
        {['USD', 'INR'].map((k) => (
          <button key={k} type="button" role="tab" aria-selected={cur === k} className={cur === k ? 'is-on' : ''} onClick={() => setCur(k)} title={PAY_METHODS[k]}>
            {k === 'USD' ? 'USD $' : 'INR ₹'}
          </button>
        ))}
      </div>
    </div>
  );
  const METHOD = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', emi: 'EMI', coupon: 'Access code' };
  const PAY_WORD = { paid: 'Payment received', failed: 'Payment failed', created: 'Checkout started', refunded: 'Refunded' };

  const recent = [
    ...payments.map((p) => ({
      id: `p${p.id}`,
      at: p.paid_at || p.created_at,
      icon: I.card,
      title: `${PAY_WORD[p.status] || p.status} · ${PLAN_NAME[p.plan_id]}`,
      meta: fmtMoney(p.amount_paise, p.currency),
      go: () => setTab('payments'),
    })),
    ...notes.map((n) => ({ id: `n${n.id}`, at: n.created_at, icon: I.bell, title: n.title, meta: reads.has(n.id) ? '' : 'New', go: () => setBell(true) })),
  ]
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 5);

  /* ---------- shared pieces (plain JSX, not components, so inputs keep focus) ---------- */
  const planCard = (
    <section className="fed-card fed-plan" aria-labelledby="fed-plan-h">
      <div className="fed-plan__head">
        <span className="fed-eyebrow">Current plan</span>
        <span className="fed-chip fed-chip--ok">Active</span>
      </div>
      <h2 id="fed-plan-h" className="fed-plan__name">
        {current.name}
      </h2>
      <p className="fed-plan__ed">{current.edition}</p>
      <dl className="fed-facts">
        <div>
          <dt>Price</dt>
          <dd>{promo ? `Free until ${fmtDate(promo.ends_at)}` : permanent ? 'Permanent access' : paid ? `From ${fmtIn(perMonthIn(current.id, BEST_PERIOD, cur), cur)} / month (48 months) · ${fmtIn(perMonthIn(current.id, 'm1', cur), cur)} for 1 month` : 'Free forever'}</dd>
        </div>
        <div>
          <dt>{paid && !promo ? 'Started' : 'Member since'}</dt>
          <dd>{fmtDate(paid && !promo ? acc.plan_started_at : acc.created_at)}</dd>
        </div>
        <div>
          <dt>Valid until</dt>
          <dd>{paid && !permanent ? fmtDate(acc.plan_expires_at) : 'No expiry'}</dd>
        </div>
      </dl>
      {validity && (
        <div className="fed-validity">
          <div>
            <span>
              <b>{validity.days}</b> {validity.days === 1 ? 'day' : 'days'} left
            </span>
            <span>{fmtDate(acc.plan_expires_at)}</span>
          </div>
          <i>
            <s style={{ width: `${validity.pct}%` }} />
          </i>
        </div>
      )}
      <div className="fed-actions">
        <a className="lp-btn lp-btn--accent lp-btn--sm" href={`/editor.html?v=${current.id}`} aria-label={`Enter Studio — open the ${current.name} editor`}>
          ENTER STUDIO
          <Svg d={I.arrow} size={14} />
        </a>
        {permanent ? null : promo ? (
          <button className="lp-btn lp-btn--dark lp-btn--sm" onClick={() => setTab('subscription')}>
            See upgrade options
          </button>
        ) : paid ? (
          <button className="lp-btn lp-btn--dark lp-btn--sm" disabled={!!busy || !verified} onClick={() => buy(current.id, period, cur)}>
            {busy === current.id ? 'Opening checkout…' : `Renew · from ${fmtIn(perMonthIn(current.id, BEST_PERIOD, cur), cur)} / month`}
          </button>
        ) : (
          <button className="lp-btn lp-btn--dark lp-btn--sm" onClick={() => setTab('subscription')}>
            See upgrade options
          </button>
        )}
      </div>
    </section>
  );

  const profileRows = (
    <dl className="fed-kv">
      <div>
        <dt>Email</dt>
        <dd>
          <span className="fed-trunc">{acc.email}</span>
          {verified ? <span className="fed-chip fed-chip--ok">Verified</span> : <span className="fed-chip fed-chip--warn">Unverified</span>}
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
  );

  const notesList = notes.length ? (
    <ul className="fed-notes">
      {notes.map((n) => (
        <li key={n.id} className={reads.has(n.id) ? '' : 'is-unread'}>
          <a
            href={n.link || '#'}
            onClick={(e) => {
              markRead([n.id]);
              if (!n.link || n.link.startsWith('/account.html') || n.link.startsWith('#')) e.preventDefault();
            }}
          >
            <span className="fed-notes__kind">{n.user_id ? n.kind : n.kind === 'feature' ? 'New feature' : 'Announcement'}</span>
            <b>{n.title}</b>
            {n.body && <span className="fed-notes__body">{n.body}</span>}
            <time dateTime={n.created_at}>{fmtDateTime(n.created_at)}</time>
          </a>
        </li>
      ))}
    </ul>
  ) : (
    <p className="fed-empty">You’re all caught up.</p>
  );

  /* ---------- pages ---------- */
  const overview = (
    <>
      <div className="fed-grid">
        {planCard}
        <section className="fed-card fed-me" aria-labelledby="fed-me-h">
          <span className="fed-eyebrow" id="fed-me-h">
            Account
          </span>
          <div className="fed-id">
            <span className="fed-avatar fed-avatar--lg">{acc.avatar_url ? <img src={acc.avatar_url} alt="" referrerPolicy="no-referrer" /> : initial}</span>
            <span>
              <b>{displayName}</b>
              <small>{short(current)} plan</small>
            </span>
          </div>
          {profileRows}
          <button className="fed-textbtn" onClick={() => setTab('settings')}>
            Manage settings <Svg d={I.arrow} size={13} />
          </button>
        </section>
      </div>

      <ProjectsCard userId={session.user.id} version={current.id} />

      <section className="fed-card" aria-labelledby="fed-act-h">
        <div className="fed-cardhead">
          <h2 id="fed-act-h">Recent activity</h2>
        </div>
        {recent.length ? (
          <ul className="fed-list">
            {recent.map((r) => (
              <li key={r.id}>
                <button onClick={r.go}>
                  <span className="fed-ico">
                    <Svg d={r.icon} size={15} />
                  </span>
                  <span className="fed-list__txt">
                    <b>{r.title}</b>
                    <small>{fmtDateTime(r.at)}</small>
                  </span>
                  {r.meta && <span className={`fed-list__meta ${r.meta === 'New' ? 'is-new' : ''}`}>{r.meta}</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="fed-empty">Your payments and account updates will appear here.</p>
        )}
      </section>
    </>
  );

  const subscription = (
    <>
      {planCard}
      <section className="fed-card fed-pricing" aria-labelledby="fed-up-h">
        <header className="fed-pricing__head">
          <div>
            <h2 id="fed-up-h">{permanent ? 'Your plans' : upgrades.length ? 'Upgrade your plan' : 'Plans & renewal'}</h2>
            <p>
              Choose 1, 10, 20 or 48 months at checkout — paid once, never auto-renewed. Monthly prices below are for 48 months. PLUS and PRO include 1 extra year free ·{' '}
              {cur === 'INR' ? 'charged in INR (incl. GST)' : 'charged in USD'} via {PAY_METHODS[cur]} · renewing adds the time to what you have left.
            </p>
          </div>
          {periodToggle}
        </header>

        <ul className="fed-tiers">
          {PLANS.map((p) => {
            const isCurrent = p.id === current.id;
            const isUp = !permanent && p.tier > current.tier && p.usd > 0;
            const price = priceAt(p);
            return (
              <li key={p.id} className={`${isCurrent ? 'is-current' : ''} ${p.id === 'ultra' ? 'is-top' : ''}`}>
                <span className="fed-plans__meter" aria-hidden="true">
                  {[1, 2, 3, 4].map((t) => (
                    <i key={t} className={t <= p.tier ? 'is-on' : ''} />
                  ))}
                </span>
                <span className="fed-tiers__name">
                  <b>{p.name}</b>
                  <small>{p.edition}</small>
                </span>
                <span className="fed-tiers__price">
                  {promo && p.usd && p.tier <= current.tier ? (
                    <>
                      <b>
                        <s className="fed-was">{fmtIn(price, cur)}</s>
                        {cur === 'INR' ? '₹0' : '$0'}
                      </b>
                      <small>Free until {fmtDate(promo.ends_at)}</small>
                      <small className="fed-tiers__alt">V2 – Free for 1 Year</small>
                    </>
                  ) : p.usd ? (
                    <>
                      <b>
                        <s className="fed-was">{fmtIn(perMonthIn(p.id, 'm1', cur), cur)}</s>
                        {fmtIn(perMonthIn(p.id, BEST_PERIOD, cur), cur)}
                        <small> / month</small>
                      </b>
                      <small>
                        48 months · {fmtIn(priceIn(p.id, BEST_PERIOD, cur), cur)} once · save {dealIn(p.id, BEST_PERIOD, cur)?.pct}%
                      </small>
                      <small className="fed-tiers__alt">{BONUS_DAYS[p.id] ? '+1 year free · ' : ''}or 1 month for {fmtIn(perMonthIn(p.id, 'm1', cur), cur)}</small>
                    </>
                  ) : (
                    <>
                      <b>Free</b>
                      <small>forever</small>
                    </>
                  )}
                </span>
                <span className="fed-tiers__act">
                  {isCurrent ? (
                    <span className="fed-chip fed-chip--ok">{promo ? 'Free · Current' : 'Current'}</span>
                  ) : isUp ? (
                    <button className="lp-btn lp-btn--accent lp-btn--sm" disabled={!!busy || !verified} onClick={() => buy(p.id, period, cur)}>
                      {busy === p.id ? 'Opening…' : 'Upgrade'}
                    </button>
                  ) : (
                    <span className="fed-chip">Included</span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>

        <form className="fed-coupon" onSubmit={applyCode}>
          <label htmlFor="fed-coupon-code">
            <b>Have an access code?</b>
            <span>Access codes unlock a FLARE EDIT plan for free. Discount codes are entered at checkout.</span>
          </label>
          <div>
            <input id="fed-coupon-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter coupon code" autoComplete="off" spellCheck={false} />
            <button className="lp-btn lp-btn--dark lp-btn--sm" disabled={busy === 'coupon' || !code.trim() || !verified}>
              {busy === 'coupon' ? 'Checking…' : 'Apply'}
            </button>
          </div>
        </form>
      </section>
    </>
  );

  const paymentsPage = (
    <section className="fed-card" aria-labelledby="fed-pay-h">
      <div className="fed-cardhead">
        <h2 id="fed-pay-h">Payment history</h2>
        <p>
          {paidRows.length} successful · {totalPaid} total · secured by Razorpay
        </p>
      </div>
      {payments.length ? (
        <div className="fed-table-wrap">
          <table className="fed-table">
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
                  <td data-l="Date">{fmtDateTime(p.paid_at || p.created_at)}</td>
                  <td data-l="Plan">{PLAN_NAME[p.plan_id]}</td>
                  <td data-l="Amount">
                    <span>
                      {fmtMoney(p.amount_paise, p.currency)}
                      {p.method && <small> · {METHOD[p.method] || p.method}</small>}
                    </span>
                  </td>
                  <td data-l="Status">
                    <StatusPill status={p.status} />
                  </td>
                  <td data-l="Receipt" className="fed-mono" title={p.razorpay_payment_id || p.failure_reason || ''}>
                    {p.receipt_no || (p.status === 'failed' ? p.failure_reason || '—' : '—')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="fed-empty">No payments yet. Upgrades and renewals will appear here with their receipts.</p>
      )}
    </section>
  );

  const settings = (
    <section className="fed-card fed-settings">
      <div className="fed-set">
        <div className="fed-set__label">
          <h2>Profile</h2>
          <p>Your name and sign-in details.</p>
        </div>
        <div className="fed-set__body">
          <dl className="fed-kv">
            <div>
              <dt>Full name</dt>
              <dd>
                <ProfileName key={acc.id} value={acc.full_name || ''} onSave={saveName} />
              </dd>
            </div>
          </dl>
          {profileRows}
        </div>
      </div>
      <div className="fed-set">
        <div className="fed-set__label">
          <h2>Email preferences</h2>
          <p>Choose what we send to {acc.email}.</p>
        </div>
        <div className="fed-set__body">
          <div className="fed-pref">
            <span>
              <b>Product updates</b>
              <small>New features and announcements. Receipts are always sent.</small>
            </span>
            <button className={`fed-switch ${acc.email_updates ? 'is-on' : ''}`} role="switch" aria-checked={!!acc.email_updates} aria-label="Product updates by email" onClick={toggleUpdates}>
              <i />
            </button>
          </div>
        </div>
      </div>
      <div className="fed-set">
        <div className="fed-set__label">
          <h2>Security</h2>
          <p>Password and session.</p>
        </div>
        <div className="fed-set__body fed-actions">
          <button className="lp-btn lp-btn--dark lp-btn--sm" onClick={changePassword} disabled={busy === 'pw'}>
            {busy === 'pw' ? 'Sending link…' : 'Change password'}
          </button>
          <button className="lp-btn lp-btn--dark lp-btn--sm" onClick={signOut}>
            Sign out
          </button>
        </div>
      </div>
    </section>
  );

  const head = {
    overview: [`Welcome back, ${first}`, 'Your plan and account at a glance.'],
    subscription: ['Subscription', 'Your plan, expiry, renewal and upgrades.'],
    payments: ['Payments', 'Every payment and receipt for your account.'],
    settings: ['Settings', 'Profile, email preferences and security.'],
  }[tab];

  return (
    <div className="fed">
      <header className="fed-nav">
        <div className="fed-nav__bar">
          <a className="fed-brand" href="/">
            <img className="fe-logo" src="/brand/flare-edit-icon-64.png" alt="" width="24" height="24" />
            FLARE EDIT
          </a>
          <nav className="fed-tabs" aria-label="Account">
            {TABS.map(([id, label]) => (
              <button key={id} className={tab === id ? 'is-on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </nav>
          <div className="fed-nav__end">
            <div className="fed-bell" ref={bellRef}>
              <button className={`fed-iconbtn ${bell ? 'is-on' : ''}`} onClick={() => setBell((b) => !b)} aria-haspopup="dialog" aria-expanded={bell} aria-label={`Notifications, ${unread.length} unread`}>
                <Svg d={I.bell} size={17} />
                {unread.length > 0 && <b>{unread.length}</b>}
              </button>
              {bell && (
                <div className="fed-pop" role="dialog" aria-label="Notifications">
                  <div className="fed-pop__head">
                    <b>Notifications</b>
                    {unread.length > 0 && (
                      <button className="fed-textbtn" onClick={() => markRead(unread.map((n) => n.id))}>
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notesList}
                </div>
              )}
            </div>
            <a className="lp-btn lp-btn--accent fed-nav__cta" href={`/editor.html?v=${current.id}`} aria-label="Enter Studio — open the editor">
              ENTER STUDIO
            </a>
            <button className="fed-avatar" onClick={() => setTab('settings')} aria-label="Settings" title={displayName}>
              {acc.avatar_url ? <img src={acc.avatar_url} alt="" referrerPolicy="no-referrer" /> : initial}
            </button>
          </div>
        </div>
      </header>

      <main className="fed-main">
        <header className="fed-head">
          <h1 className="lp-h2">
            {head[0]}
            <br />
            <span className="lp-mute">{head[1]}</span>
          </h1>
        </header>
        {!verified && <Notice msg={{ kind: 'warn', text: 'Verify your email address to purchase plans. Check your inbox for the link.' }} />}
        {acc.promo && <Notice msg={{ kind: 'info', text: `V2 – Free for 1 Year: ${current.name} is free on your account until ${fmtDate(acc.promo.ends_at)}. We’ll remind you before it ends — nothing is ever charged automatically.` }} />}
        {acc.expired && <Notice msg={{ kind: 'warn', text: `Your ${PLAN_NAME[acc.paid_plan_id]} plan expired on ${fmtDate(acc.plan_expires_at)}. You’re on the Free plan — renew to get every feature back.` }} />}
        <Notice msg={flash} />
        {offer && <ClaimPlus name={first} busy={busy === 'claim'} disabled={!verified} onClaim={claimPlus} />}
        <div className="fed-page" key={tab}>
          {tab === 'overview' ? overview : tab === 'subscription' ? subscription : tab === 'payments' ? paymentsPage : settings}
        </div>
        <footer className="fed-legal">
          <LegalLinks />
        </footer>
      </main>
      {party && <Celebrate {...party} name={first} onClose={() => setParty(null)} />}
    </div>
  );
}

/** Dashboard card: claim FLARE EDIT PLUS free for the first year (shown until it's claimed). */
function ClaimPlus({ name, busy, disabled, onClaim }) {
  return (
    <section className="fed-claim" aria-labelledby="fed-claim-t">
      <span className="fed-claim__icon" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z" /></svg>
      </span>
      <div className="fed-claim__text">
        <span className="fed-claim__eyebrow">A gift for you{name ? `, ${name}` : ''}</span>
        <h2 id="fed-claim-t">Claim FLARE EDIT PLUS — free for 1 year</h2>
        <p>Cinematic transitions, premium animated titles, advanced effects, keyframes and colour grading — unlocked for 365 days. One click, no card, nothing is ever charged.</p>
      </div>
      <button className="fed-claim__btn" onClick={onClaim} disabled={busy || disabled} title={disabled ? 'Verify your email address first' : undefined}>
        {busy ? 'Claiming…' : 'Claim free PLUS'}
        {!busy && <span aria-hidden="true"> →</span>}
      </button>
    </section>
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
  const paidPlan = plan !== 'free' && plan !== 'lionz';
  return {
    session: { user: { id: 'demo', email_confirmed_at: d(40), app_metadata: { providers: ['google'] } } },
    acc: { id: 'demo', full_name: 'Demo Creator', email: 'creator@example.com', plan_id: plan, tier: PLAN_TIER[plan], plan_started_at: paidPlan ? d(12) : null, plan_expires_at: paidPlan ? d(12 - PLAN_DAYS) : null, expired: false, created_at: d(60), email_updates: true },
    payments: [
      { id: 1, plan_id: plan === 'free' || plan === 'lionz' ? 'plus' : plan, amount_paise: 300, status: 'paid', receipt_no: 'FE-2026-0142', method: 'upi', created_at: d(12), paid_at: d(12) },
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
    return v === 'dashboard' || v === 'checkout' || AUTH_VIEWS.includes(v) ? v : 'signin';
  });
  const [session, setSession] = useState(undefined); // undefined = still loading
  const [pendingEmail, setPendingEmail] = useState('');
  const [prefill, setPrefill] = useState(''); // email carried between Sign In ⇄ Sign Up
  const recovering = useRef(false);

  const go = useCallback((v, email) => {
    if (typeof email === 'string') setPrefill(email);
    setView(v);
    const u = new URL(location.href);
    u.searchParams.set('view', v);
    ['code', 'error', 'error_code', 'error_description'].forEach((k) => u.searchParams.delete(k));
    history.replaceState(null, '', u);
    window.scrollTo(0, 0);
  }, []);

  // Supabase Auth is the source of truth: the stored session counts only once getUser() confirms the
  // user still exists, and it's re-checked on every auth event, on tab focus and every minute.
  useEffect(() => {
    if (!authConfigured()) return setSession(null);
    return watchAuth((s, event) => {
      if (event === 'PASSWORD_RECOVERY') {
        recovering.current = true;
        go('reset');
      }
      setSession(s || null);
    });
  }, [go]);

  // Signed in on an auth page → continue to ?next= or the dashboard. Signed out on the dashboard → sign in.
  useEffect(() => {
    if (session === undefined) return;
    if (session && ['signin', 'signup', 'verify'].includes(view)) {
      const next = afterSignIn();
      if (next) location.replace(next);
      else go('dashboard');
    } else if (!session && view === 'dashboard') {
      go('signin');
    } else if (!session && view === 'checkout' && !(import.meta.env.DEV && params().get('demo') === '1')) {
      // Sign in (or create an account) first, then come straight back to this cart.
      const u = new URL(location.href);
      const back = `/account.html?view=checkout&plan=${encodeURIComponent(u.searchParams.get('plan') || 'ultra')}&period=${encodeURIComponent(u.searchParams.get('period') || 'm48')}&cur=${encodeURIComponent(u.searchParams.get('cur') || 'USD')}`;
      u.searchParams.set('next', back);
      history.replaceState(null, '', u);
      go('signup');
    }
  }, [session, view, go]);

  useEffect(() => {
    document.title = `${{ signin: 'Sign in', signup: 'Create account', verify: 'Verify your email', forgot: 'Reset password', reset: 'New password', dashboard: 'Dashboard', checkout: 'Checkout' }[view]} — FLARE EDIT by FLAMESONE`;
  }, [view]);

  const urlError = params().get('error_description');

  // Local preview of the dashboard with sample data (dev server only — removed from production builds).
  // Local preview of the checkout (dev server only): no sign-in, no server, no payment.
  if (import.meta.env.DEV && params().get('view') === 'checkout' && params().get('demo') === '1') return <Checkout session={demoData().session} demo />;
  if (import.meta.env.DEV && params().get('view') === 'demo') return (
      <DashboardBoundary>
        <Dashboard session={demoData().session} demo={demoData()} />
      </DashboardBoundary>
    );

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

  if (view === 'checkout' && session)
    return (
      <DashboardBoundary key={`co-${session.user.id}`}>
        <Checkout session={session} />
      </DashboardBoundary>
    );

  if (view === 'dashboard' && session)
    return (
      <DashboardBoundary key={session.user.id}>
        <Dashboard session={session} />
      </DashboardBoundary>
    );

  return (
    <AuthShell>
      {urlError && <Notice msg={{ kind: 'error', text: urlError.replace(/\+/g, ' ') }} />}
      {view === 'signup' ? (
        <SignUp key={`up-${prefill}`} go={go} setPendingEmail={setPendingEmail} prefill={prefill} />
      ) : view === 'verify' ? (
        <Verify go={go} email={pendingEmail} />
      ) : view === 'forgot' ? (
        <Forgot go={go} />
      ) : view === 'reset' ? (
        <Reset go={go} session={session} />
      ) : (
        <SignIn key={`in-${prefill}`} go={go} prefill={prefill} />
      )}
    </AuthShell>
  );
}
