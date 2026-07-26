import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '../lib/ThemeContext.jsx';
import { useAuth } from '../lib/AuthContext.jsx';
import { useMagnetic } from '../lib/hooks.js';

/** Sticky nav. The hairline appears only once you've scrolled past the hero's
    first 40px, so the page opens flush and gains structure as you move. */
export function MarketingNav() {
  const [stuck, setStuck] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    const on = () => setStuck(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <header className={`mknav${stuck ? ' is-stuck' : ''}`}>
      <div className="mknav__inner">
        <Link to="/" className="mknav__brand focusable">
          <span className="mknav__glyph">▤</span>
          Data Prep Studio
        </Link>

        <nav className="mknav__links" aria-label="Page sections">
          <a className="mknav__link focusable" href="#product">Product</a>
          <a className="mknav__link focusable" href="#how">How it works</a>
          <a className="mknav__link focusable" href="#operations">Operations</a>
          <a className="mknav__link focusable" href="#security">Security</a>
        </nav>

        <span style={{ flex: 1 }} />
        <ThemeToggle />
        {user ? (
          <Link to="/app" className="mkbtn mkbtn--primary mkbtn--sm focusable">Open the app</Link>
        ) : (
          <>
            <Link to="/login" className="mknav__link focusable">Sign in</Link>
            <Link to="/signup" className="mkbtn mkbtn--primary mkbtn--sm focusable">Start free trial</Link>
          </>
        )}
      </div>
    </header>
  );
}

/** Primary CTA with the magnetic pull. Kept to <=6px of travel — more than
    that stops reading as physics and starts reading as a gimmick. */
export function MagneticLink({ to, children, className = 'mkbtn mkbtn--primary focusable', ...rest }) {
  const ref = useMagnetic();
  return (
    <Link ref={ref} to={to} className={className} {...rest}>
      {children}
    </Link>
  );
}

export function MarketingFooter() {
  return (
    <footer className="mkfoot">
      <div className="mk__wrap">
        <div className="mkfoot__row">
          <Link to="/" className="mknav__brand focusable" style={{ marginRight: 0 }}>
            <span className="mknav__glyph">▤</span>
            Data Prep Studio
          </Link>
          <span style={{ flex: 1 }} />
          <Link className="mknav__link focusable" to="/login">Sign in</Link>
          <Link className="mknav__link focusable" to="/signup">Create account</Link>
          <Link className="mknav__link focusable" to="/foundations">Design system</Link>
        </div>
        <div
          className="mono"
          style={{
            marginTop: 22,
            paddingTop: 20,
            borderTop: '1px solid var(--border)',
            fontSize: 12,
            color: 'var(--fg-3)',
            display: 'flex',
            gap: 18,
            flexWrap: 'wrap',
          }}
        >
          <span>self-hosted</span>
          <span>·</span>
          <span>no external calls</span>
          <span>·</span>
          <span>air-gap ready</span>
          <span style={{ flex: 1 }} />
          <span>Demo build · trial credentials ADMIN / ADMIN</span>
        </div>
      </div>
    </footer>
  );
}
