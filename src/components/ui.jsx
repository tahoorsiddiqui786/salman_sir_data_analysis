import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { useEscape, useFocusTrap, useOnClickOutside } from '../lib/hooks.js';

/* ============================================================================
   Shared primitives. Everything the tool draws more than twice lives here so
   the design system has exactly one implementation per idea.
   ========================================================================= */

/** Type badge — the only colour permitted inside a grid header. */
export function TypeBadge({ type, style }) {
  return (
    <span className={`tbadge tbadge--${type}`} style={style}>
      {type}
    </span>
  );
}

/**
 * valid | null | mismatched. Segments are clickable when `onSegment` is given
 * — clicking the amber band is how you get to fillna/dropna from the grid.
 */
export function QualityBar({ q, width, height = 5, onSegment, title, style }) {
  if (!q) return <span className="qbar" style={{ width, height, ...style }} />;
  const segs = [
    ['valid', q.valid],
    ['null', q.null],
    ['mismatch', q.mismatched],
  ];
  return (
    <span
      className={`qbar${onSegment ? ' qbar--clickable' : ''}`}
      style={{ width, height, ...style }}
      title={title}
    >
      {segs.map(([kind, pct]) =>
        pct > 0 ? (
          <span
            key={kind}
            className={`qbar__seg qbar__seg--${kind}`}
            style={{ width: `${pct}%` }}
            onClick={onSegment ? (e) => { e.stopPropagation(); onSegment(kind, e); } : undefined}
            title={
              kind === 'valid'
                ? `${pct.toFixed(1)}% valid`
                : kind === 'null'
                  ? `${pct.toFixed(1)}% null — ${q.nullCount.toLocaleString('en-US')} rows`
                  : `${pct.toFixed(1)}% mismatched — ${q.mismatchCount.toLocaleString('en-US')} rows`
            }
          />
        ) : null
      )}
    </span>
  );
}

/** 12-bar distribution strip drawn in the grid header. */
export function Sparkbars({ values = [], height = 22, gap = 1, color = 'var(--fg-3)' }) {
  return (
    <span style={{ display: 'flex', alignItems: 'flex-end', gap, height }}>
      {values.map((v, i) => (
        <span
          key={i}
          style={{
            flex: 1,
            minWidth: 1,
            height: `${Math.max(v * 100, v > 0 ? 6 : 0)}%`,
            background: color,
            opacity: 0.55,
            borderRadius: '1px 1px 0 0',
            transition: 'height var(--m2-cell) var(--m2-ease)',
          }}
        />
      ))}
    </span>
  );
}

export function Toast({ message }) {
  if (!message) return null;
  return createPortal(
    <div className="toast" role="status" aria-live="polite">
      <span className="toast__dot" />
      {message}
    </div>,
    document.body
  );
}

/** Modal with scrim, focus trap, Escape and click-outside. */
export function Dialog({ open, onClose, width = 460, children, labelledBy }) {
  const trapRef = useFocusTrap(open);
  useEscape(onClose, open);
  if (!open) return null;
  return createPortal(
    <div className="scrim" onMouseDown={onClose}>
      <div
        ref={trapRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        style={{ width }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}

/** Right-hand drawer used by the Operation panel. */
export function Drawer({ open, onClose, width = 388, children, labelledBy }) {
  const trapRef = useFocusTrap(open);
  useEscape(onClose, open);
  if (!open) return null;
  return createPortal(
    <div
      className="scrim"
      style={{ padding: 0, justifyContent: 'flex-end', background: 'rgba(6,7,10,0.4)' }}
      onMouseDown={onClose}
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          width,
          maxWidth: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-1)',
          borderLeft: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow)',
          animation: 'popIn var(--m2-panel) var(--m2-ease)',
        }}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}

/** Anchored popover / context menu. `at` is a viewport point. */
export function Popover({ open, at, onClose, width = 206, children, role = 'menu', maxHeight }) {
  const ref = useRef(null);
  useOnClickOutside(ref, onClose, open);
  useEscape(onClose, open);
  if (!open || !at) return null;
  const left = Math.min(at.x, window.innerWidth - width - 8);
  const top = Math.min(at.y, window.innerHeight - (maxHeight || 260) - 8);
  return createPortal(
    <div
      ref={ref}
      className="menu"
      role={role}
      style={{ left, top, width, maxHeight, overflowY: maxHeight ? 'auto' : undefined }}
    >
      {children}
    </div>,
    document.body
  );
}

export function MenuItem({ icon, label, tag, tagTone = 'terminal', onClick, disabled }) {
  return (
    <button
      type="button"
      className="menu__item focusable"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      style={disabled ? { opacity: 0.4, cursor: 'default' } : undefined}
    >
      {icon !== undefined && <span className="menu__icon">{icon}</span>}
      <span style={{ flex: 1 }}>{label}</span>
      {tag && (
        <span
          style={{
            fontSize: 9,
            fontWeight: 600,
            letterSpacing: '0.03em',
            color: tagTone === 'terminal' ? 'var(--t-date)' : 'var(--t-float)',
          }}
        >
          {tag}
        </span>
      )}
    </button>
  );
}

/** Toggle switch used in the Operation drawer and chart Format section. */
export function Switch({ checked, onChange, label, id }) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      className="focusable"
      onClick={() => onChange(!checked)}
      style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', borderRadius: 9 }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          width: 34,
          height: 18,
          borderRadius: 9,
          padding: 2,
          background: checked ? 'var(--accent)' : 'var(--bg-4)',
          transition: 'background var(--m2-popover) linear',
          flex: '0 0 auto',
        }}
      >
        <span
          style={{
            width: 14,
            height: 14,
            borderRadius: '50%',
            background: '#fff',
            transform: `translateX(${checked ? 16 : 0}px)`,
            transition: 'transform var(--m2-popover) var(--m2-ease)',
          }}
        />
      </span>
      {label && <span style={{ fontSize: 12, color: 'var(--fg-1)' }}>{label}</span>}
    </button>
  );
}

export function Segmented({ items, value, onChange, size = 'md', ariaLabel }) {
  return (
    <div className="seg" role="tablist" aria-label={ariaLabel}>
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="tab"
          aria-selected={value === it.value}
          title={it.hint}
          className={`seg__item focusable${value === it.value ? ' is-active' : ''}`}
          style={size === 'sm' ? { height: 20, padding: '0 8px', fontFamily: 'var(--mono)', fontSize: 11 } : undefined}
          onClick={() => onChange(it.value)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** Collapsible panel header used by every side panel in the tool. */
export function PanelHead({ title, open, onToggle, right, chevron = true }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 30,
        flex: '0 0 30px',
        padding: '0 8px 0 10px',
        borderBottom: '1px solid var(--border)',
      }}
    >
      {onToggle ? (
        <button
          type="button"
          className="meta focusable"
          onClick={onToggle}
          aria-expanded={open}
          style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', background: 'none' }}
        >
          {chevron && <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>{open ? '▾' : '▸'}</span>}
          {title}
        </button>
      ) : (
        <span className="meta">{title}</span>
      )}
      {right}
    </div>
  );
}

export function EmptyNote({ children }) {
  return (
    <div style={{ padding: '14px 12px', fontSize: 11, color: 'var(--fg-3)', lineHeight: 1.55, textAlign: 'center' }}>
      {children}
    </div>
  );
}
