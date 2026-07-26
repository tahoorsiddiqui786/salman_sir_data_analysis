/* ============================================================================
   operations.js — the operation catalog and its parameter schemas.

   Two kinds, and the distinction runs through the entire UI:

     CHAINABLE  replaces the working table and appends a recipe step
     TERMINAL   produces a read-only result and is NEVER recorded

   The Operation drawer's form is generated from `fields` below — no operation
   gets a bespoke form. Field kinds: single | multi | enum | number | text |
   expr | bool | agg.
   ========================================================================= */

export const STAGES = ['CLEAN', 'TRANSFORM', 'SUMMARIZE', 'INSPECT'];

export const CATALOG = {
  CLEAN: ['dropna', 'fillna', 'drop_duplicates', 'trim', 'replace_value', 'cast'],
  TRANSFORM: [
    'select',
    'drop',
    'filter',
    'sort',
    'rename',
    'derive',
    'midb',
    'title_case',
    'replace_substring',
    'extract_date_part',
    'to_uppercase',
    'to_lowercase',
    'string_length',
    'concat',
  ],
  SUMMARIZE: ['group_by', 'pivot', 'melt'],
  INSPECT: ['preview', 'info', 'describe', 'value_counts'],
};

export const TERMINAL_OPS = new Set([
  'preview',
  'info',
  'describe',
  'value_counts',
  'bar',
  'line',
  'histogram',
  'scatter',
]);

export const isTerminal = (op) => TERMINAL_OPS.has(op);

export function stageOf(op) {
  return STAGES.find((s) => CATALOG[s].includes(op)) || 'TRANSFORM';
}

export const AGG_FNS = ['sum', 'mean', 'median', 'min', 'max', 'count'];

const COMPARATORS = ['==', '!=', '>', '>=', '<', '<=', 'contains', 'in', 'is null', 'not null'];

/* ---------------------------------------------------------------------------
   Parameter schema per operation. `defaults(col, schema)` seeds the form from
   whichever column the user opened the operation on.
   ------------------------------------------------------------------------ */

export function opSchema(op, col, columns = []) {
  const type = (columns.find((c) => c.key === col) || {}).type || 'str';
  const numericCols = columns.filter((c) => c.type === 'int' || c.type === 'float');
  const firstNumeric = (numericCols[0] || columns[0] || {}).key || col;

  const S = {
    filter: {
      desc: 'Keep only rows where the condition holds. Chainable — replaces the working table and appends a recipe step.',
      fields: [
        { name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'operator', label: 'Operator', kind: 'enum', kindLabel: 'enum', options: COMPARATORS, value: '==' },
        { name: 'value', label: 'Value', kind: 'text', kindLabel: 'text', value: '', help: 'Compared against each row of the selected column.' },
        { name: 'caseSensitive', label: 'Case sensitive', kind: 'bool', kindLabel: 'boolean', value: false },
      ],
    },
    fillna: {
      desc: 'Replace null values in a column. Chainable — appends a recipe step.',
      fields: [
        { name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'strategy', label: 'Strategy', kind: 'enum', kindLabel: 'enum', options: ['constant', 'mean', 'median', 'mode', 'forward-fill', 'back-fill'], value: type === 'str' ? 'mode' : 'mean' },
        { name: 'fill', label: 'Fill value', kind: 'number', kindLabel: 'number', value: '', disabledWhen: (v) => v.strategy !== 'constant', help: 'Only used when strategy is “constant”.' },
      ],
    },
    dropna: {
      desc: 'Drop rows that are null. Chainable — appends a recipe step.',
      fields: [
        { name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'scope', label: 'Scope', kind: 'enum', kindLabel: 'enum', options: ['this column', 'any column', 'all columns'], value: 'this column' },
      ],
    },
    drop_duplicates: {
      desc: 'Remove repeated rows, keeping the first occurrence. Chainable — appends a recipe step.',
      fields: [
        { name: 'columns', label: 'Consider columns', kind: 'multi', kindLabel: 'multi-column', value: [col], help: 'Leave empty to compare whole rows.' },
      ],
    },
    trim: {
      desc: 'Strip leading and trailing whitespace from a text column. Chainable.',
      fields: [{ name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col }],
    },
    replace_value: {
      desc: 'Replace an exact value throughout a column. Chainable.',
      fields: [
        { name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'find', label: 'Find', kind: 'text', kindLabel: 'text', value: 'N/A' },
        { name: 'replace', label: 'Replace with', kind: 'text', kindLabel: 'text', value: '', help: 'Leave empty to write null.' },
      ],
    },
    cast: {
      desc: 'Convert a column to another canonical type. Chainable — appends a recipe step.',
      fields: [
        { name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'to', label: 'Target type', kind: 'enum', kindLabel: 'enum', options: ['int', 'float', 'str', 'date', 'bool'], value: type === 'float' ? 'int' : 'float' },
        { name: 'onError', label: 'On error', kind: 'enum', kindLabel: 'enum', options: ['coerce → null', 'keep original', 'fail'], value: 'coerce → null' },
      ],
    },
    select: {
      desc: 'Keep only the chosen columns. Chainable.',
      fields: [{ name: 'columns', label: 'Columns to keep', kind: 'multi', kindLabel: 'multi-column', required: true, value: [col] }],
    },
    drop: {
      desc: 'Remove columns from the working table. Chainable — appends a recipe step.',
      fields: [{ name: 'columns', label: 'Columns', kind: 'multi', kindLabel: 'multi-column', required: true, value: [col] }],
    },
    sort: {
      desc: 'Reorder rows by a column. Chainable — appends a recipe step.',
      fields: [
        { name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'direction', label: 'Direction', kind: 'enum', kindLabel: 'enum', options: ['ascending', 'descending'], value: 'descending' },
        { name: 'nulls', label: 'Nulls', kind: 'enum', kindLabel: 'enum', options: ['first', 'last'], value: 'last' },
      ],
    },
    rename: {
      desc: 'Rename a column. Chainable — appends a recipe step.',
      fields: [
        { name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'to', label: 'New name', kind: 'text', kindLabel: 'text', required: true, value: `${col}_v2` },
      ],
    },
    derive: {
      desc: 'Add a computed column from an expression. Chainable — appends a recipe step.',
      fields: [
        { name: 'to', label: 'New column', kind: 'text', kindLabel: 'text', required: true, value: 'cost_per_km' },
        { name: 'expr', label: 'Expression', kind: 'expr', kindLabel: 'expression', value: 'cost_usd / distance_km', help: 'Column names, numbers and + - * / ( ) are supported.' },
      ],
    },
    midb: {
      desc: 'Mid-substring extract: take a fixed slice of each text value. Chainable.',
      fields: [
        { name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'start', label: 'Start index', kind: 'number', kindLabel: 'number', value: '0' },
        { name: 'length', label: 'Length', kind: 'number', kindLabel: 'number', value: '3' },
      ],
    },
    title_case: {
      desc: 'Convert a text column to Title Case. Chainable.',
      fields: [{ name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col }],
    },
    to_uppercase: {
      desc: 'Convert a text column to UPPERCASE. Chainable.',
      fields: [{ name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col }],
    },
    to_lowercase: {
      desc: 'Convert a text column to lowercase. Chainable.',
      fields: [{ name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col }],
    },
    replace_substring: {
      desc: 'Replace every occurrence of a substring within a text column. Chainable.',
      fields: [
        { name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'find', label: 'Find', kind: 'text', kindLabel: 'text', value: '-' },
        { name: 'replace', label: 'Replace with', kind: 'text', kindLabel: 'text', value: '_' },
      ],
    },
    extract_date_part: {
      desc: 'Pull a component out of a date column into a new column. Chainable.',
      fields: [
        { name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'part', label: 'Part', kind: 'enum', kindLabel: 'enum', options: ['year', 'month', 'day', 'weekday'], value: 'month' },
      ],
    },
    string_length: {
      desc: 'Add an int column holding the character length of a text column. Chainable.',
      fields: [{ name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col }],
    },
    concat: {
      desc: 'Join two or more columns into a new text column. Chainable.',
      fields: [
        { name: 'columns', label: 'Columns', kind: 'multi', kindLabel: 'multi-column', required: true, value: [col] },
        { name: 'sep', label: 'Separator', kind: 'text', kindLabel: 'text', value: ' · ' },
        { name: 'to', label: 'New column', kind: 'text', kindLabel: 'text', required: true, value: `${col}_combined` },
      ],
    },
    group_by: {
      desc: 'Collapse rows into groups and aggregate. Chainable — the grouped result becomes the working table.',
      fields: [
        { name: 'by', label: 'Group by', kind: 'multi', kindLabel: 'multi-column', required: true, value: [col] },
        { name: 'aggs', label: 'Aggregations', kind: 'agg', kindLabel: 'agg-list', value: [{ column: firstNumeric, fn: 'mean' }] },
      ],
    },
    pivot: {
      desc: 'Spread one column’s values into columns of their own. Chainable.',
      fields: [
        { name: 'index', label: 'Row key', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'columns', label: 'Spread column', kind: 'single', kindLabel: 'single-column', required: true, value: col },
        { name: 'values', label: 'Value column', kind: 'single', kindLabel: 'single-column', required: true, value: firstNumeric },
        { name: 'fn', label: 'Aggregate with', kind: 'enum', kindLabel: 'enum', options: AGG_FNS, value: 'mean' },
      ],
    },
    melt: {
      desc: 'Unpivot wide columns into name/value pairs. Chainable.',
      fields: [
        { name: 'id', label: 'Keep as id', kind: 'multi', kindLabel: 'multi-column', required: true, value: [col] },
        { name: 'values', label: 'Melt columns', kind: 'multi', kindLabel: 'multi-column', required: true, value: numericCols.slice(0, 2).map((c) => c.key) },
      ],
    },
    preview: { desc: 'Show the first rows of the working table. Terminal — not recorded.', fields: [] },
    info: { desc: 'Column types, non-null counts and memory. Terminal — not recorded.', fields: [] },
    describe: { desc: 'Summary statistics per numeric column. Terminal — not recorded.', fields: [] },
    value_counts: {
      desc: 'Frequency of each distinct value in a column. Terminal — not recorded.',
      fields: [{ name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col }],
    },
  };

  const def = S[op] || {
    desc: 'Configure and run this operation. Chainable — appends a recipe step.',
    fields: [{ name: 'column', label: 'Column', kind: 'single', kindLabel: 'single-column', required: true, value: col }],
  };

  return { op, terminal: isTerminal(op), stage: stageOf(op), ...def };
}

/* Live monospace call preview shown at the foot of the Operation drawer. */
export function previewCall(op, v = {}) {
  const q = (x) => (x === null || x === undefined || x === '' ? 'null' : `'${x}'`);
  const list = (a) => `[${(a || []).map((x) => `'${x}'`).join(', ')}]`;
  switch (op) {
    case 'filter':
      return `filter(col=${q(v.column)}, op='${v.operator}', value=${q(v.value)})`;
    case 'fillna':
      return `fillna(col=${q(v.column)}, strategy='${v.strategy}'${v.strategy === 'constant' ? `, value=${q(v.fill)}` : ''})`;
    case 'dropna':
      return `dropna(subset=${list([v.column])}, scope='${v.scope}')`;
    case 'drop_duplicates':
      return `drop_duplicates(subset=${list(v.columns)})`;
    case 'cast':
      return `cast(col=${q(v.column)}, to='${v.to}', on_error='${String(v.onError).split(' ')[0]}')`;
    case 'sort':
      return `sort(by=${q(v.column)}, dir='${v.direction === 'ascending' ? 'asc' : 'desc'}', nulls='${v.nulls}')`;
    case 'rename':
      return `rename(${q(v.column)} → ${q(v.to)})`;
    case 'drop':
      return `drop(columns=${list(v.columns)})`;
    case 'select':
      return `select(columns=${list(v.columns)})`;
    case 'derive':
      return `derive(${q(v.to)} = ${v.expr})`;
    case 'group_by':
      return `group_by(by=${list(v.by)}, agg={${(v.aggs || []).map((a) => `${a.column}:'${a.fn}'`).join(', ')}})`;
    case 'trim':
      return `trim(col=${q(v.column)})`;
    case 'replace_value':
      return `replace_value(col=${q(v.column)}, find=${q(v.find)}, replace=${q(v.replace)})`;
    case 'concat':
      return `concat(columns=${list(v.columns)}, sep=${q(v.sep)}) → ${q(v.to)}`;
    case 'value_counts':
      return `value_counts(col=${q(v.column)})`;
    default:
      return `${op}(${v.column ? `col=${q(v.column)}` : ''})`;
  }
}

/* One-line summary written into the recipe rail. */
export function describeStep(op, v = {}) {
  switch (op) {
    case 'filter':
      return `${v.column} ${v.operator} ${v.value === '' ? '∅' : v.value}`;
    case 'fillna':
      return `${v.column} → ${v.strategy}`;
    case 'dropna':
      return `${v.column} · ${v.scope}`;
    case 'drop_duplicates':
      return (v.columns || []).length ? `on ${v.columns.join(', ')}` : 'all columns';
    case 'cast':
      return `${v.column} → ${v.to}`;
    case 'sort':
      return `${v.column} ${v.direction === 'ascending' ? 'asc' : 'desc'}`;
    case 'rename':
      return `${v.column} → ${v.to}`;
    case 'drop':
      return (v.columns || []).join(', ');
    case 'select':
      return `keep ${(v.columns || []).length} columns`;
    case 'derive':
      return `${v.to} = ${v.expr}`;
    case 'group_by':
      return `${(v.by || []).join(', ')} · agg ${(v.aggs || []).map((a) => a.column).join(', ')}`;
    case 'concat':
      return `${(v.columns || []).join(' + ')} → ${v.to}`;
    case 'replace_value':
      return `${v.find} → ${v.replace === '' ? 'null' : v.replace}`;
    case 'extract_date_part':
      return `${v.column} · ${v.part}`;
    case 'join':
      return v.detail || 'join';
    default:
      return v.column || '';
  }
}
