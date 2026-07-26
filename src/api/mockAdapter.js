/* ============================================================================
   mockAdapter.js — the default adapter.

   Holds datasets immutably, opens sessions over them, executes the operation
   catalog for real, records a recipe with a non-destructive cursor, and
   persists everything that should survive a reload to localStorage.

   Seeded datasets are regenerated deterministically from seed.js builders, so
   a reload is cheap and the store stays small. Rows for datasets the user
   creates — uploads, joins, materializations — are written to localStorage so
   they survive a reload; anything too large to store is dropped on reload
   rather than resurrected empty, and says so before that happens.
   ========================================================================= */

import {
  SEED_DATASETS,
  SEED_WORKFLOWS,
  INGEST_FIXTURE,
  makeOrders,
} from './seed.js';
import { parseFile } from './parse.js';
import {
  runOp,
  profile,
  estimateMb,
  coerce,
  isValidFor,
  describeTable,
  valueCounts,
  infoTable,
  histogram,
  joinTables,
  guessKeys,
} from './engine.js';
import { describeStep, isTerminal } from './operations.js';

const STORE_KEY = 'dps.store.v1';
const AUTH_KEY = 'dps.auth.v1';

/* The trial account. This is a CLIENT-SIDE DEMO GATE and carries no security
   value whatsoever — see README. A real deployment replaces this wholesale. */
const TRIAL = { username: 'ADMIN', password: 'ADMIN', name: 'Admin', seeded: true };

const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));

/* ---------------------------------------------------------------------------
   Persistence
   ------------------------------------------------------------------------ */

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* corrupt store — fall through to a fresh one */
  }
  return null;
}

function blankStore() {
  return {
    datasets: SEED_DATASETS.map(({ builder, ...meta }) => ({ ...meta, seeded: true })),
    workflows: SEED_WORKFLOWS.map((w) => ({ ...w, seeded: true })),
    charts: [],
  };
}

const store = loadStore() || blankStore();
/* Rows live in memory, keyed by dataset id. Seeded datasets are regenerated
   deterministically; user-created ones are written to localStorage so uploads,
   joins and materializations survive a reload. */
const rowCache = new Map();
const sessions = new Map();

const ROWS_KEY = (id) => `dps.rows.${id}`;
/* Beyond this, writing rows would blow the localStorage quota. We record that
   fact on the dataset rather than resurrecting it empty after a reload. */
const MAX_PERSISTED_ROWS = 40000;

function persist() {
  try {
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({ datasets: store.datasets, workflows: store.workflows, charts: store.charts })
    );
  } catch {
    /* quota — the app still works, it just won't survive a reload */
  }
}

/** Write a user-created dataset's rows. Returns whether they'll survive. */
function persistRows(id, rows) {
  if (rows.length > MAX_PERSISTED_ROWS) return false;
  try {
    localStorage.setItem(ROWS_KEY(id), JSON.stringify(rows));
    return true;
  } catch {
    try {
      localStorage.removeItem(ROWS_KEY(id));
    } catch {
      /* ignore */
    }
    return false;
  }
}

function loadRows(id) {
  try {
    const raw = localStorage.getItem(ROWS_KEY(id));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function forgetRows(id) {
  rowCache.delete(id);
  try {
    localStorage.removeItem(ROWS_KEY(id));
  } catch {
    /* ignore */
  }
}

/**
 * Ownership. The seeded library belongs to the ADMIN trial account; anything a
 * user creates belongs to them. A freshly created account therefore starts
 * genuinely empty, which is what puts Overview into its first-run state.
 */
function currentUser() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
const me = () => currentUser()?.username || null;
const visible = (item) => (item.seeded ? !!currentUser()?.seeded : item.owner === me());

function rowsFor(datasetId) {
  if (rowCache.has(datasetId)) return rowCache.get(datasetId);
  const seed = SEED_DATASETS.find((d) => d.id === datasetId);
  let rows;
  if (seed) rows = seed.builder();
  else {
    const ds = store.datasets.find((d) => d.id === datasetId);
    rows = loadRows(datasetId) || (ds?.generator === 'orders' ? makeOrders(ds.rowCount) : []);
  }
  rowCache.set(datasetId, rows);
  return rows;
}

/* Drop any user dataset whose rows didn't survive — listing a dataset you
   can't open is worse than not listing it. */
(function pruneOrphans() {
  const before = store.datasets.length;
  store.datasets = store.datasets.filter(
    (d) => d.seeded || d.generator === 'orders' || localStorage.getItem(ROWS_KEY(d.id)) !== null
  );
  if (store.datasets.length !== before) persist();
})();

function datasetMeta(d) {
  const rows = rowCache.get(d.id);
  const rowCount = rows ? rows.length : d.rowCount ?? null;
  return {
    ...d,
    rowCount,
    colCount: d.columns.length,
    sizeMb: rowCount != null ? estimateMb({ length: rowCount }, d.columns) : d.sizeMb ?? 0,
  };
}

/** Cheap row-count/size without materialising rows unless we must. */
function hydrateCounts(d) {
  if (d.rowCount == null) {
    const rows = rowsFor(d.id);
    d.rowCount = rows.length;
    d.sizeMb = estimateMb(rows, d.columns);
  }
  return d;
}

/* ---------------------------------------------------------------------------
   Sessions
   ------------------------------------------------------------------------ */

function snapshot(s) {
  const table = s.frames[s.cursor + 1];
  return {
    sessionId: s.id,
    datasetId: s.datasetId,
    datasetName: s.datasetName,
    columns: table.columns,
    rows: table.rows,
    rowCount: table.rows.length,
    colCount: table.columns.length,
    profiles: profile(table.rows, table.columns),
    memoryMb: estimateMb(table.rows, table.columns),
    steps: s.steps,
    cursor: s.cursor,
    health: s.health,
    dirty: s.dirty,
    startedAt: s.startedAt,
  };
}

/** Rebuild every frame from the frozen original. This is exactly what session
    restore does on the server, so replay and restore share one code path. */
function rebuild(s) {
  const frames = [s.original];
  let cur = s.original;
  s.steps.forEach((st) => {
    cur = runOp(cur, st.op, st.params);
    frames.push(cur);
  });
  s.frames = frames;
}

/* ---------------------------------------------------------------------------
   Adapter
   ------------------------------------------------------------------------ */

export const mockAdapter = {
  name: 'mock',

  /* ---- auth (demo gate only) ------------------------------------------ */

  async getCurrentUser() {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async signIn(username, password) {
    await wait(420);
    const u = String(username || '').trim();
    if (!u) throw new Error('Enter a username.');
    if (u.toLowerCase() === TRIAL.username.toLowerCase()) {
      if (password !== TRIAL.password) throw new Error('That password does not match the trial account.');
      const user = { username: 'ADMIN', name: 'Admin', seeded: true };
      localStorage.setItem(AUTH_KEY, JSON.stringify(user));
      return user;
    }
    const accounts = JSON.parse(localStorage.getItem('dps.accounts.v1') || '[]');
    const found = accounts.find((a) => a.username.toLowerCase() === u.toLowerCase());
    if (!found) throw new Error('No account with that username. Try the trial credentials below.');
    if (found.password !== password) throw new Error('Incorrect password.');
    const user = { username: found.username, name: found.name, email: found.email, seeded: false };
    localStorage.setItem(AUTH_KEY, JSON.stringify(user));
    return user;
  },

  async signUp({ name, email, username, password }) {
    await wait(520);
    const accounts = JSON.parse(localStorage.getItem('dps.accounts.v1') || '[]');
    if (accounts.some((a) => a.username.toLowerCase() === String(username).toLowerCase())) {
      throw new Error('That username is already taken.');
    }
    const account = { name, email, username, password };
    accounts.push(account);
    localStorage.setItem('dps.accounts.v1', JSON.stringify(accounts));
    /* A fresh account starts empty — that's what puts Overview into its
       first-run state rather than the populated one. */
    const user = { username, name, email, seeded: false };
    localStorage.setItem(AUTH_KEY, JSON.stringify(user));
    return user;
  },

  async signOut() {
    localStorage.removeItem(AUTH_KEY);
    sessions.clear();
  },

  /* ---- datasets -------------------------------------------------------- */

  async listDatasets() {
    return store.datasets.filter(visible).map((d) => datasetMeta(hydrateCounts(d)));
  },

  async getDataset(id) {
    const d = store.datasets.find((x) => x.id === id);
    if (!d) throw new Error('Dataset not found');
    return datasetMeta(hydrateCounts(d));
  },

  async getDatasetPreview(id, limit = 12) {
    const d = await this.getDataset(id);
    return { ...d, rows: rowsFor(id).slice(0, limit) };
  },

  async renameDataset(id, name) {
    const d = store.datasets.find((x) => x.id === id);
    d.name = name;
    persist();
    return datasetMeta(d);
  },

  /** Deleting is dependency-aware: a dataset that others derive from cannot
      go until they do. The UI shows the dependents rather than a bare error. */
  async deleteDataset(id) {
    const target = store.datasets.find((x) => x.id === id);
    const dependents = store.datasets.filter((d) => (d.derivedFromIds || []).includes(id));
    if (dependents.length) {
      const err = new Error('BLOCKED');
      err.code = 'HAS_DEPENDENTS';
      err.dependents = dependents.map((d) => d.name);
      throw err;
    }
    store.datasets = store.datasets.filter((x) => x.id !== id);
    forgetRows(id);
    persist();
    return { deleted: target.name };
  },

  async duplicateDataset(id) {
    const src = store.datasets.find((x) => x.id === id);
    const copy = {
      ...src,
      id: uid('ds'),
      name: `${src.name}_copy`,
      seeded: false,
      created: todayLabel(),
      derivedFrom: `duplicate of ${src.name}`,
      derivedFromIds: [id],
    };
    store.datasets.push(copy);
    rowCache.set(copy.id, [...rowsFor(id)]);
    persist();
    return datasetMeta(hydrateCounts(copy));
  },

  /* ---- ingest ---------------------------------------------------------- */

  /**
   * Phase 1: read the file and infer a schema. CSV / TSV / JSON are parsed for
   * real; `demo` requests the built-in fixture so the flow is walkable without
   * a file to hand.
   */
  async sniffFile(file) {
    await wait(400);
    if (!file || file.demo) {
      return { ...INGEST_FIXTURE, data: null };
    }
    return parseFile(file);
  },

  /** Phase 2: commit. Freezes the parsed table as a new immutable dataset. */
  async ingestFile(detected) {
    await wait(1200);
    const id = uid('ds');
    const columns = detected.columns.map(({ sample, ...c }) => c);
    /* Canonicalise every cell to its confirmed type as it is written. Values
       that cannot be read are kept verbatim — the mismatch bar exists to show
       them, not to hide them. */
    const raw = detected.data || makeOrders(detected.rows);
    const rows = detected.data
      ? raw.map((r) => {
          const o = {};
          columns.forEach((c) => {
            const v = r[c.key];
            o[c.key] = v === '' || v == null ? null : isValidFor(v, c.type) ? coerce(v, c.type) : v;
          });
          return o;
        })
      : raw;

    const ds = {
      id,
      name: detected.file,
      glyph: '●',
      tone: 'accent',
      source: `${extOf(detected.file)} upload`,
      sourceKind: 'upload',
      created: todayLabel(),
      derivedFrom: '',
      encoding: 'UTF-8',
      columns,
      generator: detected.data ? null : 'orders',
      rowCount: rows.length,
      seeded: false,
      owner: me(),
    };
    store.datasets.unshift(ds);
    rowCache.set(id, rows);
    ds.ephemeral = !persistRows(id, rows);
    hydrateCounts(ds);
    persist();
    return datasetMeta(ds);
  },

  /* ---- sessions -------------------------------------------------------- */

  async createSession(datasetId) {
    const ds = store.datasets.find((d) => d.id === datasetId);
    if (!ds) throw new Error('Dataset not found');
    const rows = rowsFor(datasetId);
    const original = { rows, columns: ds.columns };
    const s = {
      id: uid('ses'),
      datasetId,
      datasetName: ds.name,
      original,
      frames: [original],
      steps: [],
      cursor: -1,
      health: 'live',
      dirty: false,
      startedAt: Date.now(),
    };
    sessions.set(s.id, s);
    return snapshot(s);
  },

  async getSession(sessionId) {
    const s = sessions.get(sessionId);
    if (!s) throw new Error('Session not found');
    const snap = snapshot(s);
    return {
      status: s.health,
      rowCount: snap.rowCount,
      colCount: snap.colCount,
      memoryMb: snap.memoryMb,
      stepCount: s.steps.length,
      startedAt: s.startedAt,
      ttl: '30 min idle',
      dataset: s.datasetName,
    };
  },

  async readSession(sessionId) {
    const s = sessions.get(sessionId);
    if (!s) throw new Error('Session not found');
    return snapshot(s);
  },

  async endSession(sessionId) {
    sessions.delete(sessionId);
    return { ok: true };
  },

  /** Replay the recorded steps against the frozen original. */
  async restoreSession(sessionId) {
    const s = sessions.get(sessionId);
    if (!s) throw new Error('Session not found');
    s.health = 'restoring';
    await wait(900);
    rebuild(s);
    s.health = 'live';
    return snapshot(s);
  },

  /* ---- operations ------------------------------------------------------ */

  async runOperation(sessionId, { op, params }) {
    const s = sessions.get(sessionId);
    if (!s) throw new Error('Session not found');
    const table = s.frames[s.cursor + 1];

    /* Terminal ops never touch the working table and are never recorded. */
    if (isTerminal(op)) {
      const result =
        op === 'describe' ? describeTable(table)
        : op === 'info' ? infoTable(table)
        : op === 'value_counts' ? valueCounts(table, params?.column || table.columns[0].key)
        : op === 'histogram' ? histogram(table, params?.column, params?.bins || 20)
        : { head: table.columns.map((c) => c.key), rows: table.rows.slice(0, 50).map((r) => table.columns.map((c) => r[c.key])) };
      return { recorded: false, terminal: true, result, snapshot: snapshot(s) };
    }

    /* Chainable while the cursor is parked → the caller must have already
       confirmed the branch cut. Truncate, then append. */
    if (s.cursor < s.steps.length - 1) {
      s.steps = s.steps.slice(0, s.cursor + 1);
      s.frames = s.frames.slice(0, s.cursor + 2);
    }

    const next = runOp(table, op, params);
    s.steps.push({ op, params, detail: describeStep(op, params), at: Date.now() });
    s.frames.push(next);
    s.cursor = s.steps.length - 1;
    s.dirty = true;

    return { recorded: true, terminal: false, snapshot: snapshot(s) };
  },

  /** Non-destructive time travel — earlier steps stay, later ones are kept. */
  async setCursor(sessionId, index) {
    const s = sessions.get(sessionId);
    s.cursor = Math.max(-1, Math.min(index, s.steps.length - 1));
    return snapshot(s);
  },

  async truncateFrom(sessionId, index) {
    const s = sessions.get(sessionId);
    s.steps = s.steps.slice(0, index + 1);
    s.frames = s.frames.slice(0, index + 2);
    s.cursor = s.steps.length - 1;
    return snapshot(s);
  },

  async terminalResult(sessionId, kind, params = {}) {
    return this.runOperation(sessionId, { op: kind, params });
  },

  /* ---- materialize & workflows ----------------------------------------- */

  async materialize(sessionId, name) {
    const s = sessions.get(sessionId);
    const table = s.frames[s.cursor + 1];
    const id = uid('ds');
    const ds = {
      id,
      name,
      glyph: '▤',
      tone: 'float',
      source: 'materialized',
      sourceKind: 'mat',
      created: todayLabel(),
      derivedFrom: `materialized from ${s.datasetName}`,
      derivedFromIds: [s.datasetId],
      encoding: 'UTF-8',
      columns: table.columns,
      seeded: false,
      owner: me(),
    };
    store.datasets.unshift(ds);
    rowCache.set(id, table.rows);
    ds.ephemeral = !persistRows(id, table.rows);
    hydrateCounts(ds);
    persist();
    return datasetMeta(ds);
  },

  async listWorkflows() {
    return store.workflows.filter(visible).map((w) => ({
      ...w,
      stepCount: w.steps.length,
      pipeline: w.steps.map((s) => s.op).join(' → '),
    }));
  },

  async saveWorkflow(sessionId, name) {
    const s = sessions.get(sessionId);
    const wf = {
      id: uid('wf'),
      name,
      created: todayLabel(),
      runs: 0,
      lastRun: '—',
      seeded: false,
      owner: me(),
      steps: s.steps.map((st) => ({ op: st.op, params: st.params, detail: st.detail })),
    };
    store.workflows.unshift(wf);
    s.dirty = false;
    persist();
    return { ...wf, stepCount: wf.steps.length };
  },

  async renameWorkflow(id, name) {
    const w = store.workflows.find((x) => x.id === id);
    w.name = name;
    persist();
    return w;
  },

  async deleteWorkflow(id) {
    const w = store.workflows.find((x) => x.id === id);
    store.workflows = store.workflows.filter((x) => x.id !== id);
    persist();
    return { deleted: w.name };
  },

  /** Open a session on `datasetId` and replay a saved workflow into it. */
  async replayWorkflow(workflowId, datasetId) {
    const wf = store.workflows.find((w) => w.id === workflowId);
    const snap = await this.createSession(datasetId);
    const s = sessions.get(snap.sessionId);
    const skipped = [];
    wf.steps.forEach((st) => {
      try {
        const cur = s.frames[s.frames.length - 1];
        const next = runOp(cur, st.op, st.params);
        s.steps.push({ ...st, at: Date.now() });
        s.frames.push(next);
      } catch (e) {
        skipped.push(`${st.op} — ${e.message}`);
      }
    });
    s.cursor = s.steps.length - 1;
    s.dirty = true;
    wf.runs += 1;
    wf.lastRun = todayLabel();
    persist();
    return { snapshot: snapshot(s), skipped };
  },

  /* ---- canvas / joins --------------------------------------------------- */

  async guessJoinKeys(leftId, rightId) {
    const l = { columns: (await this.getDataset(leftId)).columns };
    const r = { columns: (await this.getDataset(rightId)).columns };
    return guessKeys(l, r);
  },

  async previewJoin({ leftId, rightId, keys, type = 'inner', limit = 8 }) {
    const ld = await this.getDataset(leftId);
    const rd = await this.getDataset(rightId);
    const left = { rows: rowsFor(leftId), columns: ld.columns };
    const right = { rows: rowsFor(rightId), columns: rd.columns };
    const out = joinTables(left, right, keys, type);
    return {
      columns: out.columns,
      rows: out.rows.slice(0, limit),
      rowCount: out.rows.length,
      colCount: out.columns.length,
      diagnostics: out.diagnostics,
      leftName: ld.name,
      rightName: rd.name,
      leftRows: left.rows.length,
      rightRows: right.rows.length,
    };
  },

  async commitJoin({ leftId, rightId, keys, type = 'inner', name }) {
    const ld = await this.getDataset(leftId);
    const rd = await this.getDataset(rightId);
    const left = { rows: rowsFor(leftId), columns: ld.columns };
    const right = { rows: rowsFor(rightId), columns: rd.columns };
    const out = joinTables(left, right, keys, type);
    const id = uid('ds');
    const ds = {
      id,
      name: name || `${stripExt(ld.name)} ⋈ ${stripExt(rd.name)}`,
      glyph: '⋈',
      tone: 'float',
      source: 'join',
      sourceKind: 'join',
      created: todayLabel(),
      derivedFrom: `derived — ${type} join(${stripExt(ld.name)}, ${stripExt(rd.name)})`,
      derivedFromIds: [leftId, rightId],
      encoding: 'UTF-8',
      columns: out.columns,
      seeded: false,
      owner: me(),
    };
    store.datasets.unshift(ds);
    rowCache.set(id, out.rows);
    ds.ephemeral = !persistRows(id, out.rows);
    hydrateCounts(ds);
    persist();
    return datasetMeta(ds);
  },

  /* ---- charts ---------------------------------------------------------- */

  async saveChart(spec) {
    store.charts.unshift({ id: uid('ch'), owner: me(), ...spec, created: todayLabel() });
    persist();
    return { ok: true };
  },

  /* ---- overview aggregates --------------------------------------------- */

  async getOverview() {
    const datasets = await this.listDatasets();
    const workflows = await this.listWorkflows();
    const totalMb = datasets.reduce((a, d) => a + (d.sizeMb || 0), 0);

    /* "Needs attention" is computed, not hardcoded: profile each upload and
       surface the columns that would actually cost you on the next run. */
    const attention = [];
    datasets.slice(0, 3).forEach((d) => {
      const rows = rowsFor(d.id);
      const p = profile(rows, d.columns);
      d.columns.forEach((c) => {
        const q = p[c.key];
        if (q.null >= 10) {
          attention.push({ name: c.key, desc: `in ${d.name}`, chip: `${q.null.toFixed(0)}% null`, tone: 'null', datasetId: d.id });
        }
        if (q.mismatched >= 1) {
          attention.push({ name: c.key, desc: 'values failed type cast', chip: `${q.mismatched.toFixed(0)}% mismatch`, tone: 'mismatch', datasetId: d.id });
        }
      });
    });
    workflows
      .filter((w) => w.runs === 0)
      .forEach((w) => attention.push({ name: w.name, desc: 'saved workflow', chip: 'never run', tone: 'muted' }));

    const bySource = ['upload', 'join', 'mat'].map((k) => ({
      kind: k,
      label: k === 'upload' ? 'Uploaded' : k === 'join' ? 'Joined' : 'Materialized',
      count: datasets.filter((d) => d.sourceKind === k).length,
    }));

    const opCounts = new Map();
    workflows.forEach((w) => w.steps.forEach((s) => opCounts.set(s.op, (opCounts.get(s.op) || 0) + (w.runs || 1))));
    const topOps = [...opCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, count]) => ({ name, count }));

    return {
      datasets,
      workflows,
      totalMb,
      attention: attention.slice(0, 5),
      bySource,
      topOps,
      lastEdited: datasets[0]?.created || '—',
    };
  },
};

/* ---------------------------------------------------------------------------
   small helpers
   ------------------------------------------------------------------------ */

function extOf(name = '') {
  const m = String(name).match(/\.([a-z0-9]+)$/i);
  return m ? m[1].toUpperCase() : 'CSV';
}
function stripExt(name = '') {
  return String(name).replace(/\.[a-z0-9]+$/i, '');
}
function todayLabel() {
  return new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
}

export { TRIAL };
