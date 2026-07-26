import { Link } from 'react-router-dom';
import { ThemeToggle, useTheme } from '../lib/ThemeContext.jsx';
import { TypeBadge, QualityBar, Sparkbars, Switch } from '../components/ui.jsx';

/* ============================================================================
   /foundations — the living style guide.

   Ported from data_UI_design/Foundations.dc.html and extended with a Motion
   section documenting both tiers. This page exists to catch drift: if a token
   changes and this page still looks right, the change was safe.
   ========================================================================= */

const SURFACES = [
  ['bg-0', '#121317'],
  ['bg-1', '#17181c'],
  ['bg-2', '#1c1d22'],
  ['bg-3', '#23252b'],
  ['bg-4', '#2a2d34'],
  ['border', '#2b2e35'],
  ['border+', '#3a3e47'],
];

const TEXTS = [
  ['fg-0 · primary', '#e6e8ec', 'Primary'],
  ['fg-1 · secondary', '#a7abb4', 'Secondary'],
  ['fg-2 · meta', '#71767f', 'Meta label'],
  ['fg-3 · muted / null', '#4d525b', 'Muted · ∅'],
];

const TYPES = ['int', 'float', 'str', 'date', 'bool'];

const TYPE_SCALE = [
  ['Section header', '13px / 600', { fontSize: 13, fontWeight: 600, color: 'var(--fg-0)' }],
  ['Base UI text', '13px / 400', { fontSize: 13, color: 'var(--fg-0)' }],
  ['Secondary text', '12px / 400', { fontSize: 12, color: 'var(--fg-1)' }],
  ['META LABEL', '11px / 600 · uppercase', { fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--fg-2)' }],
];

const MOTION_T1 = [
  ['--m1-reveal', '480ms', 'scroll reveal — 24px rise + fade, fires once'],
  ['--m1-reveal-stagger', '60ms', 'delay between revealed siblings'],
  ['--m1-page', '220ms', 'marketing route cross-fade'],
  ['--m1-magnet', '320ms', 'CTA magnetic settle (spring)'],
  ['--m1-ambient', '20s', 'hero gradient drift cycle'],
];

const MOTION_T2 = [
  ['--m2-popover', '100ms', 'popovers, menus, hover tints'],
  ['--m2-panel', '120ms', 'panel collapse / dialog scale'],
  ['--m2-cell', '150ms', 'row & cell updates, quality bar tween'],
  ['--m2-chart', '200ms', 'chart bars grow from baseline'],
  ['--m2-flash', '400ms', 'changed-cell accent flash fade'],
];

const Q = { valid: 81, null: 15, mismatched: 4, nullCount: 1926, mismatchCount: 512, total: 12000 };

export default function Foundations() {
  const { reduced, setReduced } = useTheme();

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-0)', color: 'var(--fg-0)', fontSize: 13, lineHeight: 1.5 }}>
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          height: 48,
          padding: '0 28px',
          background: 'var(--bg-1)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 14 }}>Foundations</span>
        <span style={{ fontSize: 12, color: 'var(--fg-2)' }}>
          Design tokens &amp; component inventory · self-hosted data prep tool
        </span>
        <div style={{ flex: 1 }} />
        <Link to="/app" className="btn btn--secondary focusable" style={{ textDecoration: 'none' }}>
          Back to app
        </Link>
        <ThemeToggle />
      </div>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '32px 28px 80px', display: 'flex', flexDirection: 'column', gap: 40 }}>
        {/* ================= 01 COLOR ================= */}
        <section>
          <SectionKicker n="01" title="Color" />
          <h2 style={h2}>Near-neutral cool-grey chrome. Color spent only on data semantics.</h2>
          <p style={lede}>
            The interface is almost monochrome. Because chrome is grey, a single amber “15% nulls” bar carries real
            weight — that budget is protected by keeping everything else neutral.
          </p>

          <div className="mono" style={caption}>SURFACE RAMP · cool grey, chroma near-zero</div>
          <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden', marginBottom: 20 }}>
            {SURFACES.map(([name, hex]) => (
              <div key={name} style={{ flex: 1 }}>
                <div style={{ height: 56, background: `var(--${name.replace('+', '-strong')})`, borderRight: '1px solid var(--border)' }} />
                <div style={{ padding: '6px 8px', background: 'var(--bg-1)', borderRight: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11, fontWeight: 500 }}>{name}</div>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>{hex}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <div>
              <div className="mono" style={caption}>TEXT RAMP</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {TEXTS.map(([name, hex, sample], i) => (
                  <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 6 }}>
                    <span style={{ fontSize: 14, fontWeight: 500, color: `var(--fg-${i})`, width: 150 }}>{sample}</span>
                    <span style={{ fontSize: 12, color: 'var(--fg-1)', flex: 1 }}>{name}</span>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>{hex}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="mono" style={caption}>ACCENT · one restrained blue for primary action &amp; active state</div>
              <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                <div style={{ flex: 1, height: 72, borderRadius: 6, background: 'var(--accent)', display: 'flex', alignItems: 'flex-end', padding: 8 }}>
                  <span className="mono" style={{ fontSize: 10, color: '#fff' }}>accent</span>
                </div>
                <div style={{ flex: 1, height: 72, borderRadius: 6, background: 'var(--accent-soft)', border: '1px solid var(--accent-line)', display: 'flex', alignItems: 'flex-end', padding: 8 }}>
                  <span className="mono" style={{ fontSize: 10, color: 'var(--accent)' }}>accent-soft</span>
                </div>
              </div>
              <div className="mono" style={caption}>CHART SERIES · categorical, muted</div>
              <div style={{ display: 'flex', gap: 6 }}>
                {['var(--accent)', 'var(--t-float)', 'var(--t-date)', 'var(--t-str)', 'var(--t-bool)', 'var(--q-mismatch)'].map((c) => (
                  <div key={c} style={{ flex: 1, height: 34, borderRadius: 5, background: c }} />
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginTop: 20 }}>
            <div>
              <div className="mono" style={caption}>TYPE BADGES · the only color inside the grid header</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {TYPES.map((t) => <TypeBadge key={t} type={t} />)}
              </div>
            </div>
            <div>
              <div className="mono" style={caption}>QUALITY / STATE · valid · null · mismatched</div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                {[['valid', '--q-valid'], ['null', '--q-null'], ['mismatched', '--q-mismatch']].map(([n, v]) => (
                  <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span style={{ width: 12, height: 12, borderRadius: 3, background: `var(${v})` }} />
                    <span style={{ fontSize: 12, color: 'var(--fg-1)' }}>{n}</span>
                  </div>
                ))}
              </div>
              <QualityBar q={Q} height={8} style={{ marginTop: 12, borderRadius: 3 }} />
              <div className="mono" style={{ fontSize: 10, color: 'var(--fg-3)', marginTop: 5 }}>
                weight_kg — 81% valid · 15% null · 4% mismatched
              </div>
            </div>
          </div>
        </section>

        <Rule />

        {/* ================= 02 TYPE / SPACE ================= */}
        <section>
          <SectionKicker n="02" title="Type, space, radius, motion" />
          <h2 style={h2}>Nothing on screen is 16px. Density is the strongest signal of a professional tool.</h2>

          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 24 }}>
            <div>
              <div className="mono" style={caption}>TYPE SCALE · Inter for chrome, JetBrains Mono for figures</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {TYPE_SCALE.map(([sample, spec, style]) => (
                  <div key={sample} style={{ display: 'flex', alignItems: 'baseline', gap: 14, borderBottom: '1px solid var(--border)', paddingBottom: 9 }}>
                    <span style={style}>{sample}</span>
                    <div style={{ flex: 1 }} />
                    <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>{spec}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingTop: 2 }}>
                  <span className="mono tnum" style={{ fontSize: 13, color: 'var(--fg-0)' }}>1,284,003 · 412.60 · ∅</span>
                  <div style={{ flex: 1 }} />
                  <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>tabular figures · null glyph</span>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div>
                <div className="mono" style={caption}>SPACING · 4px scale</div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14 }}>
                  {[4, 8, 12, 16, 24].map((px) => (
                    <div key={px} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: px, height: px, background: 'var(--accent-soft)', border: '1px solid var(--accent-line)', borderRadius: 3 }} />
                      <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>{px}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="mono" style={caption}>RADIUS · 4–6px max · pills only for tags</div>
                <div style={{ display: 'flex', gap: 12 }}>
                  {[4, 6].map((r) => (
                    <div key={r} style={{ width: 56, height: 40, background: 'var(--bg-3)', border: '1px solid var(--border-strong)', borderRadius: r, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 3 }}>
                      <span className="mono" style={{ fontSize: 9, color: 'var(--fg-3)' }}>{r}</span>
                    </div>
                  ))}
                  <div style={{ height: 40, padding: '0 12px', background: 'var(--t-int-bg)', borderRadius: 999, display: 'flex', alignItems: 'center' }}>
                    <span className="mono" style={{ fontSize: 9, color: 'var(--t-int)' }}>tag pill</span>
                  </div>
                </div>
              </div>
              <div>
                <div className="mono" style={caption}>DEPLOYMENT · no external origins</div>
                <p style={{ fontSize: 12, color: 'var(--fg-1)', lineHeight: 1.6, maxWidth: 340, margin: 0 }}>
                  Fonts, icons and charts are all local. Nothing in this build makes a network request at runtime —
                  required for air-gapped on-prem deployment.
                </p>
              </div>
            </div>
          </div>
        </section>

        <Rule />

        {/* ================= 03 MOTION ================= */}
        <section>
          <SectionKicker n="03" title="Motion" />
          <h2 style={h2}>Two tiers, strictly zoned.</h2>
          <p style={lede}>
            Tier 1 lives in the marketing and auth shell and is allowed to be expressive. Tier 2 lives inside the tool,
            where motion exists only to explain a state change — never to decorate. Nothing anywhere gets an ad-hoc
            duration.
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18, padding: '10px 14px', background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8 }}>
            <Switch checked={reduced} onChange={setReduced} label="Force reduced motion" />
            <span style={{ fontSize: 11, color: 'var(--fg-2)' }}>
              Mirrors <span className="mono">prefers-reduced-motion</span>; both paths resolve through the same tokens.
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <MotionTable title="TIER 1 · marketing &amp; auth" rows={MOTION_T1} />
            <MotionTable title="TIER 2 · application" rows={MOTION_T2} />
          </div>
        </section>

        <Rule />

        {/* ================= 04 COMPONENTS ================= */}
        <section>
          <SectionKicker n="04" title="Component inventory" />
          <h2 style={h2}>28px controls · every state shown.</h2>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px 28px' }}>
            <Card title="Buttons">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <span className="btn btn--primary">Primary</span>
                <span className="btn btn--secondary">Secondary</span>
                <span className="btn btn--ghost">Ghost</span>
                <span className="btn btn--danger">Destructive</span>
                <span className="btn btn--secondary is-disabled">Disabled</span>
              </div>
            </Card>

            <Card title="Inputs &amp; select">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="field" style={{ display: 'flex', alignItems: 'center', color: 'var(--fg-2)' }}>Placeholder text…</div>
                <div className="field mono" style={{ display: 'flex', alignItems: 'center', borderColor: 'var(--accent)', boxShadow: '0 0 0 3px var(--accent-soft)' }}>weight_kg</div>
                <div className="field" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  mean<span style={{ color: 'var(--fg-2)', fontSize: 10 }}>▾</span>
                </div>
                <div className="field field--invalid" style={{ display: 'flex', alignItems: 'center' }}>invalid expression</div>
              </div>
            </Card>

            <Card title="Tags &amp; quality bar">
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                <span className="pill pill--terminal"><span className="pill__dot" />TERMINAL</span>
                <span className="pill pill--chainable">CHAINABLE</span>
                <span className="pill pill--ok"><span className="pill__dot" />Live</span>
                <span className="pill pill--warn">⋈ JOIN</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <QualityBar q={{ valid: 100, null: 0, mismatched: 0, nullCount: 0, mismatchCount: 0 }} />
                <QualityBar q={{ valid: 65, null: 35, mismatched: 0, nullCount: 4200, mismatchCount: 0 }} />
                <QualityBar q={Q} />
              </div>
            </Card>

            <Card title="Grid header cell">
              <div style={{ width: 160, padding: '6px 8px', background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 6, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ flex: 1, fontSize: 12, fontWeight: 500 }}>weight_kg</span>
                  <span style={{ fontSize: 11, color: 'var(--accent)' }}>↓</span>
                  <TypeBadge type="float" />
                </div>
                <QualityBar q={Q} />
                <Sparkbars values={[0.3, 0.7, 0.9, 0.8, 0.6, 0.45, 0.3, 0.2, 0.15, 0.1, 0.08, 0.05]} />
              </div>
            </Card>

            <Card title="Context menu">
              <div style={{ width: 206, background: 'var(--bg-4)', border: '1px solid var(--border-strong)', borderRadius: 7, boxShadow: 'var(--shadow)', padding: '4px 0 6px' }}>
                <div className="menu__title">weight_kg</div>
                <div className="menu__item"><span className="menu__icon">↑</span>Sort ascending</div>
                <div className="menu__item" style={{ background: 'var(--accent-soft)' }}><span className="menu__icon">⤳</span>Cast type…</div>
                <div className="menu__item">
                  <span className="menu__icon">#</span><span style={{ flex: 1 }}>value_counts</span>
                  <span style={{ fontSize: 9, fontWeight: 600, color: 'var(--t-date)' }}>TERM</span>
                </div>
              </div>
            </Card>

            <Card title="Toast &amp; splitter">
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 9, padding: '9px 14px', background: 'var(--bg-4)', border: '1px solid var(--border-strong)', borderRadius: 7, boxShadow: 'var(--shadow)', fontSize: 12, marginBottom: 16 }}>
                <span className="toast__dot" />Save workflow — 5 recipe steps persisted
              </div>
              <div style={{ display: 'flex', height: 44, border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
                <div style={{ flex: 1, background: 'var(--bg-2)' }} />
                <div style={{ width: 3, background: 'var(--accent-line)', cursor: 'col-resize' }} />
                <div style={{ flex: 1, background: 'var(--bg-2)' }} />
              </div>
            </Card>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px 28px', marginTop: 20 }}>
            <Card title="Focus · keyboard — canonical ring, all interactive elements">
              <p style={{ fontSize: 11, color: 'var(--fg-2)', marginTop: -6, marginBottom: 14 }}>
                <span className="mono">outline: 2px solid var(--accent); outline-offset: 1px;</span> plus a soft accent
                glow. The only focus indicator in the system — legible on every surface, both themes.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
                <span className="btn btn--primary" style={ring}>Primary — focused</span>
                <span className="field mono" style={{ width: 'auto', display: 'inline-flex', alignItems: 'center', ...ring }}>weight_kg — focused</span>
              </div>
            </Card>
            <Card title="Grid keyboard model">
              <p style={{ fontSize: 12, color: 'var(--fg-2)', lineHeight: 1.6, margin: 0 }}>
                Arrow keys move the focused cell. The column context menu is reachable via Menu key / Shift+F10. Enter
                or Space activates the focused control. Three simultaneous states in the grid: selected column (tint +
                inset accent line), focused row (subtle tint), focused cell (canonical ring).
              </p>
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}

const h2 = { fontSize: 16, fontWeight: 600, margin: '0 0 2px' };
const lede = { fontSize: 12, color: 'var(--fg-2)', margin: '0 0 18px', maxWidth: 640, lineHeight: 1.6 };
const caption = { fontSize: 11, color: 'var(--fg-3)', marginBottom: 8 };
const ring = { outline: '2px solid var(--accent)', outlineOffset: 1, boxShadow: '0 0 0 4px var(--accent-soft)' };

function SectionKicker({ n, title }) {
  return (
    <div className="meta" style={{ letterSpacing: '0.08em', marginBottom: 4 }}>
      {n} — {title}
    </div>
  );
}
function Rule() {
  return <div style={{ height: 1, background: 'var(--border)' }} />;
}
function Card({ title, children }) {
  return (
    <div style={{ background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8, padding: 16 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-1)', marginBottom: 14 }}>{title}</div>
      {children}
    </div>
  );
}
function MotionTable({ title, rows }) {
  return (
    <div style={{ background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
      <div className="meta" style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>{title}</div>
      {rows.map(([token, val, note]) => (
        <div key={token} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', borderBottom: '1px solid var(--border)' }}>
          <span className="mono" style={{ fontSize: 11, color: 'var(--accent)', width: 168, flex: '0 0 168px' }}>{token}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--fg-0)', width: 56 }}>{val}</span>
          <span style={{ fontSize: 11, color: 'var(--fg-2)', flex: 1 }}>{note}</span>
        </div>
      ))}
    </div>
  );
}
