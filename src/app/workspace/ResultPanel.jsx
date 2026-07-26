import { fmtCompact } from '../../api/engine.js';

/* ============================================================================
   Terminal results. Permanently badged TERMINAL · NOT RECORDED, because the
   distinction between "changed the data" and "looked at the data" is the whole
   reason the recipe can be trusted.
   ========================================================================= */

const TABS = ['describe', 'value_counts', 'info', 'histogram'];

export default function ResultPanel({ open, onToggle, tab, onTab, result, column }) {
  return (
    <div className="result">
      <div className="result__head">
        <span className="meta" style={{ marginRight: 6 }}>Result</span>
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={`result__tab focusable${tab === t ? ' is-active' : ''}`}
            onClick={() => onTab(t)}
          >
            {t}
          </button>
        ))}
        <span className="pill pill--terminal" style={{ marginLeft: 8 }}>
          <span className="pill__dot" />TERMINAL · NOT RECORDED
        </span>
        <span style={{ flex: 1 }} />
        {column && (
          <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)', marginRight: 8 }}>
            on {column}
          </span>
        )}
        <button
          type="button"
          className="icon-btn icon-btn--sm focusable"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={open ? 'Collapse result panel' : 'Expand result panel'}
        >
          {open ? '▾' : '▴'}
        </button>
      </div>

      {open && (
        <div className="result__body">
          {!result && (
            <div style={{ padding: 18, fontSize: 12, color: 'var(--fg-3)' }}>Running…</div>
          )}
          {result && tab === 'histogram' && <Histogram result={result} column={column} />}
          {result && tab !== 'histogram' && <ResultTable result={result} />}
        </div>
      )}
    </div>
  );
}

function ResultTable({ result }) {
  if (!result.head) return null;
  const widths = result.head.map((h, i) => (i === 0 ? 190 : 110));
  return (
    <div className="rtable">
      <div className="rtable__head">
        {result.head.map((h, i) => (
          <div
            key={h}
            className="rtable__cell meta meta--sm"
            style={{ width: widths[i], flex: `0 0 ${widths[i]}px`, color: 'var(--fg-3)' }}
          >
            {h}
          </div>
        ))}
      </div>
      {result.rows.map((r, ri) => (
        <div key={ri} style={{ display: 'flex' }}>
          {r.map((cell, ci) => (
            <div
              key={ci}
              className="rtable__cell selectable tnum"
              style={{
                width: widths[ci],
                flex: `0 0 ${widths[ci]}px`,
                color: ci === 0 ? 'var(--fg-0)' : 'var(--fg-1)',
                borderBottom: '1px solid var(--border)',
              }}
            >
              {cell}
            </div>
          ))}
        </div>
      ))}
      {!result.rows.length && (
        <div style={{ padding: 18, fontSize: 12, color: 'var(--fg-3)' }}>
          Nothing to summarise — this table has no numeric columns.
        </div>
      )}
    </div>
  );
}

function Histogram({ result, column }) {
  if (!result.bars?.length) {
    return <div style={{ padding: 18, fontSize: 12, color: 'var(--fg-3)' }}>No numeric values in {column}.</div>;
  }
  return (
    <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ fontSize: 12, color: 'var(--fg-1)', marginBottom: 2 }}>
        histogram · <span className="mono" style={{ color: 'var(--fg-0)' }}>{column}</span> · {result.bars.length} bins
      </div>
      <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: 3, paddingTop: 12, minHeight: 90 }}>
        {result.bars.map((b, i) => (
          <div
            key={i}
            className="chart-bar"
            title={`${fmtCompact(b.from)} – ${fmtCompact(b.to)}: ${b.count.toLocaleString('en-US')} rows`}
            style={{ flex: 1, minWidth: 0, height: `${Math.max(b.pct, b.count ? 2 : 0)}%`, background: 'var(--accent-line)' }}
          />
        ))}
      </div>
      <div className="mono selectable" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--fg-3)', marginTop: 6 }}>
        <span>{fmtCompact(result.min)}</span>
        <span>{fmtCompact((result.min + result.max) / 2)}</span>
        <span>{fmtCompact(result.max)}</span>
      </div>
    </div>
  );
}
