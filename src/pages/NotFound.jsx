import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: 'var(--bg-0)',
        color: 'var(--fg-0)',
        padding: 24,
      }}
    >
      <div style={{ textAlign: 'center', maxWidth: 420 }}>
        <div className="mono" style={{ fontSize: 11, color: 'var(--fg-3)', letterSpacing: '0.12em' }}>
          404
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em', margin: '10px 0 8px' }}>
          No table at this address.
        </h1>
        <p style={{ fontSize: 14, color: 'var(--fg-2)', lineHeight: 1.6, margin: '0 0 22px' }}>
          The page you asked for isn’t part of this build.
        </p>
        <Link to="/" className="btn btn--primary focusable" style={{ height: 36, padding: '0 18px', textDecoration: 'none' }}>
          Back to the start
        </Link>
      </div>
    </main>
  );
}
