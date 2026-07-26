import { useEffect, useMemo, useState } from 'react';
import { makeShipments, SHIPMENT_COLUMNS } from '../api/seed.js';
import { profile, display, num, aggregate, isNull } from '../api/engine.js';
import { TypeBadge, QualityBar, Sparkbars } from '../components/ui.jsx';
import { useInView, useReducedMotion } from '../lib/hooks.js';

/* ============================================================================
   The marketing page's live product visuals.

   These render from the same seed data and the same engine the app uses, so
   the pitch can never drift from the product. Every loop pauses when it
   scrolls out of view, when the tab is hidden, and under reduced motion.
   ========================================================================= */

/* A small real sample — enough for honest profiling, cheap enough for a
   landing page that also has to hit 60fps. */
const SAMPLE = makeShipments(600);
const SHOWN = ['carrier', 'origin_hub', 'weight_kg', 'distance_km', 'status', 'cost_usd'];
const COLS = SHIPMENT_COLUMNS.filter((c) => SHOWN.includes(c.key));

/** Shared loop clock: ticks only while visible and allowed to move. */
function useLoop(steps, ms, active) {
  const [i, setI] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!active || reduced) return undefined;
    const id = setInterval(() => {
      if (document.hidden) return;
      setI((v) => (v + 1) % steps);
    }, ms);
    return () => clearInterval(id);
  }, [steps, ms, active, reduced]);
  return reduced ? steps - 1 : i;
}

/* ---------------------------------------------------------------------------
   HERO — a real slice of the Workspace grid, running a recipe on a loop.
   Step 0: raw. Step 1: filter. Step 2: fillna (the amber band collapses).
   Step 3: cast. That collapsing bar is the entire product argument.
   ------------------------------------------------------------------------ */

const RECIPE = [
  { op: 'filter', detail: "status = 'delivered'" },
  { op: 'fillna', detail: 'weight_kg → mean' },
  { op: 'cast', detail: 'transit_days → int' },
];

export function HeroShot() {
  const [ref, inView] = useInView(0.1);
  const stage = useLoop(4, 2600, inView);

  /* Each stage applies the real operation to the real sample. */
  const { rows, profiles } = useMemo(() => {
    let r = SAMPLE;
    if (stage >= 1) r = r.filter((x) => x.status === 'delivered');
    if (stage >= 2) {
      const present = r.map((x) => x.weight_kg).filter((v) => !isNull(v) && Number.isFinite(num(v)));
      const mean = aggregate(present, 'mean', present.length);
      r = r.map((x) => (isNull(x.weight_kg) ? { ...x, weight_kg: Math.round(mean * 10) / 10 } : x));
    }
    if (stage >= 3) {
      r = r.map((x) => ({ ...x, weight_kg: Number.isFinite(num(x.weight_kg)) ? num(x.weight_kg) : null }));
    }
    return { rows: r, profiles: profile(r, COLS) };
  }, [stage]);

  const visible = rows.slice(0, 9);

  return (
    <div ref={ref} className="shot shot--tilt" aria-hidden="true">
      <div className="shot__bar">
        <span style={{ width: 6, height: 6, borderRadius: 2, background: 'var(--accent)' }} />
        <span style={{ fontWeight: 600, color: 'var(--fg-0)' }}>shipments_june.csv</span>
        <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)' }}>
          {rows.length.toLocaleString('en-US')} rows × {COLS.length} cols
        </span>
        <span style={{ flex: 1 }} />
        <span className="pill pill--ok">
          <span className="pill__dot" />Live
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 176px' }}>
        {/* grid */}
        <div style={{ overflow: 'hidden', background: 'var(--bg-2)' }}>
          <div style={{ display: 'flex', background: 'var(--bg-1)', borderBottom: '1px solid var(--border-strong)' }}>
            <div style={{ width: 34, flex: '0 0 34px', borderRight: '1px solid var(--border-strong)' }} />
            {COLS.map((c) => (
              <div
                key={c.key}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '6px 8px',
                  borderRight: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                  background: c.key === 'weight_kg' ? 'var(--accent-soft)' : undefined,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ flex: 1, fontSize: 11, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {c.key}
                  </span>
                  <TypeBadge type={c.type} />
                </div>
                <QualityBar q={profiles[c.key]} />
                <Sparkbars values={profiles[c.key].spark} height={16} />
              </div>
            ))}
          </div>

          {visible.map((r, i) => (
            <div key={i} style={{ display: 'flex' }}>
              <div
                className="mono"
                style={{
                  width: 34,
                  flex: '0 0 34px',
                  height: 26,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  padding: '0 6px',
                  fontSize: 10,
                  color: 'var(--fg-3)',
                  borderRight: '1px solid var(--border-strong)',
                  borderBottom: '1px solid var(--border)',
                  background: 'var(--bg-2)',
                }}
              >
                {i + 1}
              </div>
              {COLS.map((c) => {
                const v = r[c.key];
                const nul = isNull(v);
                const mismatch = !nul && (c.type === 'float' || c.type === 'int') && !Number.isFinite(num(v));
                return (
                  <div
                    key={c.key}
                    className={c.kind === 'num' ? 'mono tnum' : undefined}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: 26,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: c.align === 'right' ? 'flex-end' : 'flex-start',
                      padding: '0 8px',
                      fontSize: 12,
                      borderRight: '1px solid var(--border)',
                      borderBottom: '1px solid var(--border)',
                      background: c.key === 'weight_kg' ? 'var(--accent-soft)' : undefined,
                      color: nul ? 'var(--fg-3)' : mismatch ? 'var(--q-mismatch)' : 'var(--fg-0)',
                      overflow: 'hidden',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {c.key === 'status' && !nul ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor(v) }} />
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
        </div>

        {/* recipe rail */}
        <div style={{ background: 'var(--bg-1)', borderLeft: '1px solid var(--border)', padding: '8px 0' }}>
          <div className="meta meta--sm" style={{ padding: '0 10px 8px' }}>
            Recipe · step {stage} of 3
          </div>
          <div className="mono" style={{ display: 'flex', gap: 6, padding: '0 10px 8px', fontSize: 10, color: 'var(--fg-3)' }}>
            <span>◆</span> ORIGINAL
          </div>
          {RECIPE.map((s, i) => {
            const done = i < stage;
            const current = i === stage - 1;
            return (
              <div
                key={s.op}
                style={{
                  display: 'flex',
                  gap: 8,
                  padding: '6px 10px',
                  opacity: done ? 1 : 0.28,
                  background: current ? 'var(--accent-soft)' : undefined,
                  boxShadow: current ? 'inset 2px 0 0 var(--accent)' : undefined,
                  animation: current ? 'stepIn var(--m2-panel) var(--m2-ease)' : undefined,
                  transition: 'opacity var(--m2-cell) linear',
                }}
              >
                <span className="mono" style={{ fontSize: 10, color: done ? 'var(--accent)' : 'var(--fg-3)', width: 10 }}>
                  {done ? '●' : '○'}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 500 }}>{s.op}</div>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--fg-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.detail}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div
        className="mono"
        style={{
          height: 24,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '0 12px',
          background: 'var(--bg-1)',
          borderTop: '1px solid var(--border)',
          fontSize: 10,
          color: 'var(--fg-2)',
        }}
      >
        <span>
          <span style={{ color: 'var(--fg-1)' }}>{rows.length.toLocaleString('en-US')}</span> rows
        </span>
        <span>·</span>
        <span>
          nulls in weight_kg{' '}
          <span style={{ color: profiles.weight_kg.null > 1 ? 'var(--q-null)' : 'var(--ok)' }}>
            {profiles.weight_kg.null.toFixed(1)}%
          </span>
        </span>
        <span style={{ flex: 1 }} />
        <span>412 MB session</span>
      </div>
    </div>
  );
}

function statusColor(v) {
  return (
    { delivered: 'var(--ok)', in_transit: 'var(--accent)', delayed: 'var(--warn)', returned: 'var(--q-mismatch)' }[v] ||
    'var(--fg-1)'
  );
}

/* ---------------------------------------------------------------------------
   PROBLEM micro-visuals — small, honest, computed.
   ------------------------------------------------------------------------ */

export function NullVisual() {
  const p = useMemo(() => profile(SAMPLE, COLS), []);
  const worst = ['weight_kg', 'carrier'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {worst.map((k) => (
        <div key={k}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
            <span className="mono" style={{ fontSize: 12, color: 'var(--fg-1)' }}>{k}</span>
            <span className="mono" style={{ fontSize: 12, color: 'var(--q-null)' }}>{p[k].null.toFixed(0)}% null</span>
          </div>
          <QualityBar q={p[k]} height={7} style={{ borderRadius: 3 }} />
        </div>
      ))}
    </div>
  );
}

export function MismatchVisual() {
  const rows = useMemo(() => SAMPLE.filter((r) => r.weight_kg === 'N/A').slice(0, 4), []);
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 9, overflow: 'hidden', background: 'var(--bg-2)' }}>
      <div className="meta meta--sm" style={{ padding: '7px 11px', borderBottom: '1px solid var(--border)' }}>
        weight_kg <span style={{ color: 'var(--t-float)' }}>float</span>
      </div>
      {rows.map((r, i) => (
        <div
          key={i}
          className="mono"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '7px 11px',
            fontSize: 12,
            borderBottom: i < rows.length - 1 ? '1px solid var(--border)' : 'none',
          }}
        >
          <span style={{ color: 'var(--fg-2)' }}>{r.shipment_id}</span>
          <span style={{ color: 'var(--q-mismatch)' }}>“N/A”</span>
        </div>
      ))}
    </div>
  );
}

export function RecipeVisual() {
  const [ref, inView] = useInView(0.2);
  const cursor = useLoop(5, 1400, inView);
  const steps = ['filter', 'fillna', 'cast', 'group_by', 'sort'];
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      {steps.map((s, i) => (
        <div
          key={s}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            padding: '7px 10px',
            borderRadius: 7,
            background: i === cursor ? 'var(--accent-soft)' : 'var(--bg-2)',
            boxShadow: i === cursor ? 'inset 2px 0 0 var(--accent)' : 'inset 0 0 0 1px var(--border)',
            opacity: i > cursor ? 0.42 : 1,
            transition: 'opacity var(--m2-cell) linear, background var(--m2-cell) linear',
          }}
        >
          <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)', width: 12 }}>{i + 1}</span>
          <span className="mono" style={{ fontSize: 12, flex: 1 }}>{s}</span>
          {i === cursor && <span className="mono" style={{ fontSize: 10, color: 'var(--accent)' }}>cursor</span>}
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------------------
   CANVAS visual — two nodes, an animated dashed connector, a ⋈ badge.
   ------------------------------------------------------------------------ */

export function CanvasVisual() {
  return (
    <div
      style={{
        position: 'relative',
        height: 268,
        border: '1px solid var(--border)',
        borderRadius: 14,
        background: 'var(--bg-1)',
        backgroundImage: 'radial-gradient(var(--border) 1px, transparent 1px)',
        backgroundSize: '22px 22px',
        overflow: 'hidden',
        boxShadow: 'var(--shadow)',
      }}
      aria-hidden="true"
    >
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        <line
          x1="188" y1="96" x2="292" y2="168"
          stroke="var(--t-float)" strokeWidth="2" strokeDasharray="6 4"
          style={{ animation: 'dashFlow 0.9s linear infinite', animationPlayState: 'var(--ambient-play)' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          left: 228, top: 118,
          width: 24, height: 24, borderRadius: 7,
          background: 'var(--bg-4)', border: '1px solid var(--t-float)',
          color: 'var(--t-float)', display: 'grid', placeItems: 'center',
          fontFamily: 'var(--mono)', fontSize: 13, zIndex: 2,
        }}
      >
        ⋈
      </div>
      <MiniNode x={22} y={26} name="shipments_june" meta="12,000 × 12" cols={['shipment_id', 'carrier', 'weight_kg']} keyCol="carrier" />
      <MiniNode x={286} y={112} name="carriers_ref" meta="48 × 5" cols={['carrier', 'service_tier', 'sla_days']} keyCol="carrier" />
    </div>
  );
}

function MiniNode({ x, y, name, meta, cols, keyCol }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: 166,
        background: 'var(--bg-2)',
        border: '1px solid var(--border-strong)',
        borderRadius: 9,
        boxShadow: 'var(--shadow)',
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 9px', background: 'var(--bg-3)' }}>
        <span className="mono" style={{ fontSize: 12, color: 'var(--accent)' }}>●</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
          <div className="mono" style={{ fontSize: 9, color: 'var(--fg-3)' }}>{meta}</div>
        </div>
      </div>
      {cols.map((c) => (
        <div key={c} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 9px' }}>
          <span className="mono" style={{ fontSize: 10, color: c === keyCol ? 'var(--fg-0)' : 'var(--fg-2)', flex: 1 }}>{c}</span>
          {c === keyCol && <span style={{ fontSize: 8, fontWeight: 600, color: 'var(--t-float)' }}>KEY</span>}
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------------------
   CHART visual — bars regrowing as the aggregation cycles on a timer.
   ------------------------------------------------------------------------ */

const AGGS = ['mean', 'sum', 'max'];

export function ChartVisual() {
  const [ref, inView] = useInView(0.2);
  const i = useLoop(AGGS.length, 2400, inView);
  const agg = AGGS[i];

  const bars = useMemo(() => {
    const g = new Map();
    SAMPLE.forEach((r) => {
      if (isNull(r.carrier)) return;
      if (!g.has(r.carrier)) g.set(r.carrier, []);
      g.get(r.carrier).push(r.cost_usd);
    });
    const arr = [...g.entries()].map(([label, vals]) => ({ label, val: aggregate(vals, agg, vals.length) }));
    arr.sort((a, b) => b.val - a.val);
    const max = Math.max(...arr.map((a) => a.val), 1);
    return arr.map((a) => ({ ...a, pct: (a.val / max) * 100 }));
  }, [agg]);

  return (
    <div
      ref={ref}
      style={{ border: '1px solid var(--border)', borderRadius: 14, background: 'var(--bg-1)', padding: 20, boxShadow: 'var(--shadow)' }}
      aria-hidden="true"
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 4 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>
          <span className="mono" style={{ color: 'var(--accent)' }}>{agg}</span>(cost_usd) by carrier
        </span>
      </div>
      <div className="mono" style={{ fontSize: 11, color: 'var(--fg-3)', marginBottom: 18 }}>
        computed live on {SAMPLE.length.toLocaleString('en-US')} rows
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 148, borderBottom: '1px solid var(--border-strong)', paddingBottom: 1 }}>
        {bars.map((b) => (
          <div key={b.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
            <div
              style={{
                height: `${b.pct}%`,
                background: 'var(--accent)',
                borderRadius: '3px 3px 0 0',
                transition: 'height var(--m2-chart) var(--m2-ease)',
              }}
              title={`${b.label}: ${b.val.toFixed(2)}`}
            />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
        {bars.map((b) => (
          <div key={b.label} className="mono" style={{ flex: 1, textAlign: 'center', fontSize: 11, color: 'var(--fg-2)' }}>
            {b.label}
          </div>
        ))}
      </div>
    </div>
  );
}

/* Small auth-page grid, reused as the sign-in aside. */
export function AsideShot() {
  const p = useMemo(() => profile(SAMPLE, COLS), []);
  return (
    <div className="shot" aria-hidden="true" style={{ maxWidth: 460 }}>
      <div className="shot__bar">
        <span style={{ width: 6, height: 6, borderRadius: 2, background: 'var(--accent)' }} />
        <span style={{ fontWeight: 600, color: 'var(--fg-0)' }}>shipments_june.csv</span>
        <span style={{ flex: 1 }} />
        <span className="pill pill--warn">4 need attention</span>
      </div>
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, background: 'var(--bg-2)' }}>
        {COLS.map((c) => (
          <div key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <TypeBadge type={c.type} />
            <span className="mono" style={{ flex: 1, fontSize: 12, color: 'var(--fg-1)' }}>{c.key}</span>
            <QualityBar q={p[c.key]} width={72} />
            <span className="mono" style={{ fontSize: 11, width: 40, textAlign: 'right', color: p[c.key].null > 5 ? 'var(--q-null)' : 'var(--fg-3)' }}>
              {p[c.key].null > 0.5 ? `${p[c.key].null.toFixed(0)}%` : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
