import { useMemo, useState } from 'react';
import { PanelHead, Popover, Switch, TypeBadge } from '../../components/ui.jsx';
import { aggregate, fmtCompact, isNull, num } from '../../api/engine.js';
import { AGG_FNS } from '../../api/operations.js';

/* ============================================================================
   Visualize mode.

   Charts are computed from the live dataframe — whatever the recipe has
   produced so far — not from a cached sample. Switching the aggregation
   re-runs the grouping for real.
   ========================================================================= */

const MARKS = [
  { id: 'bar', icon: '▮', label: 'Bar' },
  { id: 'line', icon: '⁄', label: 'Line' },
  { id: 'area', icon: '◣', label: 'Area' },
  { id: 'scatter', icon: '⁘', label: 'Scatter' },
  { id: 'histogram', icon: '▥', label: 'Histogram' },
];

const PALETTE = [
  'var(--accent)',
  'var(--t-float)',
  'var(--t-str)',
  'var(--t-date)',
  'var(--warn)',
  'var(--ok)',
  'var(--q-mismatch)',
  'var(--t-int)',
];

export default function Visualize({ columns, rows, viz, setViz, leftOpen, rightOpen, onToggleLeft, onToggleRight, onSaveChart, toast }) {
  const [menu, setMenu] = useState(null); // {shelf, at}
  const [dimsOpen, setDimsOpen] = useState(true);
  const [measOpen, setMeasOpen] = useState(true);
  const [markOpen, setMarkOpen] = useState(true);
  const [formatOpen, setFormatOpen] = useState(true);

  const measures = columns.filter((c) => c.type === 'int' || c.type === 'float');
  const dimensions = columns.filter((c) => !(c.type === 'int' || c.type === 'float'));

  const chart = useMemo(() => computeChart(rows, columns, viz), [rows, columns, viz]);

  const grid = [
    leftOpen ? '212px' : '0px',
    '1px',
    'minmax(0,1fr)',
    '1px',
    rightOpen ? '238px' : '0px',
  ].join(' ');

  const setMark = (m) => {
    const dflt = {
      bar: { x: dimensions[0]?.key || columns[0]?.key, y: measures[0]?.key },
      line: { x: dimensions.find((c) => c.type === 'date')?.key || dimensions[0]?.key, y: measures[0]?.key },
      area: { x: dimensions.find((c) => c.type === 'date')?.key || dimensions[0]?.key, y: measures[0]?.key },
      scatter: { x: measures[0]?.key, y: measures[1]?.key || measures[0]?.key },
      histogram: { x: measures[0]?.key },
    }[m];
    setViz({ ...viz, mark: m, ...dflt });
  };

  const shelfFields = menu?.shelf === 'x'
    ? (viz.mark === 'scatter' || viz.mark === 'histogram' ? measures : dimensions)
    : menu?.shelf === 'y'
      ? measures
      : columns;

  return (
    <div className="viz-body" style={{ gridTemplateColumns: grid }}>
      {/* ---- fields ---- */}
      <div className="pane" style={{ opacity: leftOpen ? 1 : 0 }}>
        <PanelHead
          title="Fields"
          right={<span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>live dataframe</span>}
        />
        <div style={{ flex: 1, overflowY: 'auto', padding: '6px 0' }}>
          <FieldGroup
            label={`Dimensions · ${dimensions.length}`}
            open={dimsOpen}
            onToggle={() => setDimsOpen((v) => !v)}
            fields={dimensions}
            used={[viz.x, viz.color]}
            onPick={(k) => setViz({ ...viz, x: k })}
          />
          <FieldGroup
            label={`Measures · ${measures.length}`}
            open={measOpen}
            onToggle={() => setMeasOpen((v) => !v)}
            fields={measures}
            used={[viz.y]}
            onPick={(k) => setViz({ ...viz, y: k })}
          />
        </div>
        <div className="pane-note">
          Click a field to drop it on the nearest empty shelf — dimensions to the axis, measures to the value.
        </div>
      </div>

      <div style={{ background: 'var(--border)' }} />

      {/* ---- canvas ---- */}
      <div className="ws-center">
        <div
          style={{
            flex: '0 0 auto',
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px 16px',
            padding: '9px 12px',
            background: 'var(--bg-1)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <button type="button" className="icon-btn icon-btn--sm focusable" onClick={onToggleLeft} title="Toggle fields panel">
            {leftOpen ? '◧' : '▢'}
          </button>

          <Shelf
            label={viz.mark === 'histogram' ? 'Field' : 'X'}
            column={columns.find((c) => c.key === viz.x)}
            onOpen={(at) => setMenu({ shelf: 'x', at })}
          />

          {viz.mark !== 'histogram' && (
            <Shelf
              label="Y"
              column={columns.find((c) => c.key === viz.y)}
              agg={viz.mark !== 'scatter' ? viz.agg : null}
              onOpen={(at) => setMenu({ shelf: 'y', at })}
            />
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span className="meta meta--sm" style={{ color: 'var(--fg-3)' }}>Color</span>
            {viz.color ? (
              <Shelf
                column={columns.find((c) => c.key === viz.color)}
                onOpen={(at) => setMenu({ shelf: 'color', at })}
                onClear={() => setViz({ ...viz, color: '' })}
              />
            ) : (
              <button
                type="button"
                className="shelf shelf--empty focusable"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setMenu({ shelf: 'color', at: { x: r.left, y: r.bottom + 4 } });
                }}
                title="Encode a field as color"
              >
                ＋ add
              </button>
            )}
          </div>

          <span style={{ flex: 1 }} />
          <button type="button" className="icon-btn icon-btn--sm focusable" onClick={onToggleRight} title="Toggle chart settings">
            {rightOpen ? '◨' : '▢'}
          </button>
        </div>

        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '16px 18px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{chart.title}</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 1 }}>
                computed live on {rows.length.toLocaleString('en-US')} rows
              </div>
            </div>
            {viz.legend && chart.legend.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 12px', maxWidth: 340, justifyContent: 'flex-end' }}>
                {chart.legend.map((l) => (
                  <span key={l.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--fg-1)' }}>
                    <span style={{ width: 9, height: 9, borderRadius: 2, background: l.color }} />
                    {l.label}
                  </span>
                ))}
              </div>
            )}
          </div>

          {chart.kind === 'bars' ? <Bars chart={chart} viz={viz} /> : <XY chart={chart} viz={viz} />}
        </div>
      </div>

      <div style={{ background: 'var(--border)' }} />

      {/* ---- settings ---- */}
      <div className="pane" style={{ opacity: rightOpen ? 1 : 0 }}>
        <PanelHead title="Chart" />
        <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <button
              type="button"
              className="meta meta--sm focusable"
              style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, cursor: 'pointer' }}
              onClick={() => setMarkOpen((v) => !v)}
              aria-expanded={markOpen}
            >
              <span className="mono" style={{ fontSize: 9, color: 'var(--fg-3)' }}>{markOpen ? '▾' : '▸'}</span>
              Mark
            </button>
            {markOpen && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7 }}>
                {MARKS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`markcard focusable${viz.mark === m.id ? ' is-on' : ''}`}
                    onClick={() => setMark(m.id)}
                    title={m.label}
                  >
                    <span className="mono" style={{ fontSize: 16 }}>{m.icon}</span>
                    <span style={{ fontSize: 10, fontWeight: 500 }}>{m.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {viz.mark !== 'histogram' && viz.mark !== 'scatter' && (
            <div>
              <div className="meta meta--sm" style={{ color: 'var(--fg-3)', marginBottom: 8 }}>
                Aggregation · {viz.y}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                {AGG_FNS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={`chip-btn focusable${viz.agg === a ? ' is-on' : ''}`}
                    onClick={() => setViz({ ...viz, agg: a })}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
          )}

          {viz.mark === 'histogram' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="meta meta--sm" style={{ color: 'var(--fg-3)' }}>Bins</span>
                <span className="mono" style={{ fontSize: 12 }}>{viz.bins}</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="chip-btn focusable" style={{ flex: 1 }} onClick={() => setViz({ ...viz, bins: Math.max(4, viz.bins - 4) })}>−</button>
                <button type="button" className="chip-btn focusable" style={{ flex: 1 }} onClick={() => setViz({ ...viz, bins: Math.min(60, viz.bins + 4) })}>＋</button>
              </div>
            </div>
          )}

          {viz.mark === 'bar' && (
            <div>
              <div className="meta meta--sm" style={{ color: 'var(--fg-3)', marginBottom: 8 }}>Sort bars</div>
              <div style={{ display: 'flex', gap: 6, background: 'var(--bg-3)', borderRadius: 6, padding: 3 }}>
                {[['desc', 'high→low'], ['asc', 'low→high'], ['none', 'none']].map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    className={`seg__item focusable${viz.sort === v ? ' is-active' : ''}`}
                    style={{ flex: 1, justifyContent: 'center', padding: 0 }}
                    onClick={() => setViz({ ...viz, sort: v })}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <button
              type="button"
              className="meta meta--sm focusable"
              style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, cursor: 'pointer' }}
              onClick={() => setFormatOpen((v) => !v)}
              aria-expanded={formatOpen}
            >
              <span className="mono" style={{ fontSize: 9, color: 'var(--fg-3)' }}>{formatOpen ? '▾' : '▸'}</span>
              Format
            </button>
            {formatOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Switch checked={viz.grid} onChange={(v) => setViz({ ...viz, grid: v })} label="Gridlines" />
                <Switch checked={viz.zero} onChange={(v) => setViz({ ...viz, zero: v })} label="Zero baseline" />
                <Switch checked={viz.legend} onChange={(v) => setViz({ ...viz, legend: v })} label="Legend" />
              </div>
            )}
          </div>
        </div>

        <div style={{ flex: '0 0 auto', borderTop: '1px solid var(--border)', padding: '10px 12px', display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn--primary btn--md focusable"
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => onSaveChart({ ...viz, title: chart.title })}
          >
            Save to library
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--md focusable"
            title="Export as PNG"
            onClick={() => toast('PNG export runs server-side — not available in the mock adapter')}
          >
            ↧ PNG
          </button>
        </div>
      </div>

      <Popover open={!!menu} at={menu?.at} onClose={() => setMenu(null)} width={224} maxHeight={300}>
        <div className="menu__title">{menu?.shelf === 'color' ? 'Color by' : `${menu?.shelf?.toUpperCase()} field`}</div>
        {menu?.shelf === 'color' && (
          <button type="button" className="menu__item focusable" onClick={() => { setViz({ ...viz, color: '' }); setMenu(null); }}>
            <span className="menu__icon">∅</span>
            <span style={{ flex: 1 }}>none</span>
          </button>
        )}
        {/* children of a closed Popover are still evaluated, so guard on menu */}
        {menu &&
          shelfFields.map((c) => (
            <button
              key={c.key}
              type="button"
              className="menu__item focusable"
              onClick={() => { setViz({ ...viz, [menu.shelf]: c.key }); setMenu(null); }}
            >
              <TypeBadge type={c.type} />
              <span className="mono" style={{ flex: 1, fontSize: 12 }}>{c.key}</span>
              {viz[menu.shelf] === c.key && <span style={{ color: 'var(--accent)', fontSize: 11 }}>✓</span>}
            </button>
          ))}
      </Popover>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   pieces
   ------------------------------------------------------------------------ */

function FieldGroup({ label, open, onToggle, fields, used, onPick }) {
  return (
    <>
      <button
        type="button"
        className="meta meta--sm focusable"
        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px 4px', cursor: 'pointer', width: '100%' }}
        onClick={onToggle}
        aria-expanded={open}
      >
        <span className="mono" style={{ fontSize: 9, color: 'var(--fg-3)' }}>{open ? '▾' : '▸'}</span>
        {label}
      </button>
      {open &&
        fields.map((f) => (
          <button
            key={f.key}
            type="button"
            className="rowline focusable"
            title="Click to place on the chart"
            onClick={() => onPick(f.key)}
          >
            <TypeBadge type={f.type} />
            <span className="mono" style={{ flex: 1, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {f.key}
            </span>
            {used.includes(f.key) && <span style={{ fontSize: 9, color: 'var(--accent)' }}>●</span>}
            <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)' }}>⠿</span>
          </button>
        ))}
    </>
  );
}

function Shelf({ label, column, agg, onOpen, onClear }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
      {label && <span className="meta meta--sm" style={{ color: 'var(--fg-3)', minWidth: 12 }}>{label}</span>}
      <button
        type="button"
        className="shelf focusable"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onOpen({ x: r.left, y: r.bottom + 4 });
        }}
      >
        {agg && (
          <span className="mono" style={{ fontSize: 10, color: 'var(--accent)', background: 'var(--accent-soft)', padding: '1px 5px', borderRadius: 3 }}>
            {agg}
          </span>
        )}
        {column && <TypeBadge type={column.type} />}
        <span className="mono" style={{ fontSize: 12 }}>{column?.key || '—'}</span>
        <span style={{ color: 'var(--fg-3)', fontSize: 10 }}>▾</span>
      </button>
      {onClear && (
        <button type="button" className="icon-btn icon-btn--sm focusable" onClick={onClear} aria-label="Clear colour encoding">✕</button>
      )}
    </div>
  );
}

function Bars({ chart, viz }) {
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <div style={{ position: 'relative', width: 56, flex: '0 0 56px' }}>
          {chart.yTicks.map((t) => (
            <span
              key={t.label + t.pct}
              className="mono"
              style={{ position: 'absolute', right: 8, bottom: t.pct, transform: 'translateY(50%)', fontSize: 10, color: 'var(--fg-3)' }}
            >
              {t.label}
            </span>
          ))}
        </div>
        <div style={{ position: 'relative', flex: 1, minWidth: 0, borderLeft: '1px solid var(--border-strong)', borderBottom: '1px solid var(--border-strong)' }}>
          {viz.grid &&
            chart.yTicks.map((t) => (
              <div key={`g${t.pct}`} style={{ position: 'absolute', left: 0, right: 0, bottom: t.pct, height: 1, background: 'var(--border)' }} />
            ))}
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', gap: chart.gap, padding: '0 6px' }}>
            {chart.bars.map((b, i) => (
              <div
                key={`${b.label}-${i}`}
                className="chart-bar"
                title={b.title}
                style={{ flex: 1, minWidth: 0, height: b.pct, background: b.color, transitionDelay: `${Math.min(i * 12, 220)}ms` }}
              />
            ))}
          </div>
          {!chart.bars.length && (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--fg-3)', fontSize: 12 }}>
              nothing to plot
            </div>
          )}
        </div>
      </div>

      {chart.rangeAxis ? (
        <div className="mono" style={{ display: 'flex', marginLeft: 56, padding: '5px 6px 0', justifyContent: 'space-between', fontSize: 10, color: 'var(--fg-3)' }}>
          <span>{chart.axisMin}</span>
          <span>{chart.axisMid}</span>
          <span>{chart.axisMax}</span>
        </div>
      ) : (
        <div style={{ display: 'flex', marginLeft: 56, padding: '5px 6px 0', gap: chart.gap }}>
          {chart.bars.map((b, i) => (
            <div
              key={`${b.label}-l${i}`}
              className="mono"
              style={{ flex: 1, minWidth: 0, textAlign: 'center', fontSize: 10, color: 'var(--fg-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              {b.label}
            </div>
          ))}
        </div>
      )}
      <div style={{ textAlign: 'center', fontSize: 11, color: 'var(--fg-3)', marginTop: 6 }}>{chart.xLabel}</div>
    </div>
  );
}

function XY({ chart, viz }) {
  return (
    <>
      <div style={{ flex: 1, minHeight: 0 }}>
        <svg viewBox="0 0 760 380" preserveAspectRatio="xMidYMid meet" style={{ width: '100%', height: '100%', display: 'block' }} role="img" aria-label={chart.title}>
          <line x1="54" y1="18" x2="54" y2="338" stroke="var(--border-strong)" strokeWidth="1" />
          <line x1="54" y1="338" x2="742" y2="338" stroke="var(--border-strong)" strokeWidth="1" />
          {viz.grid && chart.yTicksXY.map((t) => (
            <line key={`gl${t.y}`} x1="54" y1={t.y} x2="742" y2={t.y} stroke="var(--border)" strokeWidth="1" />
          ))}
          {chart.yTicksXY.map((t) => (
            <text key={`yt${t.y}`} x="48" y={t.ty} textAnchor="end" style={{ fill: 'var(--fg-3)', fontSize: 11, fontFamily: 'var(--mono)' }}>
              {t.label}
            </text>
          ))}
          {chart.xTicks.map((t, i) => (
            <text key={`xt${i}`} x={t.x} y="356" textAnchor="middle" style={{ fill: 'var(--fg-3)', fontSize: 11, fontFamily: 'var(--mono)' }}>
              {t.label}
            </text>
          ))}
          {chart.areaPath && <path d={chart.areaPath} style={{ fill: 'var(--accent-soft)' }} />}
          {chart.linePath && (
            <polyline points={chart.linePath} style={{ fill: 'none', stroke: 'var(--accent)' }} strokeWidth="2" strokeLinejoin="round" />
          )}
          {chart.circles.map((c, i) => (
            <circle key={i} cx={c.cx} cy={c.cy} r={c.r} style={{ fill: c.fill }} fillOpacity="0.82">
              <title>{c.title}</title>
            </circle>
          ))}
        </svg>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2, padding: '0 4px', fontSize: 11, color: 'var(--fg-3)' }}>
        <span>{chart.yLabel} <span style={{ color: 'var(--fg-2)' }}>(y)</span></span>
        <span>{chart.xLabel} <span style={{ color: 'var(--fg-2)' }}>(x)</span></span>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------------------
   Chart computation — grouping, binning, scales, ticks. Real numbers.
   ------------------------------------------------------------------------ */

export function computeChart(rows, columns, v) {
  const chart = {
    kind: 'bars',
    title: '',
    xLabel: v.x || '',
    yLabel: '',
    bars: [],
    yTicks: [],
    legend: [],
    gap: '6px',
    rangeAxis: false,
    axisMin: '',
    axisMid: '',
    axisMax: '',
    circles: [],
    xTicks: [],
    yTicksXY: [],
    linePath: '',
    areaPath: '',
  };
  if (!rows.length || !v.x) return chart;

  const colored = !!v.color;

  if (v.mark === 'bar') {
    chart.title = `${v.agg}(${v.y}) by ${v.x}`;
    chart.yLabel = `${v.agg} · ${v.y}`;
    const g = new Map();
    rows.forEach((r) => {
      const k = r[v.x];
      if (isNull(k)) return;
      const key = String(k);
      if (!g.has(key)) g.set(key, []);
      g.get(key).push(r[v.y]);
    });
    let arr = [...g.entries()].map(([label, vals]) => ({ label, val: aggregate(vals, v.agg, vals.length) ?? 0 }));
    if (v.sort === 'desc') arr.sort((a, b) => b.val - a.val);
    else if (v.sort === 'asc') arr.sort((a, b) => a.val - b.val);
    arr = arr.slice(0, 40);
    const max = Math.max(...arr.map((a) => a.val), 1);
    chart.bars = arr.map((a, i) => ({
      label: a.label,
      pct: `${((a.val / max) * 100).toFixed(1)}%`,
      title: `${a.label}: ${fmtCompact(a.val)}`,
      color: colored ? PALETTE[i % PALETTE.length] : 'var(--accent)',
    }));
    chart.yTicks = [4, 3, 2, 1, 0].map((k) => ({ pct: `${(k / 4) * 100}%`, label: fmtCompact((max * k) / 4) }));
    if (colored) chart.legend = chart.bars.slice(0, 8).map((b) => ({ label: b.label, color: b.color }));
    return chart;
  }

  if (v.mark === 'histogram') {
    chart.title = `Distribution of ${v.x}`;
    chart.yLabel = 'count';
    chart.rangeAxis = true;
    chart.gap = '2px';
    const vals = rows.map((r) => num(r[v.x])).filter(Number.isFinite);
    if (!vals.length) return chart;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const bins = v.bins || 20;
    const w = (max - min) / bins || 1;
    const counts = new Array(bins).fill(0);
    vals.forEach((x) => {
      let b = Math.floor((x - min) / w);
      if (b >= bins) b = bins - 1;
      if (b < 0) b = 0;
      counts[b]++;
    });
    const cmax = Math.max(...counts, 1);
    chart.bars = counts.map((c, i) => ({
      label: '',
      pct: `${((c / cmax) * 100).toFixed(1)}%`,
      title: `${fmtCompact(min + i * w)} – ${fmtCompact(min + (i + 1) * w)}: ${c.toLocaleString('en-US')} rows`,
      color: 'var(--accent)',
    }));
    chart.yTicks = [4, 3, 2, 1, 0].map((k) => ({ pct: `${(k / 4) * 100}%`, label: fmtCompact((cmax * k) / 4) }));
    chart.axisMin = fmtCompact(min);
    chart.axisMid = fmtCompact((min + max) / 2);
    chart.axisMax = fmtCompact(max);
    return chart;
  }

  /* ---- xy family ---- */
  chart.kind = 'xy';
  const x0 = 54;
  const pw = 688;
  const top = 18;
  const ph = 320;
  const mapX = (t) => x0 + t * pw;
  const mapY = (t) => top + (1 - t) * ph;

  if (v.mark === 'scatter') {
    chart.title = `${v.y} vs ${v.x}`;
    chart.yLabel = v.y;
    const ci = v.color;
    /* cap the point count — a scatter of 12k dots is a smear, not a chart */
    const step = Math.max(1, Math.floor(rows.length / 900));
    const pts = [];
    for (let i = 0; i < rows.length; i += step) {
      const r = rows[i];
      const px = num(r[v.x]);
      const py = num(r[v.y]);
      if (Number.isFinite(px) && Number.isFinite(py)) pts.push({ x: px, y: py, c: ci ? String(r[ci]) : null });
    }
    if (!pts.length) return chart;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const xmin = Math.min(...xs);
    const xmax = Math.max(...xs);
    const ymin = v.zero ? 0 : Math.min(...ys);
    const ymax = Math.max(...ys);
    const xr = xmax - xmin || 1;
    const yr = ymax - ymin || 1;
    const cats = ci ? [...new Set(pts.map((p) => p.c))].slice(0, 12) : [];
    chart.circles = pts.map((p) => ({
      cx: mapX((p.x - xmin) / xr).toFixed(1),
      cy: mapY((p.y - ymin) / yr).toFixed(1),
      r: 3.4,
      fill: ci ? PALETTE[Math.max(0, cats.indexOf(p.c)) % PALETTE.length] : 'var(--accent)',
      title: `${v.x}=${fmtCompact(p.x)}, ${v.y}=${fmtCompact(p.y)}`,
    }));
    chart.xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ x: mapX(t).toFixed(1), label: fmtCompact(xmin + xr * t) }));
    chart.yTicksXY = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ y: mapY(t).toFixed(1), ty: (mapY(t) + 4).toFixed(1), label: fmtCompact(ymin + yr * t) }));
    if (ci) chart.legend = cats.map((c, i) => ({ label: c, color: PALETTE[i % PALETTE.length] }));
    return chart;
  }

  /* line / area */
  chart.title = `${v.agg}(${v.y}) over ${v.x}`;
  chart.yLabel = `${v.agg} · ${v.y}`;
  const g = new Map();
  rows.forEach((r) => {
    const k = r[v.x];
    if (isNull(k)) return;
    const key = String(k);
    if (!g.has(key)) g.set(key, []);
    g.get(key).push(r[v.y]);
  });
  const arr = [...g.entries()]
    .map(([label, vals]) => ({ label, val: aggregate(vals, v.agg, vals.length) ?? 0 }))
    .sort((a, b) => (a.label < b.label ? -1 : 1))
    .slice(0, 200);
  if (!arr.length) return chart;
  const ys = arr.map((a) => a.val);
  const ymin = v.zero ? 0 : Math.min(...ys);
  const ymax = Math.max(...ys);
  const yr = ymax - ymin || 1;
  const n = arr.length;
  const pts = arr.map((a, i) => ({
    px: mapX(n > 1 ? i / (n - 1) : 0.5),
    py: mapY((a.val - ymin) / yr),
    label: a.label,
    val: a.val,
  }));
  chart.linePath = pts.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' ');
  if (v.mark === 'area') {
    chart.areaPath = `M${pts[0].px.toFixed(1)},338 ${pts.map((p) => `L${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' ')} L${pts[n - 1].px.toFixed(1)},338 Z`;
  }
  chart.circles = n <= 40
    ? pts.map((p) => ({ cx: p.px.toFixed(1), cy: p.py.toFixed(1), r: 3.2, fill: 'var(--accent)', title: `${p.label}: ${fmtCompact(p.val)}` }))
    : [];
  const tickEvery = Math.max(1, Math.floor(n / 5));
  chart.xTicks = pts.filter((_, i) => i % tickEvery === 0).map((p) => ({ x: p.px.toFixed(1), label: String(p.label).slice(0, 10) }));
  chart.yTicksXY = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ y: mapY(t).toFixed(1), ty: (mapY(t) + 4).toFixed(1), label: fmtCompact(ymin + yr * t) }));
  return chart;
}
