import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext.jsx';
import { ThemeToggle } from '../lib/ThemeContext.jsx';
import Icon from '../components/Icon.jsx';
import './marketing.css';

/* ============================================================================
   Create account. A fresh account deliberately starts with no datasets, which
   is what puts Overview into its first-run state — the empty path is a real
   part of the product, not an afterthought.
   ========================================================================= */

const STEPS = [
  { icon: 'upload', title: 'Upload & profile', desc: 'Types inferred, nulls counted, nothing dropped' },
  { icon: 'sliders', title: 'Prep & explore', desc: 'Clean, cast, filter, join — every step recorded' },
  { icon: 'save', title: 'Save & reuse', desc: 'Materialize a dataset or save the recipe as a workflow' },
];

export default function Signup() {
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', email: '', username: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [state, setState] = useState('idle');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Tell us what to call you.';
    if (!form.email.trim()) e.email = 'Enter an email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'That doesn’t look like an email address.';
    if (!form.username.trim()) e.username = 'Pick a username.';
    else if (form.username.trim().length < 3) e.username = 'At least 3 characters.';
    if (!form.password) e.password = 'Choose a password.';
    else if (form.password.length < 8) e.password = 'At least 8 characters.';
    return e;
  };

  const submit = async (e) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length) return;

    setState('busy');
    try {
      await signUp({ ...form, username: form.username.trim(), email: form.email.trim() });
      setState('done');
      setTimeout(() => navigate('/app', { replace: true }), 240);
    } catch (err) {
      setState('idle');
      setFormError(err.message || 'Could not create the account.');
    }
  };

  /* `hint` / `hintId` are ours, not the input's — keep them out of the DOM. */
  const field = (key, label, { hint, hintId, ...inputProps } = {}) => (
    <div className="f">
      <label className="f__label" htmlFor={key}>{label}</label>
      <input
        id={key}
        name={key}
        className={`f__input focusable${errors[key] ? ' is-bad shake' : ''}`}
        value={form[key]}
        onChange={set(key)}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `${key}-err` : hintId}
        {...inputProps}
      />
      {errors[key] && <span className="f__err" id={`${key}-err`}>{errors[key]}</span>}
      {!errors[key] && hint && <span className="f__hint" id={hintId}>{hint}</span>}
    </div>
  );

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
              <h1 className="auth__title">Create your account</h1>
              <p className="auth__sub">Starts empty — you’ll land on the first-run flow with a file to upload.</p>

              <form onSubmit={submit} noValidate>
                {field('name', 'Full name', { autoComplete: 'name' })}
                {field('email', 'Email', { type: 'email', autoComplete: 'email' })}
                {field('username', 'Username', { autoComplete: 'username' })}
                {field('password', 'Password', {
                  type: 'password',
                  autoComplete: 'new-password',
                  hint: 'At least 8 characters.',
                  hintId: 'password-hint',
                })}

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
                  {state === 'idle' ? 'Create account' : state === 'busy' ? 'Creating…' : 'Account created'}
                </button>
              </form>

              <p className="formnote">
                Just want to look around?{' '}
                <Link to="/login" className="focusable">Sign in with ADMIN / ADMIN</Link>.
              </p>
            </div>
          </div>
        </div>
      </div>

      <aside className="auth__aside">
        <div className="auth__asideBg" aria-hidden="true" />
        <div style={{ maxWidth: 440 }}>
          <div className="sec__kicker">What happens next</div>
          <h2 style={{ fontSize: 30, fontWeight: 600, letterSpacing: '-0.025em', lineHeight: 1.15, margin: '0 0 26px' }}>
            Three steps from a raw file to something you can trust.
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {STEPS.map((s, i) => (
              <div
                key={s.title}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '14px 16px',
                  borderRadius: 12,
                  background: 'var(--bg-2)',
                  border: '1px solid var(--border)',
                }}
              >
                <span
                  className="card__glyph"
                  style={{ width: 34, height: 34, background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Icon name={s.icon} size={16} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{s.title}</div>
                  <div style={{ fontSize: 13, color: 'var(--fg-2)' }}>{s.desc}</div>
                </div>
                <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)' }}>0{i + 1}</span>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
