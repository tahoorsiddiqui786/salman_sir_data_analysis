import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CATALOG, STAGES, isTerminal } from '../api/operations.js';
import { useEscape, useFocusTrap } from '../lib/hooks.js';
import { useSession } from './SessionContext.jsx';

/**
 * ⌘K palette. Searches datasets, workflows, the live dataframe's columns and
 * the whole operation catalog — the four things you actually hunt for.
 */
export default function CommandPalette({ open, onClose, datasets = [], workflows = [], onRunOp }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const { snap } = useSession();
  const trapRef = useFocusTrap(open);
  useEscape(onClose, open);

  useEffect(() => {
    if (open) {
      setQ('');
      setActive(0);
    }
  }, [open]);

  const items = useMemo(() => {
    const out = [];
    out.push(
      { kind: 'go', label: 'Overview', run: () => navigate('/app') },
      { kind: 'go', label: 'Prep canvas', run: () => navigate('/app/prep') },
      { kind: 'go', label: 'Workspace', run: () => navigate('/app/workspace') },
      { kind: 'go', label: 'Library', run: () => navigate('/app/library') }
    );
    datasets.forEach((d) =>
      out.push({ kind: 'dataset', label: d.name, hint: `${(d.rowCount || 0).toLocaleString('en-US')} rows`, run: () => navigate('/app/library') })
    );
    workflows.forEach((w) =>
      out.push({ kind: 'workflow', label: w.name, hint: `${w.stepCount} steps`, run: () => navigate('/app/library') })
    );
    (snap?.columns || []).forEach((c) =>
      out.push({ kind: 'column', label: c.key, hint: c.type, run: () => navigate('/app/workspace') })
    );
    STAGES.forEach((stage) =>
      CATALOG[stage].forEach((op) =>
        out.push({
          kind: 'op',
          label: op,
          hint: isTerminal(op) ? 'terminal' : stage.toLowerCase(),
          run: () => onRunOp?.(op),
        })
      )
    );
    return out;
  }, [datasets, workflows, snap, navigate, onRunOp]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items.slice(0, 40);
    return items.filter((i) => i.label.toLowerCase().includes(s) || i.kind.includes(s)).slice(0, 40);
  }, [items, q]);

  if (!open) return null;

  const choose = (i) => {
    const it = filtered[i];
    if (!it) return;
    onClose();
    it.run();
  };

  return createPortal(
    <div className="scrim" style={{ alignItems: 'flex-start', paddingTop: '12vh' }} onMouseDown={onClose}>
      <div
        ref={trapRef}
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search and run"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <input
          className="palette__input"
          placeholder="Search datasets, workflows, columns, operations…"
          value={q}
          autoFocus
          onChange={(e) => { setQ(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, filtered.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === 'Enter') { e.preventDefault(); choose(active); }
          }}
        />
        <div className="palette__list" role="listbox">
          {filtered.length === 0 && (
            <div style={{ padding: '18px 12px', color: 'var(--fg-3)', fontSize: 12 }}>Nothing matches “{q}”.</div>
          )}
          {filtered.map((it, i) => (
            <button
              key={`${it.kind}-${it.label}-${i}`}
              type="button"
              role="option"
              aria-selected={i === active}
              className={`palette__item${i === active ? ' is-active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(i)}
            >
              <span className="palette__kind">{it.kind}</span>
              <span style={{ flex: 1, fontFamily: it.kind === 'op' || it.kind === 'column' ? 'var(--mono)' : undefined }}>
                {it.label}
              </span>
              {it.hint && <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)' }}>{it.hint}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
