import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { CATALOG, STAGES, isTerminal } from '../api/operations.js';
import { useCountUp, useInView, useParallax, useReveal, useSpotlight } from '../lib/hooks.js';
import { MagneticLink, MarketingFooter, MarketingNav } from './Chrome.jsx';
import {
  CanvasVisual,
  ChartVisual,
  HeroShot,
  MismatchVisual,
  NullVisual,
  RecipeVisual,
} from './ProductShot.jsx';
import './marketing.css';

/* ============================================================================
   The landing page.

   The strongest asset available is the product itself, so every section shows
   real UI driven by the same seed data and the same engine the app runs on.
   No stock imagery, no invented numbers.
   ========================================================================= */

export default function Landing() {
  return (
    <div className="mk">
      <a className="skip-link" href="#main">Skip to content</a>
      <MarketingNav />
      <main id="main">
        <Hero />
        <Problem />
        <HowItWorks />
        <Features />
        <Operations />
        <Security />
        <FinalCta />
      </main>
      <MarketingFooter />
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Hero
   ------------------------------------------------------------------------ */

function Hero() {
  const parallax = useParallax(26);
  const words = 'From raw files to ready data.'.split(' ');

  return (
    <section className="hero">
      <div className="hero__bg ambient" aria-hidden="true" />
      <div className="hero__grid" aria-hidden="true" />
      <div className="hero__grain" aria-hidden="true" />

      <div className="mk__wrap">
        <div className="hero__layout">
          <div>
            <span className="chip">
              <span className="chip__dot" />
              Self-hosted · v1.0
            </span>

            <h1 className="h1">
              <span>Messy data in.</span>
              <span className="h1__grad">
                {/* A plain space, and it must sit OUTSIDE the inline-block:
                    a non-breaking space (or one tucked inside the box) leaves
                    the words with no break opportunity, and the headline
                    refuses to wrap on narrow screens. */}
                {words.map((w, i) => (
                  <span key={i}>
                    <span className="word" style={{ '--word-delay': `${180 + i * 40}ms` }}>
                      {w}
                    </span>
                    {i < words.length - 1 ? ' ' : ''}
                  </span>
                ))}
              </span>
            </h1>

            <p className="lede">
              Upload a file and see what’s actually in it — nulls counted, types inferred, mismatches flagged before you
              touch a thing. Then clean it, join it, and save the recipe as a workflow you can replay on next month’s
              export.
            </p>

            <div className="hero__cta">
              <MagneticLink to="/signup">
                Start free trial
                <Icon name="arrowRight" size={16} />
              </MagneticLink>
              <Link to="/login" className="mkbtn mkbtn--ghost focusable">
                Sign in
              </Link>
            </div>

            <p className="hero__trial">
              Or look around immediately — trial credentials <code>ADMIN</code> / <code>ADMIN</code>.
            </p>
          </div>

          <div ref={parallax} className="parallax">
            <HeroShot />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
   The problem
   ------------------------------------------------------------------------ */

const PROBLEMS = [
  {
    title: 'Nulls you find at the worst moment',
    body: 'A column is 15% empty and nothing told you until the aggregate came out wrong. Profiling happens at ingest here, not after the report.',
    visual: <NullVisual />,
  },
  {
    title: 'Values that lie about their type',
    body: 'A float column holding the literal string “N/A”. Every tool silently coerces it to zero. This one shows you the count and lets you decide.',
    visual: <MismatchVisual />,
  },
  {
    title: 'Work you can’t reproduce',
    body: 'The cleaning lived in a notebook someone deleted. Every step you run is recorded as a recipe you can save, replay and hand over.',
    visual: <RecipeVisual />,
  },
];

function Problem() {
  const ref = useReveal();
  return (
    <section className="sec" ref={ref}>
      <div className="mk__wrap">
        <div className="sec__head reveal">
          <div className="sec__kicker">The problem</div>
          <h2 className="sec__title">Raw files are hostile until something profiles them.</h2>
          <p className="sec__lede">
            Nothing here is dropped, coerced or silently fixed. It’s counted, surfaced, and left for you to act on.
          </p>
        </div>
        <div className="cards3">
          {PROBLEMS.map((p, i) => (
            <ProblemCard key={p.title} {...p} delay={i * 60} />
          ))}
        </div>
      </div>
    </section>
  );
}

/** Its own component so the spotlight hook isn't called inside a loop. */
function ProblemCard({ title, body, visual, delay }) {
  const ref = useSpotlight();
  return (
    <article ref={ref} className="card spotlight reveal" style={{ '--reveal-delay': `${delay}ms` }}>
      <h3 className="card__title" style={{ marginTop: 0 }}>{title}</h3>
      <p className="card__body" style={{ marginBottom: 20 }}>{body}</p>
      {visual}
    </article>
  );
}

/* ---------------------------------------------------------------------------
   How it works — a connector line draws itself between the three steps
   ------------------------------------------------------------------------ */

const HOW = [
  {
    n: '01',
    icon: 'upload',
    tone: ['var(--accent)', 'var(--accent-soft)'],
    title: 'Upload & profile',
    desc: 'Add a file. We read the schema, infer types and surface null / mismatch counts before you touch a thing.',
  },
  {
    n: '02',
    icon: 'sliders',
    tone: ['var(--t-date)', 'var(--t-date-bg)'],
    title: 'Prep & explore',
    desc: 'Clean, cast, filter, join and summarize on the canvas and in the workspace. Every step is recorded as a recipe.',
  },
  {
    n: '03',
    icon: 'save',
    tone: ['var(--t-float)', 'var(--t-float-bg)'],
    title: 'Save & reuse',
    desc: 'Materialize the result as an immutable dataset, or save the recipe as a workflow to re-run on new data.',
  },
];

function HowItWorks() {
  const ref = useReveal();
  const [inRef, inView] = useInView(0.25);

  return (
    <section className="sec" id="how" ref={ref}>
      <div className="mk__wrap">
        <div className="sec__head reveal">
          <div className="sec__kicker">How it works</div>
          <h2 className="sec__title">Three steps, and the third is the one that compounds.</h2>
        </div>

        <div ref={inRef} style={{ position: 'relative' }}>
          {/* the connector draws itself as the section enters view */}
          <svg
            aria-hidden="true"
            width="100%"
            height="2"
            style={{ position: 'absolute', top: 38, left: 0, right: 0, overflow: 'visible', zIndex: 0 }}
          >
            <line
              x1="8%" y1="1" x2="92%" y2="1"
              stroke="var(--accent-line)" strokeWidth="2" strokeDasharray="1000"
              style={{
                strokeDashoffset: inView ? 0 : 1000,
                transition: 'stroke-dashoffset 1400ms var(--m1-ease-out)',
              }}
            />
          </svg>

          <div className="cards3" style={{ position: 'relative', zIndex: 1 }}>
            {HOW.map((s, i) => (
              <article key={s.n} className="card reveal" style={{ '--reveal-delay': `${i * 90}ms` }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="card__glyph" style={{ background: s.tone[1], color: s.tone[0] }}>
                    <Icon name={s.icon} size={18} />
                  </span>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--fg-3)' }}>{s.n}</span>
                </div>
                <h3 className="card__title">{s.title}</h3>
                <p className="card__body">{s.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
   Feature deep-dives — each anchored to a real screen
   ------------------------------------------------------------------------ */

function Features() {
  const ref = useReveal();
  return (
    <section className="sec" id="product" ref={ref}>
      <div className="mk__wrap">
        <div className="sec__head reveal">
          <div className="sec__kicker">The product</div>
          <h2 className="sec__title">Three surfaces, one recipe running through all of them.</h2>
        </div>

        <div className="feature">
          <div className="feature__text reveal">
            <span className="chip">Prep canvas</span>
            <h3 className="feature__title">Join by dragging a column onto a column.</h3>
            <p className="feature__body">
              Drop tables on the canvas, then drag a key from one onto a key in another. The larger table drives the
              join, and you get match rates and unmatched counts before you commit anything.
            </p>
            <ul className="feature__list">
              <li>▸ <span><b>Keys, type and diagnostics</b> as separate tabs — no guessing which rows fell out.</span></li>
              <li>▸ <span><b>Inner, left, right, outer</b> with the row count recomputed for each.</span></li>
              <li>▸ <span>Commit writes an <b>immutable dataset</b> and opens it in the workspace.</span></li>
            </ul>
          </div>
          <div className="reveal"><CanvasVisual /></div>
        </div>

        <div className="feature feature--flip">
          <div className="feature__text reveal">
            <span className="chip">Workspace</span>
            <h3 className="feature__title">Every step recorded. The cursor moves without destroying anything.</h3>
            <p className="feature__body">
              Click any earlier step to travel back — later steps stay put, greyed rather than deleted. Running a new
              operation from a parked cursor asks before it cuts the branch.
            </p>
            <ul className="feature__list">
              <li>▸ <span><b>Chainable</b> operations replace the table and record a step.</span></li>
              <li>▸ <span><b>Terminal</b> operations — describe, value_counts — never enter the recipe.</span></li>
              <li>▸ <span>Save the recipe as a <b>workflow</b>: steps only, no data.</span></li>
            </ul>
          </div>
          <div className="reveal"><RecipeStrip /></div>
        </div>

        <div className="feature">
          <div className="feature__text reveal">
            <span className="chip">Visualize</span>
            <h3 className="feature__title">Charts computed on the live dataframe, not a sample.</h3>
            <p className="feature__body">
              Drop a dimension on the axis and a measure on the value. Switch the aggregation and the bars recompute
              against whatever your recipe has produced so far.
            </p>
            <ul className="feature__list">
              <li>▸ <span>Bar, line, area, scatter and histogram with real binning.</span></li>
              <li>▸ <span>Colour encoding, legends, zero baseline and gridlines as explicit toggles.</span></li>
            </ul>
          </div>
          <div className="reveal"><ChartVisual /></div>
        </div>
      </div>
    </section>
  );
}

function RecipeStrip() {
  return (
    <div className="shot" style={{ padding: 20 }}>
      <RecipeVisual />
      <div
        style={{
          marginTop: 14,
          padding: '10px 12px',
          borderRadius: 8,
          border: '1px dashed var(--q-mismatch)',
          background: 'color-mix(in oklab, var(--q-mismatch) 8%, transparent)',
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--q-mismatch)', marginBottom: 2 }}>
          Cursor parked before end
        </div>
        <div style={{ fontSize: 12, color: 'var(--fg-1)', lineHeight: 1.45 }}>
          Running a new operation here will discard steps 4–5.
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Operations catalog — the whole thing, filterable
   ------------------------------------------------------------------------ */

function Operations() {
  const ref = useReveal();
  const [filter, setFilter] = useState('ALL');

  const all = useMemo(
    () => STAGES.flatMap((stage) => CATALOG[stage].map((op) => ({ op, stage }))),
    []
  );
  const shown = filter === 'ALL' ? all : all.filter((o) => o.stage === filter);
  const [countRef, countIn] = useInView(0.3);
  const total = useCountUp(all.length, { start: countIn });

  return (
    <section className="sec" id="operations" ref={ref}>
      <div className="mk__wrap">
        <div className="sec__head reveal">
          <div className="sec__kicker">Operations</div>
          <h2 className="sec__title">
            <span ref={countRef} className="mono tnum" style={{ color: 'var(--accent)' }}>{total}</span> operations,
            and every one of them is honest about what it does.
          </h2>
          <p className="sec__lede">
            Chainable operations replace the working table and record a step. Terminal operations produce a read-only
            result and are never recorded — so your recipe stays a description of what actually changed the data.
          </p>
        </div>

        <div className="ops reveal">
          <div className="ops__filters">
            {['ALL', ...STAGES].map((s) => (
              <button
                key={s}
                type="button"
                className={`ops__chip focusable${filter === s ? ' is-on' : ''}`}
                onClick={() => setFilter(s)}
                aria-pressed={filter === s}
              >
                {s.toLowerCase()}
                <span style={{ marginLeft: 8, opacity: 0.6 }}>
                  {s === 'ALL' ? all.length : CATALOG[s].length}
                </span>
              </button>
            ))}
          </div>

          <div className="ops__grid">
            {shown.map(({ op, stage }) => (
              <div key={op} className="ops__cell">
                <span className="ops__name">{op}</span>
                {isTerminal(op) ? (
                  <span className="pill pill--terminal">TERMINAL</span>
                ) : (
                  <span className="pill pill--chainable">CHAIN</span>
                )}
                <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)', width: 20, textAlign: 'right' }}>
                  {stage[0]}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
   Security / self-hosted — quiet and factual
   ------------------------------------------------------------------------ */

const FACTS = [
  ['Runs on your infrastructure', 'A static bundle and your own backend. There is no vendor tenancy and no phone-home.'],
  ['No external calls at runtime', 'Fonts, icons and charts are local. Open the network tab — it stays empty.'],
  ['Air-gap ready', 'Nothing in the build assumes internet access, including the first paint.'],
  ['Your data stays put', 'Sessions hold a dataframe in memory on your box and release it when you end them.'],
];

function Security() {
  const ref = useReveal();
  return (
    <section className="sec sec--quiet" id="security" ref={ref}>
      <div className="mk__wrap">
        <div className="sec__head reveal" style={{ marginBottom: 28 }}>
          <span className="card__glyph" style={{ background: 'var(--bg-3)', color: 'var(--fg-1)', marginBottom: 16 }}>
            <Icon name="shield" size={18} />
          </span>
          <div className="sec__kicker">Self-hosted</div>
          <h2 className="sec__title">The boring kind of secure.</h2>
        </div>
        <div className="facts reveal">
          {FACTS.map(([k, v]) => (
            <div key={k} className="fact">
              <div className="fact__k">{k}</div>
              <div className="fact__v">{v}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
   Final CTA
   ------------------------------------------------------------------------ */

function FinalCta() {
  const ref = useReveal();
  return (
    <section className="sec" ref={ref}>
      <div className="mk__wrap">
        <div className="cta reveal">
          <h2 style={{ fontSize: 'clamp(28px, 4vw, 44px)', fontWeight: 600, letterSpacing: '-0.03em', margin: '0 0 14px' }}>
            Start with the file that’s been annoying you.
          </h2>
          <p style={{ fontSize: 17, color: 'var(--fg-1)', maxWidth: '52ch', margin: '0 auto 28px', lineHeight: 1.55 }}>
            Upload it, see what’s actually in it, and save the cleanup as something you can run again.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <MagneticLink to="/signup">
              Start free trial
              <Icon name="arrowRight" size={16} />
            </MagneticLink>
            <Link to="/login" className="mkbtn mkbtn--ghost focusable">
              Sign in with trial credentials
            </Link>
          </div>
          <p style={{ marginTop: 20, fontSize: 13, color: 'var(--fg-2)' }}>
            No card, no setup — sign in as{' '}
            <code style={{ fontFamily: 'var(--mono)', fontSize: 12, background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 5, padding: '2px 7px', color: 'var(--fg-0)' }}>
              ADMIN
            </code>{' '}
            /{' '}
            <code style={{ fontFamily: 'var(--mono)', fontSize: 12, background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 5, padding: '2px 7px', color: 'var(--fg-0)' }}>
              ADMIN
            </code>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
