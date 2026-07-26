# Data Prep Studio

A self-hosted data preparation and exploration tool, plus the public landing/auth
shell that fronts it. Upload a file, see what's actually in it, clean it, join it,
and save the cleanup as a workflow you can replay on next month's export.

```bash
npm install
```
```bash
npm run dev
```

Then open <http://localhost:5173>.

**Trial credentials: `ADMIN` / `ADMIN`.** The login screen surfaces them and offers
a one-click fill. Signing in as ADMIN lands you in a fully populated workspace;
creating a new account lands you in the first-run flow with nothing but an upload
button — both paths are real.

---

## ⚠️ The authentication is a demo gate with no security value

`signIn` / `signUp` run entirely in the browser. Credentials are compared in
JavaScript, and the "session" is a `localStorage` key. Anyone can bypass it from
devtools in about four seconds.

Its only jobs are to decide which Overview variant you land on and to give the
shell a name to show. **A real deployment must replace it with server-side auth
before it goes anywhere near real data.** The swap is contained: implement
`signIn` / `signUp` / `signOut` / `getCurrentUser` in `src/api/httpAdapter.js`
and nothing else needs to change.

---

## Routes

| Route | What it is |
| --- | --- |
| `/` | Landing page — public, marketing shell |
| `/login` | Sign in (trial credentials shown inline) |
| `/signup` | Create account — starts empty, lands in first-run |
| `/app` | Overview — populated or first-run |
| `/app/prep` | Prep canvas — upload, ingest, place tables, join |
| `/app/workspace` | The core screen — grid, recipe, charts |
| `/app/library` | Datasets & workflows |
| `/foundations` | Living style guide (dev-only, unguarded) |

Everything under `/app` is guarded and redirects to `/login`, preserving the
destination.

---

## Swapping the data adapter

Every component imports `api` from `src/api/index.js` and nothing else. No
component reaches into an adapter directly.

```
src/api/
  index.js         picks the adapter from VITE_API (default "mock")
  mockAdapter.js   the default — a real dataframe engine in the browser
  httpAdapter.js   same surface, every method throws NotImplemented
  engine.js        operations, profiling, joins, terminal results
  operations.js    the catalog + parameter schemas
  parse.js         CSV / TSV / JSON parsing with type inference
  seed.js          demo data (also drives the landing page's visuals)
```

Point at a backend with:

```bash
VITE_API=http npm run dev
```

If you add a method to one adapter, add it to the other in the same commit —
that symmetry is what keeps the swap free.

### The mock adapter is not a stub

It genuinely executes the whole operation catalog against JS arrays — filter,
fillna (constant/mean/median/mode/ffill/bfill), dropna, drop_duplicates, cast
with `coerce → null` semantics, trim, replace_value, rename, drop, select, sort
with nulls-first/last, derive from an expression, group_by with aggregations,
pivot, melt, and all four join types. Column quality (valid / null / mismatched)
and the header sparklines are recomputed after every step, so the grid visibly
reacts to what you just did.

Uploads are parsed for real: drop a CSV, TSV or JSON file and you get *your*
data, with types inferred from the values and a warning for every column where
inference and reality disagree. XLSX and Parquet are binary formats the
browser-only adapter can't read — it says so plainly and offers the sample file
instead.

**Persistence.** Datasets, workflows and the signed-in user survive a reload.
Rows for user-created datasets are written to `localStorage`; seeded datasets are
regenerated deterministically from `seed.js`. Anything too large to store is
dropped on reload rather than resurrected empty, and the Library warns you before
that happens.

**Row counts.** The design mockups quote 1,284,003 rows. Holding that in a
browser tab is not honest engineering, so the demo generates a real, smaller set
(12,000 rows for `shipments_june.csv`) and reports the real number everywhere.
Every percentage, null count and chart figure you see is computed from actual
rows.

---

## The domain model

Get this right and the UI explains itself.

- **Dataset** — immutable stored data. Created only by *ingest*, *materialize*,
  or *commit join*. Never mutated. Deleting one is blocked while other datasets
  derive from it; the dialog shows the dependents rather than throwing.
- **Session** — a live in-memory dataframe with a memory cost and a health state
  (`live` / `idle` / `restoring`). Ending it frees the memory; saved datasets
  survive.
- **Recipe** — the ordered steps recorded in a session, with a **cursor**.
  Clicking an earlier step moves the cursor *non-destructively* — earlier steps
  stay, later ones grey out but are retained. Running a *new* operation from a
  parked cursor raises the "Cut branch and discard N steps?" confirm.
- **Workflow** — recipe steps persisted **with no data**, replayable on any
  compatible dataset. Recipes are not auto-saved; ending a session with unsaved
  steps warns you.
- **Operations** are **CHAINABLE** (replace the working table, append a step) or
  **TERMINAL** (read-only result, never recorded). Terminal: `preview`, `info`,
  `describe`, `value_counts`, and the chart marks.

```
CLEAN      dropna, fillna, drop_duplicates, trim, replace_value, cast
TRANSFORM  select, drop, filter, sort, rename, derive, midb, title_case,
           replace_substring, extract_date_part, to_uppercase, to_lowercase,
           string_length, concat
SUMMARIZE  group_by, pivot, melt
INSPECT    preview, info, describe, value_counts
```

The Operation drawer's form is **generated from each operation's parameter
schema** in `operations.js` — no operation has a bespoke form. Add one there with
the right field kinds (`single | multi | enum | number | text | expr | bool |
agg`) and it becomes fully usable without touching a component.

---

## The token system

`src/styles/tokens.css` is the whole product's colour/type vocabulary, ported
verbatim from `data_UI_design/Foundations.dc.html`. Dark is default; light is a
`[data-theme="light"]` override on the root element, and **every screen is
designed in both**.

The rule that makes the design work: **chrome is near-monochrome cool grey, and
colour is spent only on data semantics** — type badges, null/mismatch quality
bars, chart series. A single amber "15% nulls" bar carries weight precisely
because nothing else competes with it.

Inside the tool: 13px base, nothing is 16px; 28px controls; 4–6px radius, pills
only for tags; Inter for chrome, JetBrains Mono for every figure and column name;
nulls render as a muted `∅`; one focus ring everywhere (`.focusable`). The
marketing shell may relax type scale, spacing and radius — but it may not invent
colours.

`/foundations` renders the whole system live. If a token changes and that page
still looks right, the change was safe.

### Fonts

The stacks in `tokens.css` lead with `Inter` and `JetBrains Mono` and fall back
to system fonts, which is what the app screens in the design files do. To upgrade
to the real faces, drop the `.woff2` files into `public/fonts/` and add
`@font-face` rules at the top of `tokens.css`. **Do not link a font CDN** — this
build makes zero external network requests at runtime, which is a hard
requirement for air-gapped on-prem deployment.

---

## The motion system

`src/styles/motion.css` defines two strictly-zoned tiers. Nothing anywhere gets
an ad-hoc duration.

**Tier 1 (`--m1-*`) — marketing & auth (`src/marketing/**`), expressive.**
Ambient gradient drift, scroll reveals that fire once, ≤40px parallax, a cursor
spotlight, magnetic CTAs (≤6px of travel), count-up figures, and the hero's live
product loop. The loop pauses when it scrolls out of view and when the tab is
hidden.

**Tier 2 (`--m2-*`) — the tool (`src/app/**`), restrained.** Motion exists only
to explain a state change, never to decorate. 100ms popovers, 120ms panel
collapse, 150ms row/cell updates, 200ms chart growth. Changed cells flash accent
and fade so you can *see* what a step did, and quality bars tween their segment
widths when an operation changes the null count — the most satisfying moment in
the product, and it only lands because the numbers are real.

**Reduced motion** is handled once, in the media query in `motion.css`, plus a JS
guard in `useReducedMotion()` for the effects a stylesheet can't stop (count-ups,
spotlight, loops). `/foundations` has a toggle that exercises the same path.

Only `transform` and `opacity` are animated. Nothing large animates `width`,
`height`, `top` or `left`.

---

## Layout & responsiveness

The app is a desktop tool: every screen is a `100vh` flex column (44px command
bar → body → 26px monospace status bar), only inner panes scroll, and it holds
down to ~1280px. There is deliberately **no mobile workspace layout** — a
12-column grid with a recipe rail is not a phone experience, and pretending
otherwise would be worse than not shipping it.

The landing, login and signup pages **are** fully responsive to 375px.

---

## Accessibility

- Grid: arrow keys move the focused cell, `Shift+F10` / Menu opens the column
  menu, `Enter`/`Space` selects the column. Selected column, focused row and
  focused cell are three distinct, simultaneous visual states.
- Roles throughout: `grid`, `columnheader`, `gridcell`, `option`, `tab`,
  `menuitem`, `switch`.
- `Escape` and click-outside close every popover, menu and dialog; dialogs trap
  focus and return it to the trigger.
- `⌘K` / `Ctrl+K` opens a palette over datasets, workflows, live columns and the
  whole operation catalog. `/` focuses the Library search.
- Landing has real landmarks, one `h1`, a skip link, and `aria-hidden` on every
  decorative animation. Auth forms have labels, `autocomplete`, inline
  validation and `aria-live` errors.

---

## Where the design came from

`C:\Users\ADMIN\Downloads\data_UI_design\*.dc.html` — six design-canvas files
covering Foundations, Overview (populated and first-run), Prep Canvas, Workspace
and Library. Where this implementation and those files disagree, **the design
files win**. Their copy is deliberate — *"Flagged at ingest — nothing was
dropped"*, *"steps only, no data"*, *"non-destructive; earlier steps stay"* — and
is reused verbatim rather than paraphrased.

The landing page has no design file; it was built from the same token system, and
it renders real product components driven by the same seed data and the same
engine the app runs on, so the marketing can't drift from the product.
