import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CommandBar from './CommandBar.jsx';
import { useShell } from './AppLayout.jsx';
import { useSession } from './SessionContext.jsx';
import { useAuth } from '../lib/AuthContext.jsx';
import { api } from '../api/index.js';
import { fmtBytes, fmtCount } from '../api/engine.js';
import Icon from '../components/Icon.jsx';
import { useCountUp, useInView } from '../lib/hooks.js';

/* ============================================================================
   Overview.

   Two variants, chosen by whether the signed-in account has any datasets:
   the ADMIN trial lands populated, a fresh signup lands in first-run. The
   empty path is a real part of the product, not an afterthought.
   ========================================================================= */

export default function Overview() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { datasets, workflows, toast, openPalette } = useShell();
  const { snap, open } = useSession();
  const [overview, setOverview] = useState(null);

  useEffect(() => {
    api.getOverview().then(setOverview).catch(() => {});
  }, [datasets, workflows]);

  const firstRun = datasets.length === 0;
  const name = (user?.name || 'there').split(' ')[0];

  const today = useMemo(
    () => new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase(),
    []
  );

  return (
    <div className="app">
      <CommandBar
        title="Overview"
        onOpenPalette={openPalette}
        right={
          <>
            <button type="button" className="btn btn--primary focusable" onClick={() => navigate('/app/prep')}>
              ＋ Upload file
            </button>
            <button type="button" className="btn btn--secondary focusable" onClick={() => navigate('/app/prep')}>
              ＋ New workflow
            </button>
            <span className="cmdbar__rule" />
          </>
        }
      />

      <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
        {/* ---------------- hero ---------------- */}
        <div style={{ padding: '24px 28px 4px' }}>
          <div
            style={{
              position: 'relative',
              overflow: 'hidden',
              maxWidth: 1200,
              margin: '0 auto',
              border: '1px solid var(--border)',
              borderRadius: 20,
              background: 'var(--bg-1)',
              backgroundImage:
                'radial-gradient(120% 90% at 88% -10%, var(--accent-soft) 0%, transparent 55%), radial-gradient(var(--border) 1px, transparent 1px)',
              backgroundSize: 'auto, 26px 26px',
              backgroundPosition: '0 0, -8px -8px',
              boxShadow: 'var(--shadow)',
            }}
          >
            <div style={{ position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 40, alignItems: 'center', padding: '44px 44px 46px' }}>
              <div style={{ minWidth: 0 }}>
                <span className="chip-flat">
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 0 3px var(--accent-soft)' }} />
                  <span className="mono" style={{ fontSize: 10, fontWeight: 500, letterSpacing: '0.12em', color: 'var(--fg-2)' }}>{today}</span>
                </span>

                <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.04, marginTop: 22 }}>
                  {firstRun ? `Welcome, ${name}.` : `Good ${greeting()}, ${name}.`}
                </div>
                <div
                  style={{
                    fontSize: 44,
                    fontWeight: 600,
                    letterSpacing: '-0.03em',
                    lineHeight: 1.04,
                    marginTop: 2,
                    background: 'linear-gradient(92deg, var(--accent) 0%, var(--t-float) 100%)',
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                    width: 'fit-content',
                  }}
                >
                  {firstRun ? 'Let’s turn your first file into ready data.' : 'From raw files to ready data.'}
                </div>

                <p style={{ fontSize: 14, color: 'var(--fg-1)', lineHeight: 1.5, marginTop: 18, maxWidth: 470, textWrap: 'pretty' }}>
                  {firstRun ? (
                    <>
                      Upload a file to start a session — clean, transform and explore it, then save the result as a
                      reusable <b style={{ color: 'var(--fg-0)', fontWeight: 500 }}>dataset</b> or{' '}
                      <b style={{ color: 'var(--fg-0)', fontWeight: 500 }}>workflow</b>.
                    </>
                  ) : (
                    <>
                      You have <b style={{ color: 'var(--fg-0)', fontWeight: 500 }}>{datasets.length} datasets</b> ready
                      for a closer look, and{' '}
                      <b style={{ color: 'var(--fg-0)', fontWeight: 500 }}>{overview?.attention?.length ?? 0} things</b>{' '}
                      worth cleaning before your next run.
                    </>
                  )}
                </p>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 26 }}>
                  <button
                    type="button"
                    className="focusable"
                    onClick={() => navigate('/app/prep')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      height: 40,
                      padding: '0 20px',
                      borderRadius: 9,
                      background: 'linear-gradient(96deg, var(--accent) 0%, var(--violet) 100%)',
                      color: '#fff',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                      boxShadow: '0 6px 18px var(--accent-soft)',
                    }}
                  >
                    Upload a file <span style={{ fontSize: 14 }}>→</span>
                  </button>
                  <button
                    type="button"
                    className="focusable"
                    onClick={() => navigate('/app/library')}
                    style={{ height: 40, padding: '0 18px', borderRadius: 9, background: 'var(--bg-2)', border: '1px solid var(--border-strong)', fontSize: 13, fontWeight: 500, cursor: 'pointer' }}
                  >
                    {firstRun ? 'See how it works' : 'Browse library'}
                  </button>
                </div>
              </div>

              {firstRun ? <GettingStarted /> : <StoredCard overview={overview} datasets={datasets} />}
            </div>
          </div>
        </div>

        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 28px 48px', display: 'flex', flexDirection: 'column', gap: 22 }}>
          {/* ---------------- continue working ---------------- */}
          {!firstRun && snap && (
            <section>
              <div className="meta" style={{ marginBottom: 8 }}>Continue working</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 12, padding: 18 }}>
                <span style={{ flex: '0 0 auto', width: 44, height: 44, borderRadius: 11, background: 'var(--accent-soft)', border: '1px solid var(--accent-line)', display: 'grid', placeItems: 'center', color: 'var(--accent)' }}>
                  <Icon name="sheet" size={20} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>{snap.datasetName}</span>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>
                      · {fmtCount(snap.rowCount)} rows in session
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                    {snap.steps.length === 0 && <span style={{ fontSize: 12, color: 'var(--fg-3)' }}>No steps recorded yet.</span>}
                    {snap.steps.map((s, i) => (
                      <span key={i} className="mono" style={{ display: 'inline-flex', alignItems: 'center', height: 21, padding: '0 9px', borderRadius: 6, fontSize: 10, color: 'var(--fg-1)', background: 'var(--bg-3)', border: '1px solid var(--border)' }}>
                        {s.op}
                      </span>
                    ))}
                  </div>
                </div>
                <div style={{ flex: '0 0 auto', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 9 }}>
                  <button type="button" className="focusable" onClick={() => navigate('/app/workspace')} style={{ height: 34, padding: '0 16px', borderRadius: 8, background: 'var(--accent)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    Resume in workspace →
                  </button>
                  <span className="mono" style={{ fontSize: 10, color: snap.dirty ? 'var(--warn)' : 'var(--fg-3)' }}>
                    {snap.steps.length} step{snap.steps.length === 1 ? '' : 's'} {snap.dirty ? 'unsaved' : 'recorded'}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* ---------------- jump to ---------------- */}
          <section>
            <div className="meta" style={{ marginBottom: 8 }}>Jump to</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
              <NavCard
                icon="table"
                color="var(--t-float)"
                bg="var(--t-float-bg)"
                title="Prep canvas"
                desc="Start here — upload files, build & join tables, then send to the workspace"
                onClick={() => navigate('/app/prep')}
              />
              <NavCard
                icon="library"
                color="var(--accent)"
                bg="var(--accent-soft)"
                title="Library"
                desc="Continue a previous dataset or a saved workflow"
                onClick={() => navigate('/app/library')}
              />
            </div>
          </section>

          {firstRun ? (
            <>
              <HowItWorks />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <EmptyCollection title="Datasets" desc="Immutable stored data. Every upload, join and materialization lands here." icon="database" />
                <EmptyCollection title="Workflows" desc="Recorded steps with no data attached — replay them on any compatible dataset." icon="branch" />
              </div>
            </>
          ) : (
            <>
              {/* ---------------- stat tiles ---------------- */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                <StatTile icon="database" color="var(--accent)" bg="var(--accent-soft)" value={datasets.length} label="datasets" delta={`${datasets.filter((d) => !d.seeded).length} added`} deltaTone="var(--ok)" />
                <StatTile icon="hdd" color="var(--t-float)" bg="var(--t-float-bg)" value={overview ? overview.totalMb : 0} label="stored on disk" bytes delta="on this box" deltaTone="var(--fg-3)" />
                <StatTile icon="branch" color="var(--warn)" bg="var(--t-date-bg)" value={workflows.length} label="workflows" delta={`${workflows.filter((w) => w.runs === 0).length} unrun`} deltaTone="var(--warn)" />
                <StatTile icon="pen" color="var(--fg-1)" bg="var(--bg-3)" value={overview?.attention?.length ?? 0} label="need attention" delta="flagged at ingest" deltaTone="var(--fg-3)" />
              </div>

              {/* ---------------- two column ---------------- */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 20, alignItems: 'start' }}>
                <Panel title="Recent datasets" action={<button type="button" className="focusable" style={{ fontSize: 11, color: 'var(--accent)', cursor: 'pointer' }} onClick={() => navigate('/app/library')}>View all →</button>}>
                  {datasets.slice(0, 5).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className="focusable"
                      onClick={async () => { await open(d.id); navigate('/app/workspace'); }}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 16px', borderBottom: '1px solid var(--border)', cursor: 'pointer', width: '100%', textAlign: 'left' }}
                    >
                      <span style={{ flex: '0 0 auto', width: 28, height: 28, borderRadius: 8, background: 'var(--bg-3)', display: 'grid', placeItems: 'center', color: d.sourceKind === 'upload' ? 'var(--accent)' : 'var(--t-float)' }}>
                        <Icon name={d.sourceKind === 'join' ? 'merge' : d.sourceKind === 'mat' ? 'layers' : 'sheet'} size={15} />
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</span>
                        <span className="mono" style={{ display: 'block', fontSize: 10, color: 'var(--fg-3)', marginTop: 3 }}>
                          {fmtCount(d.rowCount)} rows × {d.colCount}
                        </span>
                      </span>
                      <span className="mono" style={{ fontSize: 10, color: 'var(--fg-2)', background: 'var(--bg-3)', padding: '2px 7px', borderRadius: 4 }}>{d.source}</span>
                      <span className="mono" style={{ width: 60, textAlign: 'right', fontSize: 11, color: 'var(--fg-2)' }}>{fmtBytes(d.sizeMb)}</span>
                      <span style={{ color: 'var(--fg-3)', fontSize: 12 }}>→</span>
                    </button>
                  ))}
                </Panel>

                <Panel
                  title="Needs attention"
                  action={<span className="pill pill--warn">{overview?.attention?.length ?? 0} items</span>}
                >
                  {(overview?.attention || []).map((a, i) => (
                    <button
                      key={`${a.name}-${i}`}
                      type="button"
                      className="focusable"
                      onClick={async () => { if (a.datasetId) { await open(a.datasetId); navigate('/app/workspace'); } else navigate('/app/library'); }}
                      style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 16px', borderBottom: '1px solid var(--border)', cursor: 'pointer', width: '100%', textAlign: 'left' }}
                    >
                      <span
                        style={{
                          flex: '0 0 auto',
                          width: 28,
                          height: 28,
                          borderRadius: '50%',
                          display: 'grid',
                          placeItems: 'center',
                          color: toneColor(a.tone),
                          background: `color-mix(in oklab, ${toneColor(a.tone)} 15%, transparent)`,
                        }}
                      >
                        <Icon name={a.tone === 'muted' ? 'slash' : 'alert'} size={15} />
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span className="mono" style={{ display: 'block', fontSize: 12 }}>{a.name}</span>
                        <span style={{ display: 'block', fontSize: 11, color: 'var(--fg-2)', marginTop: 2 }}>{a.desc}</span>
                      </span>
                      <span className="pill" style={{ color: toneColor(a.tone), background: `color-mix(in oklab, ${toneColor(a.tone)} 15%, transparent)` }}>{a.chip}</span>
                    </button>
                  ))}
                  <div style={{ padding: '11px 16px', fontSize: 11, color: 'var(--fg-2)', lineHeight: 1.5 }}>
                    Flagged at ingest — nothing was dropped. Open a dataset to clean it.
                  </div>
                </Panel>
              </div>

              {/* ---------------- meta charts ---------------- */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
                <MetaCard title="Datasets by source">
                  {(overview?.bySource || []).map((b) => {
                    const pct = datasets.length ? (b.count / datasets.length) * 100 : 0;
                    const color = b.kind === 'upload' ? 'var(--accent)' : b.kind === 'join' ? 'var(--warn)' : 'var(--t-float)';
                    return (
                      <div key={b.kind} style={{ marginBottom: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--fg-1)', marginBottom: 6 }}>
                          <span style={{ width: 8, height: 8, borderRadius: 2, background: color }} />
                          <span style={{ flex: 1 }}>{b.label}</span>
                          <span className="mono">{b.count}</span>
                        </div>
                        <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-3)', overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', borderRadius: 3, background: color, transition: 'width var(--m2-chart) var(--m2-ease)' }} />
                        </div>
                      </div>
                    );
                  })}
                </MetaCard>

                <MetaCard title="Rows under management" right={<span className="mono" style={{ fontSize: 11 }}>{fmtCount(datasets.reduce((a, d) => a + (d.rowCount || 0), 0))}</span>}>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 62 }}>
                    {datasets.slice(0, 6).map((d) => {
                      const max = Math.max(...datasets.map((x) => x.rowCount || 0), 1);
                      return (
                        <div
                          key={d.id}
                          title={`${d.name}: ${fmtCount(d.rowCount)} rows`}
                          className="chart-bar"
                          style={{ flex: 1, minWidth: 3, height: `${Math.max(8, ((d.rowCount || 0) / max) * 100)}%`, borderRadius: '3px 3px 0 0', background: 'linear-gradient(180deg, var(--accent) 0%, var(--accent-line) 100%)' }}
                        />
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    {datasets.slice(0, 6).map((d) => (
                      <span key={d.id} className="mono" style={{ flex: 1, textAlign: 'center', fontSize: 9, color: 'var(--fg-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {d.name.replace(/\.[a-z]+$/i, '').slice(0, 8)}
                      </span>
                    ))}
                  </div>
                </MetaCard>

                <MetaCard title="Most-used operations">
                  {(overview?.topOps || []).map((o) => {
                    const max = Math.max(...(overview?.topOps || []).map((x) => x.count), 1);
                    return (
                      <div key={o.name} style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 11 }}>
                        <span className="mono" style={{ width: 62, flex: '0 0 62px', fontSize: 11, color: 'var(--fg-1)' }}>{o.name}</span>
                        <div style={{ flex: 1, height: 7, borderRadius: 3, background: 'var(--bg-3)', overflow: 'hidden' }}>
                          <div style={{ width: `${(o.count / max) * 100}%`, height: '100%', borderRadius: 3, background: 'linear-gradient(90deg, var(--accent-line) 0%, var(--accent) 100%)', transition: 'width var(--m2-chart) var(--m2-ease)' }} />
                        </div>
                        <span className="mono" style={{ width: 28, textAlign: 'right', fontSize: 10, color: 'var(--fg-3)' }}>{o.count}</span>
                      </div>
                    );
                  })}
                  {!overview?.topOps?.length && <div style={{ fontSize: 12, color: 'var(--fg-3)' }}>No operations recorded yet.</div>}
                </MetaCard>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="statusbar">
        <span>
          {datasets.length} datasets · {workflows.length} workflows ·{' '}
          {fmtBytes(datasets.reduce((a, d) => a + (d.sizeMb || 0), 0))} stored
        </span>
        <span style={{ flex: 1 }} />
        <span>{snap ? `session live on ${snap.datasetName}` : 'No active session'}</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   pieces
   ------------------------------------------------------------------------ */

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
}

function toneColor(tone) {
  return tone === 'null' ? 'var(--q-null)' : tone === 'mismatch' ? 'var(--q-mismatch)' : 'var(--fg-2)';
}

/** Stored-data card with a smooth-curve sparkline that draws itself on mount. */
function StoredCard({ overview, datasets }) {
  const [ref, inView] = useInView(0.3);
  const totalMb = overview?.totalMb || 0;
  const value = useCountUp(totalMb >= 1024 ? totalMb / 1024 : totalMb, { start: inView, decimals: 2 });

  const path = useMemo(() => {
    const vals = datasets.map((d) => d.sizeMb || 0).sort((a, b) => a - b);
    const series = vals.length ? vals.map((_, i) => vals.slice(0, i + 1).reduce((a, b) => a + b, 0)) : [0];
    const W = 340;
    const H = 92;
    const pad = 8;
    const n = Math.max(series.length, 2);
    const max = Math.max(...series, 1);
    const xs = series.map((_, i) => pad + (i * (W - 2 * pad)) / (n - 1));
    const ys = series.map((v) => H - pad - (v / max) * (H - 2 * pad));
    let d = `M${xs[0].toFixed(1)},${ys[0].toFixed(1)}`;
    for (let i = 0; i < series.length - 1; i++) {
      const cx = ((xs[i] + xs[i + 1]) / 2).toFixed(1);
      d += ` C${cx},${ys[i].toFixed(1)} ${cx},${ys[i + 1].toFixed(1)} ${xs[i + 1].toFixed(1)},${ys[i + 1].toFixed(1)}`;
    }
    return { line: d, area: `${d} L${xs[xs.length - 1]},${H} L${xs[0]},${H} Z`, lastX: xs[xs.length - 1], lastY: ys[ys.length - 1] };
  }, [datasets]);

  return (
    <div ref={ref} style={{ flex: '0 0 auto', background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 14, padding: '18px 18px 16px', boxShadow: 'var(--shadow)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <span className="mono" style={{ fontSize: 10, fontWeight: 500, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-2)' }}>Stored data</span>
        <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>cumulative</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span className="tnum" style={{ fontSize: 40, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1 }}>
          {value} {totalMb >= 1024 ? 'GB' : 'MB'}
        </span>
        <span style={{ fontSize: 12, color: 'var(--fg-2)' }}>across {datasets.length} datasets</span>
      </div>
      <svg viewBox="0 0 340 92" preserveAspectRatio="none" style={{ width: '100%', height: 88, display: 'block', marginTop: 14 }} aria-hidden="true">
        <defs>
          <linearGradient id="ovStroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="var(--accent)" />
            <stop offset="1" stopColor="var(--t-float)" />
          </linearGradient>
          <linearGradient id="ovFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.28" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={path.area} fill="url(#ovFill)" />
        <path
          d={path.line}
          fill="none"
          stroke="url(#ovStroke)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ strokeDasharray: 1200, strokeDashoffset: inView ? 0 : 1200, transition: 'stroke-dashoffset 1200ms var(--m1-ease-out)' }}
        />
        <circle cx={path.lastX} cy={path.lastY} r="3.5" fill="var(--t-float)" stroke="var(--bg-2)" strokeWidth="2" />
      </svg>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <span style={{ fontSize: 12, color: 'var(--fg-1)' }}>
          Largest: <span style={{ color: 'var(--fg-0)' }}>{datasets[0]?.name || '—'}</span>
        </span>
      </div>
    </div>
  );
}

function GettingStarted() {
  const steps = [
    { icon: 'upload', title: 'Upload a file', desc: 'CSV, XLSX, Parquet or JSON' },
    { icon: 'sliders', title: 'Prep & explore', desc: 'Clean, cast, filter, join' },
    { icon: 'save', title: 'Save & reuse', desc: 'Materialize or save as workflow' },
  ];
  return (
    <div style={{ flex: '0 0 auto', background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 14, padding: '18px 18px 16px', boxShadow: 'var(--shadow)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <span className="mono" style={{ fontSize: 10, fontWeight: 500, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-2)' }}>Getting started</span>
        <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>0 of 3</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {steps.map((s) => (
          <div key={s.title} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '9px 10px', borderRadius: 9, background: 'var(--bg-3)' }}>
            <span style={{ flex: '0 0 auto', width: 28, height: 28, borderRadius: 8, background: 'var(--bg-4)', border: '1px solid var(--border)', display: 'grid', placeItems: 'center', color: 'var(--fg-1)' }}>
              <Icon name={s.icon} size={15} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600 }}>{s.title}</div>
              <div style={{ fontSize: 11, color: 'var(--fg-2)', marginTop: 1 }}>{s.desc}</div>
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)', fontSize: 12, color: 'var(--fg-1)' }}>
        No datasets yet — everything starts with a file.
      </div>
    </div>
  );
}

function HowItWorks() {
  const items = [
    { n: '01', icon: 'upload', color: 'var(--accent)', bg: 'var(--accent-soft)', title: 'Upload & profile', desc: 'Add a file. We read the schema, infer types and surface null / mismatch counts before you touch a thing.' },
    { n: '02', icon: 'sliders', color: 'var(--t-date)', bg: 'var(--t-date-bg)', title: 'Prep & explore', desc: 'Clean, cast, filter, join and summarize on the canvas and in the workspace. Every step is recorded as a recipe.' },
    { n: '03', icon: 'save', color: 'var(--t-float)', bg: 'var(--t-float-bg)', title: 'Save & reuse', desc: 'Materialize the result as an immutable dataset, or save the recipe as a workflow to re-run on new data.' },
  ];
  return (
    <section>
      <div className="meta" style={{ marginBottom: 8 }}>How it works</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {items.map((s) => (
          <div key={s.n} style={{ display: 'flex', flexDirection: 'column', gap: 12, background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 11, padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ width: 34, height: 34, borderRadius: 9, background: s.bg, display: 'grid', placeItems: 'center', color: s.color }}>
                <Icon name={s.icon} size={18} />
              </span>
              <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>{s.n}</span>
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{s.title}</div>
              <div style={{ fontSize: 12, color: 'var(--fg-2)', lineHeight: 1.5, textWrap: 'pretty' }}>{s.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function EmptyCollection({ title, desc, icon }) {
  return (
    <div style={{ background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', height: 42, padding: '0 16px', borderBottom: '1px solid var(--border)' }}>
        <span className="meta">{title}</span>
        <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)', marginLeft: 8 }}>0</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '32px 20px', textAlign: 'center' }}>
        <span style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--bg-3)', display: 'grid', placeItems: 'center', color: 'var(--fg-3)' }}>
          <Icon name={icon} size={18} />
        </span>
        <div style={{ fontSize: 12, color: 'var(--fg-2)', lineHeight: 1.5, maxWidth: 280, textWrap: 'pretty' }}>{desc}</div>
      </div>
    </div>
  );
}

function NavCard({ icon, color, bg, title, desc, onClick }) {
  return (
    <button
      type="button"
      className="focusable navcard"
      onClick={onClick}
      style={{ display: 'flex', flexDirection: 'column', gap: 12, background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 10, padding: 16, textAlign: 'left', cursor: 'pointer', transition: 'transform var(--m2-panel) var(--m2-ease), background var(--m2-panel) linear' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ width: 40, height: 40, borderRadius: 10, background: bg, display: 'grid', placeItems: 'center', color }}>
          <Icon name={icon} size={20} />
        </span>
        <span style={{ fontSize: 13, color: 'var(--fg-3)' }}>→</span>
      </div>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 3 }}>{title}</div>
        <div style={{ fontSize: 11, color: 'var(--fg-2)', lineHeight: 1.4 }}>{desc}</div>
      </div>
    </button>
  );
}

function StatTile({ icon, color, bg, value, label, delta, deltaTone, bytes }) {
  const [ref, inView] = useInView(0.4);
  const counted = useCountUp(bytes ? (value >= 1024 ? value / 1024 : value) : value, { start: inView, decimals: bytes ? 2 : 0 });
  return (
    <div ref={ref} style={{ background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 11, padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ width: 30, height: 30, borderRadius: 8, background: bg, display: 'grid', placeItems: 'center', color }}>
          <Icon name={icon} size={16} />
        </span>
        <span className="pill" style={{ color: deltaTone, background: `color-mix(in oklab, ${deltaTone} 13%, transparent)` }}>{delta}</span>
      </div>
      <div>
        <div className="mono tnum" style={{ fontSize: 24, lineHeight: 1 }}>
          {counted}
          {bytes && <span style={{ fontSize: 12, color: 'var(--fg-2)', marginLeft: 3 }}>{value >= 1024 ? 'GB' : 'MB'}</span>}
        </div>
        <div style={{ fontSize: 11, color: 'var(--fg-2)', marginTop: 7 }}>{label}</div>
      </div>
    </div>
  );
}

function Panel({ title, action, children }) {
  return (
    <div style={{ background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 42, padding: '0 16px', borderBottom: '1px solid var(--border)' }}>
        <span className="meta">{title}</span>
        {action}
      </div>
      {children}
    </div>
  );
}

function MetaCard({ title, right, children }) {
  return (
    <div style={{ background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 12, padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 14 }}>
        <span className="meta">{title}</span>
        {right}
      </div>
      {children}
    </div>
  );
}
