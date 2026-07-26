import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TypeBadge, QualityBar, Sparkbars } from '../../components/ui.jsx';
import { display, isNull, num } from '../../api/engine.js';

/* ============================================================================
   The working table.

   Three visual states coexist and must stay distinguishable:
     selected column  tint + inset accent line under the header
     focused row      a fainter tint across the row
     focused cell     the canonical focus ring, inset

   Keyboard: arrows move the focused cell, Shift+F10 / Menu opens the column
   menu for the focused cell's column, Enter/Space selects the column.
   ========================================================================= */

const PAGE = 200; // rows materialised into the DOM at a time

const statusColor = (v) =>
  ({ delivered: 'var(--ok)', in_transit: 'var(--accent)', delayed: 'var(--warn)', returned: 'var(--q-mismatch)' }[v] ||
  'var(--fg-1)');

export default function DataGrid({
  columns,
  rows,
  profiles,
  rowHeight,
  selectedCol,
  onSelectCol,
  onColumnMenu,
  onNullSegment,
  sort,
  flashColumn,
}) {
  const [limit, setLimit] = useState(PAGE);
  const [focus, setFocus] = useState({ row: 0, col: 0 });
  const gridRef = useRef(null);

  useEffect(() => {
    setLimit(PAGE);
  }, [rows]);

  const visible = useMemo(() => rows.slice(0, limit), [rows, limit]);
  const hasMore = rows.length > limit;

  /* Grow the window as the sentinel scrolls into view. */
  const sentinel = useCallback(
    (node) => {
      if (!node || !hasMore) return;
      const io = new IntersectionObserver((e) => {
        if (e[0].isIntersecting) {
          setLimit((l) => Math.min(l + PAGE, rows.length));
          io.disconnect();
        }
      });
      io.observe(node);
    },
    [hasMore, rows.length]
  );

  const onKeyDown = (e) => {
    const maxRow = visible.length - 1;
    const maxCol = columns.length - 1;
    let handled = true;
    if (e.key === 'ArrowDown') setFocus((f) => ({ ...f, row: Math.min(f.row + 1, maxRow) }));
    else if (e.key === 'ArrowUp') setFocus((f) => ({ ...f, row: Math.max(f.row - 1, 0) }));
    else if (e.key === 'ArrowRight') setFocus((f) => ({ ...f, col: Math.min(f.col + 1, maxCol) }));
    else if (e.key === 'ArrowLeft') setFocus((f) => ({ ...f, col: Math.max(f.col - 1, 0) }));
    else if (e.key === 'Home') setFocus((f) => ({ ...f, col: 0 }));
    else if (e.key === 'End') setFocus((f) => ({ ...f, col: maxCol }));
    else if (e.key === 'Enter' || e.key === ' ') onSelectCol(columns[focus.col].key);
    else if (e.key === 'F10' && e.shiftKey) {
      const el = gridRef.current?.querySelector(`[data-th="${columns[focus.col].key}"]`);
      const r = el?.getBoundingClientRect();
      onColumnMenu(columns[focus.col].key, { x: r ? r.left : 200, y: r ? r.bottom + 4 : 200 });
    } else if (e.key === 'ContextMenu') {
      const el = gridRef.current?.querySelector(`[data-th="${columns[focus.col].key}"]`);
      const r = el?.getBoundingClientRect();
      onColumnMenu(columns[focus.col].key, { x: r ? r.left : 200, y: r ? r.bottom + 4 : 200 });
    } else handled = false;
    if (handled) e.preventDefault();
  };

  return (
    <div
      className="grid"
      ref={gridRef}
      style={{ '--row-h': `${rowHeight}px` }}
      tabIndex={0}
      role="grid"
      aria-rowcount={rows.length}
      aria-colcount={columns.length}
      aria-label="Working table"
      onKeyDown={onKeyDown}
    >
      {/* ---- header ---- */}
      <div className="grid__head" role="row">
        <div className="grid__gutter" />
        {columns.map((c) => {
          const p = profiles?.[c.key];
          const selected = selectedCol === c.key;
          return (
            <button
              key={c.key}
              type="button"
              data-th={c.key}
              role="columnheader"
              aria-sort={sort?.column === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
              className={`grid__th focusable${selected ? ' is-selected' : ''}`}
              style={{ width: c.width, flex: `0 0 ${c.width}px` }}
              onClick={() => onSelectCol(c.key)}
              onContextMenu={(e) => {
                e.preventDefault();
                onSelectCol(c.key);
                onColumnMenu(c.key, { x: e.clientX, y: e.clientY });
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span
                  style={{
                    flex: 1,
                    fontSize: 12,
                    fontWeight: 500,
                    color: 'var(--fg-0)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {c.key}
                </span>
                {sort?.column === c.key && (
                  <span style={{ fontSize: 11, color: 'var(--accent)' }}>{sort.dir === 'asc' ? '↑' : '↓'}</span>
                )}
                <TypeBadge type={c.type} />
              </span>
              <QualityBar
                q={p}
                onSegment={(kind, e) => {
                  if (kind === 'null' || kind === 'mismatch') onNullSegment(c.key, kind, { x: e.clientX, y: e.clientY });
                }}
              />
              <Sparkbars values={p?.spark || []} />
            </button>
          );
        })}
      </div>

      {/* ---- rows ---- */}
      <div className="grid__body">
        {visible.map((r, ri) => (
          <div key={ri} className={`grid__row${focus.row === ri ? ' is-focused' : ''}`} role="row">
            <div className="grid__rownum">{ri + 1}</div>
            {columns.map((c, ci) => {
              const v = r[c.key];
              const nul = isNull(v);
              const numeric = c.type === 'int' || c.type === 'float';
              const mismatch = !nul && numeric && !Number.isFinite(num(v));
              const isFocused = focus.row === ri && focus.col === ci;
              return (
                <div
                  key={c.key}
                  role="gridcell"
                  tabIndex={-1}
                  className={[
                    'grid__cell',
                    'selectable',
                    selectedCol === c.key ? 'is-colselected' : '',
                    nul ? 'is-null' : '',
                    mismatch ? 'is-mismatch' : '',
                    isFocused ? 'is-focused' : '',
                    flashColumn === c.key ? 'cell-flash' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    width: c.width,
                    flex: `0 0 ${c.width}px`,
                    justifyContent: c.align === 'right' ? 'flex-end' : 'flex-start',
                    fontFamily: c.kind === 'num' || c.kind === 'code' ? 'var(--mono)' : undefined,
                    fontVariantNumeric: numeric ? 'tabular-nums' : undefined,
                  }}
                  onMouseDown={() => setFocus({ row: ri, col: ci })}
                >
                  {c.kind === 'status' && !nul ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor(v), flex: '0 0 auto' }} />
                      {String(v)}
                    </span>
                  ) : (
                    display(v, c.type)
                  )}
                </div>
              );
            })}
          </div>
        ))}

        {hasMore && (
          <div className="grid__loading" ref={sentinel}>
            <span className="grid__spin" />
            loading rows {(limit + 1).toLocaleString('en-US')}–
            {Math.min(limit + PAGE, rows.length).toLocaleString('en-US')} …
          </div>
        )}
        {!rows.length && (
          <div className="grid__loading" style={{ height: 80 }}>
            no rows — the recipe filtered everything out
          </div>
        )}
      </div>
    </div>
  );
}
