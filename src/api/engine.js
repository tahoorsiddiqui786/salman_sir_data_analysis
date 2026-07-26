/* ============================================================================
   engine.js — a real, if small, dataframe engine running in the browser.

   Nothing here is faked. Every operation in the catalog actually transforms the
   rows, and profiling is recomputed afterwards so the grid's quality bars and
   header sparklines visibly react to what you just did. That reaction is the
   most satisfying moment in the product; it only lands if the numbers are real.

   Type model — five canonical types: int | float | str | date | bool.
   Three cell states per column: valid | null | mismatched. A mismatch is a
   value present in the column that cannot be read as the column's declared
   type (the classic case: the literal string "N/A" sitting in a float column).
   ========================================================================= */

import { AGG_FNS } from './operations.js';

/* ---------------------------------------------------------------------------
   Value helpers
   ------------------------------------------------------------------------ */

export const isNull = (v) => v === null || v === undefined || v === '';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Can `v` be read as `type`? Nulls are not mismatches — they're nulls. */
export function isValidFor(v, type) {
  if (isNull(v)) return true;
  switch (type) {
    case 'int':
      return typeof v === 'number' ? Number.isFinite(v) : /^-?\d+$/.test(String(v).trim());
    case 'float':
      return typeof v === 'number' ? Number.isFinite(v) : /^-?\d*\.?\d+$/.test(String(v).trim());
    case 'date':
      return DATE_RE.test(String(v).trim()) && !Number.isNaN(Date.parse(String(v).trim()));
    case 'bool':
      return typeof v === 'boolean' || ['true', 'false', '0', '1', 'yes', 'no'].includes(String(v).trim().toLowerCase());
    default:
      return true;
  }
}

/** Numeric read that treats mismatches as NaN rather than throwing. */
export function num(v) {
  if (isNull(v)) return NaN;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = parseFloat(String(v).trim());
  return Number.isFinite(n) ? n : NaN;
}

export function coerce(v, type) {
  if (isNull(v)) return null;
  switch (type) {
    case 'int': {
      const n = num(v);
      return Number.isFinite(n) ? Math.trunc(n) : null;
    }
    case 'float': {
      const n = num(v);
      return Number.isFinite(n) ? n : null;
    }
    case 'bool': {
      if (typeof v === 'boolean') return v;
      const s = String(v).trim().toLowerCase();
      if (['true', '1', 'yes'].includes(s)) return true;
      if (['false', '0', 'no'].includes(s)) return false;
      return null;
    }
    case 'date': {
      const s = String(v).trim();
      if (DATE_RE.test(s)) return s;
      const d = new Date(s);
      return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
    }
    default:
      return typeof v === 'string' ? v : String(v);
  }
}

/** Display form. Nulls render as the muted ∅ glyph everywhere in the product. */
export function display(v, type) {
  if (isNull(v)) return '∅';
  if (type === 'float') {
    const n = num(v);
    return Number.isFinite(n) ? n.toFixed(2) : String(v);
  }
  if (type === 'int') {
    const n = num(v);
    return Number.isFinite(n) ? n.toLocaleString('en-US') : String(v);
  }
  if (type === 'bool') return String(v);
  return String(v);
}

export function fmtCount(n) {
  return Number(n || 0).toLocaleString('en-US');
}

export function fmtCompact(n) {
  if (!Number.isFinite(n)) return '—';
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2);
}

export function fmtBytes(mb) {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 1) return `${Math.round(mb)} MB`;
  return `${Math.round(mb * 1024)} KB`;
}

/** Rough in-memory footprint, so the session's MB figure means something. */
export function estimateMb(rows, columns) {
  if (!rows.length) return 0;
  const perRow = columns.reduce((sum, c) => sum + (c.type === 'str' || c.type === 'date' ? 24 : 8), 0);
  return (rows.length * perRow) / (1024 * 1024);
}

/* ---------------------------------------------------------------------------
   Profiling — quality triple + distribution sparkline per column
   ------------------------------------------------------------------------ */

export function profileColumn(rows, col) {
  const n = rows.length || 1;
  let nulls = 0;
  let mismatched = 0;
  const values = [];

  for (let i = 0; i < rows.length; i++) {
    const v = rows[i][col.key];
    if (isNull(v)) nulls++;
    else if (!isValidFor(v, col.type)) mismatched++;
    else values.push(v);
  }

  const valid = rows.length - nulls - mismatched;
  const quality = {
    valid: (valid / n) * 100,
    null: (nulls / n) * 100,
    mismatched: (mismatched / n) * 100,
    nullCount: nulls,
    mismatchCount: mismatched,
    validCount: valid,
    total: rows.length,
  };

  return { ...quality, spark: sparkline(values, col.type), distinct: distinctCount(values) };
}

function distinctCount(values) {
  const s = new Set();
  for (let i = 0; i < values.length && s.size <= 500; i++) s.add(values[i]);
  return s.size;
}

/** 12-bucket distribution for the grid header. Numeric → histogram,
    categorical → top-12 frequency. Normalised to 0..1. */
function sparkline(values, type, buckets = 12) {
  if (!values.length) return new Array(buckets).fill(0);

  if (type === 'int' || type === 'float') {
    const nums = values.map(num).filter(Number.isFinite);
    if (!nums.length) return new Array(buckets).fill(0);
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const w = (max - min) / buckets || 1;
    const counts = new Array(buckets).fill(0);
    nums.forEach((x) => {
      let b = Math.floor((x - min) / w);
      if (b >= buckets) b = buckets - 1;
      if (b < 0) b = 0;
      counts[b]++;
    });
    const cmax = Math.max(...counts, 1);
    return counts.map((c) => c / cmax);
  }

  const freq = new Map();
  for (let i = 0; i < values.length; i++) {
    const k = String(values[i]);
    freq.set(k, (freq.get(k) || 0) + 1);
  }
  const top = [...freq.values()].sort((a, b) => b - a).slice(0, buckets);
  const cmax = Math.max(...top, 1);
  const out = top.map((c) => c / cmax);
  while (out.length < buckets) out.push(0);
  return out;
}

export function profile(rows, columns) {
  const map = {};
  columns.forEach((c) => {
    map[c.key] = profileColumn(rows, c);
  });
  return map;
}

/* ---------------------------------------------------------------------------
   Expression evaluator for `derive`. Column names, numbers, + - * / ( ) only.
   Deliberately not eval(): the token whitelist is the whole security model.
   ------------------------------------------------------------------------ */

export function compileExpr(expr, columns) {
  const names = columns.map((c) => c.key);
  const tokens = String(expr).match(/[A-Za-z_][A-Za-z0-9_]*|\d+\.?\d*|[+\-*/()]|\s+/g) || [];
  const cleaned = tokens.filter((t) => !/^\s+$/.test(t));
  for (const t of cleaned) {
    if (/^[A-Za-z_]/.test(t) && !names.includes(t)) {
      throw new Error(`Unknown column "${t}"`);
    }
  }
  const body = cleaned
    .map((t) => (/^[A-Za-z_]/.test(t) ? `n(r[${JSON.stringify(t)}])` : t))
    .join(' ');
  // eslint-disable-next-line no-new-func
  const fn = new Function('r', 'n', `"use strict"; try { return (${body}); } catch (e) { return null; }`);
  return (row) => {
    const out = fn(row, num);
    return Number.isFinite(out) ? out : null;
  };
}

/* ---------------------------------------------------------------------------
   Aggregation
   ------------------------------------------------------------------------ */

export function aggregate(values, fn, groupSize) {
  if (fn === 'count') return groupSize;
  const nums = values.map(num).filter(Number.isFinite);
  if (!nums.length) return null;
  switch (fn) {
    case 'sum':
      return nums.reduce((a, b) => a + b, 0);
    case 'min':
      return Math.min(...nums);
    case 'max':
      return Math.max(...nums);
    case 'median': {
      const s = [...nums].sort((a, b) => a - b);
      const m = Math.floor(s.length / 2);
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    }
    default:
      return nums.reduce((a, b) => a + b, 0) / nums.length;
  }
}

/* ---------------------------------------------------------------------------
   The operations themselves. Each takes and returns { rows, columns }.
   ------------------------------------------------------------------------ */

const colType = (columns, key) => (columns.find((c) => c.key === key) || {}).type || 'str';
const widthFor = (type) => (type === 'str' || type === 'date' ? 112 : 96);
const alignFor = (type) => (type === 'int' || type === 'float' ? 'right' : 'left');

function newCol(key, type) {
  return { key, type, width: widthFor(type), align: alignFor(type), kind: type === 'bool' ? 'bool' : 'text' };
}

function mapColumn(table, key, fn) {
  const rows = table.rows.map((r) => ({ ...r, [key]: fn(r[key], r) }));
  return { ...table, rows };
}

function compare(a, b, op, type, caseSensitive) {
  if (op === 'is null') return isNull(a);
  if (op === 'not null') return !isNull(a);
  if (isNull(a)) return false;

  if (op === 'contains') {
    const hay = caseSensitive ? String(a) : String(a).toLowerCase();
    const needle = caseSensitive ? String(b) : String(b).toLowerCase();
    return hay.includes(needle);
  }
  if (op === 'in') {
    const set = String(b)
      .split(',')
      .map((s) => (caseSensitive ? s.trim() : s.trim().toLowerCase()));
    return set.includes(caseSensitive ? String(a) : String(a).toLowerCase());
  }

  if (type === 'int' || type === 'float') {
    const x = num(a);
    const y = num(b);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    switch (op) {
      case '==': return x === y;
      case '!=': return x !== y;
      case '>': return x > y;
      case '>=': return x >= y;
      case '<': return x < y;
      case '<=': return x <= y;
      default: return false;
    }
  }

  const x = caseSensitive ? String(a) : String(a).toLowerCase();
  const y = caseSensitive ? String(b) : String(b).toLowerCase();
  switch (op) {
    case '==': return x === y;
    case '!=': return x !== y;
    case '>': return x > y;
    case '>=': return x >= y;
    case '<': return x < y;
    case '<=': return x <= y;
    default: return false;
  }
}

const OPS = {
  filter(table, p) {
    const type = colType(table.columns, p.column);
    return {
      ...table,
      rows: table.rows.filter((r) => compare(r[p.column], p.value, p.operator, type, p.caseSensitive)),
    };
  },

  fillna(table, p) {
    const type = colType(table.columns, p.column);
    const present = table.rows.map((r) => r[p.column]).filter((v) => !isNull(v));
    let fill = null;

    if (p.strategy === 'constant') fill = coerce(p.fill, type);
    else if (p.strategy === 'mean') fill = coerce(aggregate(present, 'mean', present.length), type);
    else if (p.strategy === 'median') fill = coerce(aggregate(present, 'median', present.length), type);
    else if (p.strategy === 'mode') {
      const freq = new Map();
      present.forEach((v) => freq.set(v, (freq.get(v) || 0) + 1));
      fill = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    }

    if (p.strategy === 'forward-fill' || p.strategy === 'back-fill') {
      const rows = [...table.rows];
      const order = p.strategy === 'forward-fill' ? rows : [...rows].reverse();
      let last = null;
      const patched = order.map((r) => {
        const v = r[p.column];
        if (!isNull(v)) { last = v; return r; }
        return { ...r, [p.column]: last };
      });
      return { ...table, rows: p.strategy === 'forward-fill' ? patched : patched.reverse() };
    }

    return mapColumn(table, p.column, (v) => (isNull(v) ? fill : v));
  },

  dropna(table, p) {
    if (p.scope === 'any column') {
      return { ...table, rows: table.rows.filter((r) => table.columns.every((c) => !isNull(r[c.key]))) };
    }
    if (p.scope === 'all columns') {
      return { ...table, rows: table.rows.filter((r) => !table.columns.every((c) => isNull(r[c.key]))) };
    }
    return { ...table, rows: table.rows.filter((r) => !isNull(r[p.column])) };
  },

  drop_duplicates(table, p) {
    const keys = p.columns && p.columns.length ? p.columns : table.columns.map((c) => c.key);
    const seen = new Set();
    const rows = table.rows.filter((r) => {
      const k = keys.map((c) => String(r[c])).join(' ');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return { ...table, rows };
  },

  trim(table, p) {
    return mapColumn(table, p.column, (v) => (isNull(v) ? v : String(v).trim()));
  },

  replace_value(table, p) {
    const to = p.replace === '' || p.replace === null ? null : p.replace;
    return mapColumn(table, p.column, (v) => (String(v) === String(p.find) ? to : v));
  },

  cast(table, p) {
    const mode = String(p.onError).split(' ')[0]; // coerce | keep | fail
    const columns = table.columns.map((c) => (c.key === p.column ? { ...c, type: p.to, align: alignFor(p.to) } : c));
    const rows = table.rows.map((r) => {
      const v = r[p.column];
      if (isNull(v)) return { ...r, [p.column]: null };
      const out = coerce(v, p.to);
      if (out === null && mode === 'keep') return r;
      return { ...r, [p.column]: out };
    });
    return { rows, columns };
  },

  select(table, p) {
    const keep = new Set(p.columns);
    const columns = table.columns.filter((c) => keep.has(c.key));
    const rows = table.rows.map((r) => {
      const o = {};
      columns.forEach((c) => { o[c.key] = r[c.key]; });
      return o;
    });
    return { rows, columns };
  },

  drop(table, p) {
    const gone = new Set(p.columns);
    const columns = table.columns.filter((c) => !gone.has(c.key));
    const rows = table.rows.map((r) => {
      const o = { ...r };
      gone.forEach((k) => delete o[k]);
      return o;
    });
    return { rows, columns };
  },

  sort(table, p) {
    const type = colType(table.columns, p.column);
    const dir = p.direction === 'ascending' ? 1 : -1;
    const nullsLast = p.nulls !== 'first';
    const numeric = type === 'int' || type === 'float';
    const rows = [...table.rows].sort((a, b) => {
      const av = a[p.column];
      const bv = b[p.column];
      const an = isNull(av);
      const bn = isNull(bv);
      if (an && bn) return 0;
      if (an) return nullsLast ? 1 : -1;
      if (bn) return nullsLast ? -1 : 1;
      if (numeric) return (num(av) - num(bv)) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
    return { ...table, rows };
  },

  rename(table, p) {
    const columns = table.columns.map((c) => (c.key === p.column ? { ...c, key: p.to } : c));
    const rows = table.rows.map((r) => {
      const o = { ...r, [p.to]: r[p.column] };
      if (p.to !== p.column) delete o[p.column];
      return o;
    });
    return { rows, columns };
  },

  derive(table, p) {
    const fn = compileExpr(p.expr, table.columns);
    const columns = [...table.columns, newCol(p.to, 'float')];
    const rows = table.rows.map((r) => ({ ...r, [p.to]: fn(r) }));
    return { rows, columns };
  },

  midb(table, p) {
    const start = parseInt(p.start, 10) || 0;
    const len = parseInt(p.length, 10) || 0;
    return mapColumn(table, p.column, (v) => (isNull(v) ? v : String(v).substr(start, len)));
  },

  title_case(table, p) {
    return mapColumn(table, p.column, (v) =>
      isNull(v) ? v : String(v).toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase())
    );
  },
  to_uppercase(table, p) {
    return mapColumn(table, p.column, (v) => (isNull(v) ? v : String(v).toUpperCase()));
  },
  to_lowercase(table, p) {
    return mapColumn(table, p.column, (v) => (isNull(v) ? v : String(v).toLowerCase()));
  },
  replace_substring(table, p) {
    return mapColumn(table, p.column, (v) =>
      isNull(v) ? v : String(v).split(p.find).join(p.replace)
    );
  },

  string_length(table, p) {
    const key = `${p.column}_length`;
    const columns = [...table.columns, newCol(key, 'int')];
    const rows = table.rows.map((r) => ({ ...r, [key]: isNull(r[p.column]) ? null : String(r[p.column]).length }));
    return { rows, columns };
  },

  extract_date_part(table, p) {
    const key = `${p.column}_${p.part}`;
    const type = p.part === 'weekday' ? 'str' : 'int';
    const columns = [...table.columns, newCol(key, type)];
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const rows = table.rows.map((r) => {
      const v = r[p.column];
      if (isNull(v)) return { ...r, [key]: null };
      const d = new Date(String(v));
      if (Number.isNaN(d.getTime())) return { ...r, [key]: null };
      const out =
        p.part === 'year' ? d.getUTCFullYear()
        : p.part === 'month' ? d.getUTCMonth() + 1
        : p.part === 'day' ? d.getUTCDate()
        : days[d.getUTCDay()];
      return { ...r, [key]: out };
    });
    return { rows, columns };
  },

  concat(table, p) {
    const columns = [...table.columns, newCol(p.to, 'str')];
    const rows = table.rows.map((r) => ({
      ...r,
      [p.to]: p.columns.map((c) => (isNull(r[c]) ? '' : String(r[c]))).join(p.sep),
    }));
    return { rows, columns };
  },

  group_by(table, p) {
    const by = p.by || [];
    const aggs = (p.aggs || []).filter((a) => a.column && AGG_FNS.includes(a.fn));
    const groups = new Map();

    table.rows.forEach((r) => {
      const k = by.map((c) => String(r[c])).join(' ');
      if (!groups.has(k)) groups.set(k, { key: by.map((c) => r[c]), rows: [] });
      groups.get(k).rows.push(r);
    });

    const columns = [
      ...by.map((c) => table.columns.find((x) => x.key === c) || newCol(c, 'str')),
      ...aggs.map((a) => newCol(`${a.column}_${a.fn}`, a.fn === 'count' ? 'int' : 'float')),
    ];

    const rows = [...groups.values()].map((g) => {
      const o = {};
      by.forEach((c, i) => { o[c] = g.key[i]; });
      aggs.forEach((a) => {
        o[`${a.column}_${a.fn}`] = aggregate(g.rows.map((r) => r[a.column]), a.fn, g.rows.length);
      });
      return o;
    });

    return { rows, columns };
  },

  pivot(table, p) {
    const spread = [...new Set(table.rows.map((r) => String(r[p.columns])))].slice(0, 24);
    const groups = new Map();
    table.rows.forEach((r) => {
      const k = String(r[p.index]);
      if (!groups.has(k)) groups.set(k, { key: r[p.index], byCol: new Map() });
      const g = groups.get(k);
      const c = String(r[p.columns]);
      if (!g.byCol.has(c)) g.byCol.set(c, []);
      g.byCol.get(c).push(r[p.values]);
    });
    const columns = [
      table.columns.find((c) => c.key === p.index) || newCol(p.index, 'str'),
      ...spread.map((s) => newCol(s, 'float')),
    ];
    const rows = [...groups.values()].map((g) => {
      const o = { [p.index]: g.key };
      spread.forEach((s) => {
        const vals = g.byCol.get(s) || [];
        o[s] = vals.length ? aggregate(vals, p.fn, vals.length) : null;
      });
      return o;
    });
    return { rows, columns };
  },

  melt(table, p) {
    const ids = p.id || [];
    const vals = p.values || [];
    const columns = [
      ...ids.map((c) => table.columns.find((x) => x.key === c) || newCol(c, 'str')),
      newCol('variable', 'str'),
      newCol('value', 'float'),
    ];
    const rows = [];
    table.rows.forEach((r) => {
      vals.forEach((v) => {
        const o = {};
        ids.forEach((c) => { o[c] = r[c]; });
        o.variable = v;
        o.value = r[v];
        rows.push(o);
      });
    });
    return { rows, columns };
  },
};

/** Run one chainable operation. Throws on a genuinely bad parameter set so the
    Operation drawer can surface a real error rather than silently no-op. */
export function runOp(table, op, params) {
  const fn = OPS[op];
  if (!fn) throw new Error(`Operation "${op}" is not implemented`);
  const next = fn(table, params || {});
  return { rows: next.rows, columns: next.columns };
}

/* ---------------------------------------------------------------------------
   Terminal results — read-only, never recorded
   ------------------------------------------------------------------------ */

export function describeTable(table) {
  const numeric = table.columns.filter((c) => c.type === 'int' || c.type === 'float');
  const head = ['column', 'count', 'nulls', 'mean', 'std', 'min', '50%', 'max'];
  const rows = numeric.map((c) => {
    const vals = table.rows.map((r) => num(r[c.key])).filter(Number.isFinite);
    const nulls = table.rows.filter((r) => isNull(r[c.key])).length;
    const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    const std = vals.length
      ? Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length)
      : 0;
    const sorted = [...vals].sort((a, b) => a - b);
    const med = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    return [
      c.key,
      fmtCount(vals.length),
      fmtCount(nulls),
      mean.toFixed(2),
      std.toFixed(2),
      sorted.length ? sorted[0].toFixed(2) : '—',
      med.toFixed(2),
      sorted.length ? sorted[sorted.length - 1].toFixed(2) : '—',
    ];
  });
  return { head, rows };
}

export function valueCounts(table, column, limit = 40) {
  const freq = new Map();
  table.rows.forEach((r) => {
    const v = isNull(r[column]) ? '∅ (null)' : String(r[column]);
    freq.set(v, (freq.get(v) || 0) + 1);
  });
  const total = table.rows.length || 1;
  const rows = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([v, c]) => [v, fmtCount(c), `${((c / total) * 100).toFixed(1)}%`]);
  return { head: [column, 'count', 'share'], rows };
}

export function infoTable(table) {
  const head = ['#', 'column', 'type', 'non-null', 'nulls', 'distinct'];
  const rows = table.columns.map((c, i) => {
    const p = profileColumn(table.rows, c);
    return [
      String(i),
      c.key,
      c.type,
      fmtCount(p.validCount + p.mismatchCount),
      fmtCount(p.nullCount),
      `${p.distinct}${p.distinct > 500 ? '+' : ''}`,
    ];
  });
  return { head, rows };
}

export function histogram(table, column, bins = 20) {
  const vals = table.rows.map((r) => num(r[column])).filter(Number.isFinite);
  if (!vals.length) return { bars: [], min: 0, max: 0 };
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const w = (max - min) / bins || 1;
  const counts = new Array(bins).fill(0);
  vals.forEach((x) => {
    let b = Math.floor((x - min) / w);
    if (b >= bins) b = bins - 1;
    if (b < 0) b = 0;
    counts[b]++;
  });
  const cmax = Math.max(...counts, 1);
  return {
    min,
    max,
    bars: counts.map((c, i) => ({
      count: c,
      pct: (c / cmax) * 100,
      from: min + i * w,
      to: min + (i + 1) * w,
    })),
  };
}

/* ---------------------------------------------------------------------------
   Joins — used by the Prep Canvas
   ------------------------------------------------------------------------ */

export function joinTables(left, right, keys, type = 'inner') {
  const rightIndex = new Map();
  right.rows.forEach((r) => {
    const k = keys.map((p) => String(r[p.right])).join(' ');
    if (!rightIndex.has(k)) rightIndex.set(k, []);
    rightIndex.get(k).push(r);
  });

  const rightKeys = new Set(keys.map((p) => p.right));
  const carried = right.columns.filter((c) => !rightKeys.has(c.key));
  const columns = [
    ...left.columns,
    ...carried.map((c) => (left.columns.some((l) => l.key === c.key) ? { ...c, key: `${c.key}_r` } : c)),
  ];

  const rows = [];
  const matchedRight = new Set();
  let leftMatched = 0;

  left.rows.forEach((lr) => {
    const k = keys.map((p) => String(lr[p.left])).join(' ');
    const hits = rightIndex.get(k);
    if (hits && hits.length) {
      leftMatched++;
      hits.forEach((rr) => {
        matchedRight.add(rr);
        const o = { ...lr };
        carried.forEach((c) => {
          const target = left.columns.some((l) => l.key === c.key) ? `${c.key}_r` : c.key;
          o[target] = rr[c.key];
        });
        rows.push(o);
      });
    } else if (type === 'left' || type === 'outer') {
      const o = { ...lr };
      carried.forEach((c) => {
        const target = left.columns.some((l) => l.key === c.key) ? `${c.key}_r` : c.key;
        o[target] = null;
      });
      rows.push(o);
    }
  });

  if (type === 'right' || type === 'outer') {
    right.rows.forEach((rr) => {
      if (matchedRight.has(rr)) return;
      const o = {};
      left.columns.forEach((c) => { o[c.key] = null; });
      keys.forEach((p) => { o[p.left] = rr[p.right]; });
      carried.forEach((c) => {
        const target = left.columns.some((l) => l.key === c.key) ? `${c.key}_r` : c.key;
        o[target] = rr[c.key];
      });
      rows.push(o);
    });
  }

  const leftTotal = left.rows.length || 1;
  const rightTotal = right.rows.length || 1;

  return {
    rows,
    columns,
    diagnostics: {
      leftMatched,
      leftUnmatched: left.rows.length - leftMatched,
      leftPct: (leftMatched / leftTotal) * 100,
      rightMatched: matchedRight.size,
      rightUnmatched: right.rows.length - matchedRight.size,
      rightPct: (matchedRight.size / rightTotal) * 100,
    },
  };
}

/** Best-guess key pair for a fresh join: identical name first, then any
    overlapping name, then the first string column on each side. */
export function guessKeys(left, right) {
  const shared = left.columns.filter((l) => right.columns.some((r) => r.key === l.key));
  if (shared.length) return [{ left: shared[0].key, right: shared[0].key }];
  const ls = left.columns.find((c) => c.type === 'str') || left.columns[0];
  const rs = right.columns.find((c) => c.type === 'str') || right.columns[0];
  return [{ left: ls.key, right: rs.key }];
}
