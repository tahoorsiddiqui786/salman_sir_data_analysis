import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext.jsx';
import { ThemeToggle } from '../lib/ThemeContext.jsx';
import Icon from '../components/Icon.jsx';
import { AsideShot } from './ProductShot.jsx';
import './marketing.css';

/* ============================================================================
   Sign in. The trial credentials are surfaced, not hidden — friction here buys
   nothing, and a demo nobody can get into is a demo nobody sees.
   ========================================================================= */

export default function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const dest = location.state?.from || '/app';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [state, setState] = useState('idle'); // idle | busy | done

  const validate = (u, p) => {
    const e = {};
    if (!u.trim()) e.username = 'Enter your username.';
    if (!p) e.password = 'Enter your password.';
    return e;
  };

  const submit = async (e, creds) => {
    e?.preventDefault();
    const u = creds?.username ?? username;
    const p = creds?.password ?? password;
    const found = validate(u, p);
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length) return;

    setState('busy');
    try {
      await signIn(u, p);
      setState('done');
      setTimeout(() => navigate(dest, { replace: true }), 240);
    } catch (err) {
      setState('idle');
      setFormError(err.message || 'Could not sign you in.');
    }
  };

  const useTrial = () => {
    setUsername('ADMIN');
    setPassword('ADMIN');
    setErrors({});
    submit(null, { username: 'ADMIN', password: 'ADMIN' });
  };

  return (
    <div className="mk auth">
      <div className="auth__main">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Link to="/" className="mknav__brand focusable" style={{ marginRight: 0 }}>
            <span className="mknav__glyph">▤</span>
            Data Prep Studio
          </Link>
          <span style={{ flex: 1 }} />
          <ThemeToggle />
        </div>

        <div className="auth__center">
          <div className="auth__card">
            <div className="auth__inner">
              <h1 className="auth__title">Sign in</h1>
              <p className="auth__sub">Pick up where your last session left off.</p>

              <div className="trial">
                <span style={{ color: 'var(--accent)', marginTop: 2 }}>
                  <Icon name="wand" size={16} />
                </span>
                <div className="trial__body">
                  <strong style={{ color: 'var(--fg-0)', fontWeight: 600 }}>Trial access</strong> — sign in with{' '}
                  <code>ADMIN</code> / <code>ADMIN</code> to explore a fully populated workspace.
                  <div style={{ marginTop: 10 }}>
                    <button type="button" className="mkbtn mkbtn--ghost mkbtn--sm focusable" onClick={useTrial}>
                      Use trial credentials
                    </button>
                  </div>
                </div>
              </div>

              <form onSubmit={submit} noValidate>
                <div className="f">
                  <label className="f__label" htmlFor="username">Username</label>
                  <input
                    id="username"
                    name="username"
                    className={`f__input focusable${errors.username ? ' is-bad shake' : ''}`}
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    aria-invalid={!!errors.username}
                    aria-describedby={errors.username ? 'username-err' : undefined}
                  />
                  {errors.username && <span className="f__err" id="username-err">{errors.username}</span>}
                </div>

                <div className="f">
                  <label className="f__label" htmlFor="password">Password</label>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    className={`f__input focusable${errors.password ? ' is-bad shake' : ''}`}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? 'password-err' : undefined}
                  />
                  {errors.password && <span className="f__err" id="password-err">{errors.password}</span>}
                </div>

                <div aria-live="polite">
                  {formError && (
                    <div
                      className="shake"
                      style={{
                        display: 'flex',
                        gap: 9,
                        padding: '10px 12px',
                        borderRadius: 9,
                        background: 'color-mix(in oklab, var(--q-mismatch) 10%, transparent)',
                        border: '1px solid var(--q-mismatch)',
                        color: 'var(--q-mismatch)',
                        fontSize: 13,
                        marginBottom: 16,
                      }}
                    >
                      {formError}
                    </div>
                  )}
                </div>

                <button type="submit" className="authbtn focusable" disabled={state !== 'idle'}>
                  {state === 'busy' && <span className="spinner" />}
                  {state === 'done' && <Icon name="check" size={16} />}
                  {state === 'idle' ? 'Sign in' : state === 'busy' ? 'Signing in…' : 'Signed in'}
                </button>
              </form>

              <p className="formnote">
                No account? <Link to="/signup" className="focusable">Create one</Link> — it starts empty so you can walk
                the first-run flow.
              </p>
            </div>
          </div>
        </div>
      </div>

      <aside className="auth__aside">
        <div className="auth__asideBg" aria-hidden="true" />
        <div style={{ maxWidth: 460 }}>
          <div className="sec__kicker">Waiting for you</div>
          <h2 style={{ fontSize: 30, fontWeight: 600, letterSpacing: '-0.025em', lineHeight: 1.15, margin: '0 0 14px' }}>
            Your columns, profiled before you touch a thing.
          </h2>
          <p style={{ fontSize: 15, color: 'var(--fg-1)', lineHeight: 1.6, margin: '0 0 28px' }}>
            Nulls, type mismatches and distributions are computed at ingest. Nothing is dropped — it’s flagged, and you
            decide.
          </p>
          <AsideShot />
        </div>
      </aside>
    </div>
  );
}
