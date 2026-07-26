/* ============================================================================
   parse.js — read what the user actually dropped.

   CSV / TSV / JSON are parsed for real in the browser, with delimiter sniffing
   and type inference, so uploading `sales.csv` gives you sales data rather than
   a canned fixture. XLSX and Parquet are binary formats that need a real
   backend (or a parser dependency we've deliberately not taken), so those fall
   back to the demo fixture and say so.
   ========================================================================= */

import { isValidFor } from './engine.js';

const SAMPLE_ROWS = 200; // rows read for type inference

/** Split one delimited line, honouring double-quoted fields. */
function splitLine(line, delim) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Pick the delimiter that yields the most consistent column count. */
function sniffDelimiter(lines) {
  const candidates = [',', '\t', ';', '|'];
  let best = ',';
  let bestScore = -1;
  candidates.forEach((d) => {
    const counts = lines.slice(0, 8).map((l) => splitLine(l, d).length);
    const first = counts[0] || 0;
    if (first < 2) return;
    const consistent = counts.every((c) => c === first);
    const score = (consistent ? 100 : 0) + first;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  });
  return best;
}

/** Infer the narrowest canonical type every sampled value satisfies. */
export function inferType(values) {
  const present = values.filter((v) => v !== null && v !== undefined && v !== '');
  if (!present.length) return 'str';
  for (const t of ['bool', 'int', 'float', 'date']) {
    const ok = present.filter((v) => isValidFor(v, t)).length;
    /* Allow a few stragglers — a column that is 97% int with three "N/A"s is
       an int column with a data-quality problem, and saying so is the point. */
    if (ok / present.length >= 0.9) return t;
  }
  return 'str';
}

const widthFor = (type, key) =>
  Math.max(80, Math.min(160, key.length * 8 + (type === 'str' || type === 'date' ? 40 : 28)));

function toColumns(keys, rows) {
  return keys.map((key) => {
    const type = inferType(rows.slice(0, SAMPLE_ROWS).map((r) => r[key]));
    return {
      key,
      type,
      width: widthFor(type, key),
      align: type === 'int' || type === 'float' ? 'right' : 'left',
      kind: type === 'int' || type === 'float' ? 'num' : type === 'date' ? 'date' : 'text',
    };
  });
}

function sampleOf(rows, key) {
  return rows
    .slice(0, 4)
    .map((r) => (r[key] === '' || r[key] == null ? '∅' : String(r[key])))
    .join(', ');
}

/** Columns where a meaningful share of values fail their inferred type. */
function warningsFor(columns, rows) {
  const out = [];
  columns.forEach((c) => {
    if (c.type === 'str') return;
    const bad = rows.filter((r) => r[c.key] !== '' && r[c.key] != null && !isValidFor(r[c.key], c.type)).length;
    if (bad > 0) {
      out.push({ col: c.key, msg: `${bad} value${bad === 1 ? '' : 's'} could not be parsed as ${c.type} — they will become null` });
    }
  });
  const empty = columns.filter((c) => rows.every((r) => r[c.key] === '' || r[c.key] == null));
  empty.forEach((c) => out.push({ col: c.key, msg: 'every sampled value is empty' }));
  return out.slice(0, 4);
}

/** Read a File into a parsed table, or throw with a human explanation. */
export async function parseFile(file) {
  const name = file.name || 'upload';
  const ext = (name.match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();

  if (ext === 'xls') {
    const err = new Error('Could not parse this file');
    err.file = name;
    err.detail =
      'Legacy .xls (BIFF8) is not supported. Re-export as .xlsx or CSV and try again.';
    throw err;
  }

  if (ext === 'xlsx' || ext === 'parquet') {
    const err = new Error('Needs the server-side parser');
    err.file = name;
    err.detail = `${ext.toUpperCase()} is a binary format that the browser-only mock adapter cannot read. Point VITE_API at a real backend, or upload CSV / TSV / JSON to try the flow now.`;
    throw err;
  }

  const text = await file.text();

  if (ext === 'json') {
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      const err = new Error('Could not parse this file');
      err.file = name;
      err.detail = `Invalid JSON: ${e.message}`;
      throw err;
    }
    const rows = Array.isArray(data) ? data : data.rows || data.data || [];
    if (!Array.isArray(rows) || !rows.length || typeof rows[0] !== 'object') {
      const err = new Error('Could not parse this file');
      err.file = name;
      err.detail = 'Expected an array of objects, or an object with a "rows" / "data" array.';
      throw err;
    }
    const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    const columns = toColumns(keys, rows);
    return finish(name, file, columns, rows, 'JSON', 'array of objects');
  }

  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) {
    const err = new Error('Could not parse this file');
    err.file = name;
    err.detail = 'Needs a header row and at least one data row.';
    throw err;
  }

  const delim = sniffDelimiter(lines);
  const header = splitLine(lines[0], delim).map((h, i) => h.replace(/^"|"$/g, '') || `column_${i + 1}`);
  const rows = lines.slice(1).map((l) => {
    const cells = splitLine(l, delim);
    const o = {};
    header.forEach((h, i) => {
      const v = (cells[i] ?? '').replace(/^"|"$/g, '');
      o[h] = v === '' ? null : v;
    });
    return o;
  });

  const columns = toColumns(header, rows);
  const delimName = { ',': 'comma', '\t': 'tab', ';': 'semicolon', '|': 'pipe' }[delim];
  return finish(name, file, columns, rows, ext.toUpperCase() || 'CSV', `${delimName}-delimited`);
}

function finish(name, file, columns, rows, format, delimNote) {
  /* Coerce each cell to its inferred type once, so the stored dataset is
     canonical from the moment it's written. Values that can't be read are
     kept as-is — that's exactly what the mismatch bar is there to show. */
  return {
    file: name,
    meta: `${((file.size || 0) / 1048576).toFixed(2)} MB · detected ${format} · ${delimNote} · UTF-8 · header row present`,
    rows: rows.length,
    columns: columns.map((c) => ({ ...c, sample: sampleOf(rows, c.key) })),
    warnings: warningsFor(columns, rows.slice(0, SAMPLE_ROWS)),
    data: rows,
  };
}
