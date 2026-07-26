import { useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { ThemeToggle } from '../lib/ThemeContext.jsx';
import { useAuth } from '../lib/AuthContext.jsx';
import { Popover, MenuItem } from '../components/ui.jsx';
import { useTheme } from '../lib/ThemeContext.jsx';

/**
 * The 44px bar at the top of every app screen. `left` is screen-specific
 * (dataset switcher, mode toggle, stage buttons); everything from the spacer
 * rightwards is shared.
 */
export default function CommandBar({ title, left, right, onOpenPalette }) {
  const { user, signOut } = useAuth();
  const { reduced, setReduced } = useTheme();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(null);
  const avatarRef = useRef(null);

  const initials = (user?.name || user?.username || '?')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="cmdbar">
      <span className="cmdbar__mark" />
      <span className="cmdbar__title">{title}</span>

      <span className="cmdbar__rule" />
      <nav className="navtabs" aria-label="Sections">
        <NavLink to="/app" end className={({ isActive }) => (isActive ? 'is-active focusable' : 'focusable')}>
          Overview
        </NavLink>
        <NavLink to="/app/prep" className={({ isActive }) => (isActive ? 'is-active focusable' : 'focusable')}>
          Prep canvas
        </NavLink>
        <NavLink to="/app/workspace" className={({ isActive }) => (isActive ? 'is-active focusable' : 'focusable')}>
          Workspace
        </NavLink>
        <NavLink to="/app/library" className={({ isActive }) => (isActive ? 'is-active focusable' : 'focusable')}>
          Library
        </NavLink>
      </nav>

      {left}
      <span className="cmdbar__spacer" />
      {right}

      <button type="button" className="cmdbar__search focusable" onClick={onOpenPalette}>
        <span>Search &amp; run</span>
        <kbd>⌘K</kbd>
      </button>

      <ThemeToggle />

      <button
        type="button"
        ref={avatarRef}
        className="avatar focusable"
        aria-haspopup="menu"
        aria-expanded={!!menu}
        title={user?.name || 'Account'}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setMenu(menu ? null : { x: r.right - 200, y: r.bottom + 6 });
        }}
      >
        {initials}
      </button>

      <Popover open={!!menu} at={menu} onClose={() => setMenu(null)} width={200}>
        <div className="menu__title">{user?.username || 'account'}</div>
        <MenuItem
          icon="◐"
          label={reduced ? 'Motion: reduced' : 'Motion: full'}
          onClick={() => setReduced(!reduced)}
        />
        <MenuItem icon="⌗" label="Foundations" onClick={() => { setMenu(null); navigate('/foundations'); }} />
        <div className="menu__sep" />
        <MenuItem
          icon="→"
          label="Sign out"
          onClick={async () => {
            setMenu(null);
            await signOut();
            navigate('/');
          }}
        />
      </Popover>
    </header>
  );
}
