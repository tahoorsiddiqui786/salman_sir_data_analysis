/* ============================================================================
   seed.js — the single source of truth for demo data.

   Lifted from the design files (Workspace.dc.html `this.cfg` / `this.rowsRaw`,
   PrepCanvas.dc.html `datasets`, Libraries.dc.html datasets/workflows/depMap)
   and extended into a deterministic generator so the engine has real volume to
   operate on. The landing page renders from this same module, so the marketing
   can never drift from the product.

   Note on row counts: the design mockups quote 1,284,003 rows. Holding that in
   a browser tab is not honest engineering, so we generate a real, smaller set
   and report the real number everywhere. Every percentage, null count and
   chart figure in the UI is computed from actual rows.
   ========================================================================= */

export const TYPES = ['int', 'float', 'str', 'date', 'bool'];

/* Deterministic PRNG (mulberry32) — same seed, same dataset, every reload. */
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

/* ---------------------------------------------------------------------------
   shipments_june.csv — the hero dataset. 12 columns, deliberately messy:
   nulls in carrier / weight_kg / delivery_date / transit_days, and literal
   "N/A" strings in the numeric weight_kg column so the type-mismatch signal
   has something real to flag.
   ------------------------------------------------------------------------ */

export const SHIPMENT_COLUMNS = [
  { key: 'shipment_id', type: 'str', width: 118, align: 'left', kind: 'code' },
  { key: 'carrier', type: 'str', width: 96, align: 'left', kind: 'text' },
  { key: 'origin_hub', type: 'str', width: 120, align: 'left', kind: 'text' },
  { key: 'dest_region', type: 'str', width: 112, align: 'left', kind: 'text' },
  { key: 'weight_kg', type: 'float', width: 94, align: 'right', kind: 'num' },
  { key: 'distance_km', type: 'int', width: 100, align: 'right', kind: 'num' },
  { key: 'ship_date', type: 'date', width: 104, align: 'left', kind: 'date' },
  { key: 'delivery_date', type: 'date', width: 110, align: 'left', kind: 'date' },
  { key: 'status', type: 'str', width: 102, align: 'left', kind: 'status' },
  { key: 'cost_usd', type: 'float', width: 96, align: 'right', kind: 'num' },
  { key: 'transit_days', type: 'int', width: 96, align: 'right', kind: 'num' },
  { key: 'priority', type: 'bool', width: 88, align: 'left', kind: 'bool' },
];

const CARRIERS = ['FedEx', 'UPS', 'DHL', 'USPS'];
const HUBS = [
  'Memphis TN',
  'Louisville KY',
  'Newark NJ',
  'Ontario CA',
  'Chicago IL',
  'Dallas TX',
];
const REGIONS = ['Northeast', 'Midwest', 'South', 'West', 'Southwest', 'Pacific NW'];
const STATUSES = ['delivered', 'delivered', 'delivered', 'in_transit', 'delayed', 'returned'];

const pad = (n) => String(n).padStart(2, '0');
const dateStr = (dayOffset) => {
  const d = new Date(Date.UTC(2026, 5, 1));
  d.setUTCDate(d.getUTCDate() + dayOffset);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export function makeShipments(count = 12000) {
  const r = rng(20260601);
  const rows = [];
  for (let i = 0; i < count; i++) {
    const shipDay = Math.floor(r() * 29);
    const status = pick(r, STATUSES);
    const delivered = status === 'delivered' || status === 'delayed';
    const transit = 1 + Math.floor(r() * 5);
    const distance = 40 + Math.floor(r() * 2500);

    // weight_kg: 81% valid / 15% null / 4% literal "N/A" (the mismatch signal)
    const wq = r();
    let weight;
    if (wq < 0.15) weight = null;
    else if (wq < 0.19) weight = 'N/A';
    else weight = Math.round((0.5 + r() * 48) * 10) / 10;

    rows.push({
      shipment_id: `SHP-${100482 + i}`,
      carrier: r() < 0.12 ? null : pick(r, CARRIERS), // 12% null
      origin_hub: r() < 0.04 ? null : pick(r, HUBS),
      dest_region: r() < 0.04 ? null : pick(r, REGIONS),
      weight_kg: weight,
      distance_km: distance,
      ship_date: dateStr(shipDay),
      // 35% null — undelivered shipments genuinely have no delivery date
      delivery_date: delivered && r() > 0.06 ? dateStr(shipDay + transit) : null,
      status,
      cost_usd: Math.round((12 + distance * 0.06 + r() * 40) * 100) / 100,
      transit_days: delivered && r() > 0.16 ? transit : null, // ~21% null
      priority: r() < 0.22,
    });
  }
  return rows;
}

export const CARRIER_COLUMNS = [
  { key: 'carrier_code', type: 'str', width: 110, align: 'left' },
  { key: 'carrier', type: 'str', width: 110, align: 'left' },
  { key: 'service_tier', type: 'str', width: 110, align: 'left' },
  { key: 'base_rate_usd', type: 'float', width: 110, align: 'right' },
  { key: 'sla_days', type: 'int', width: 90, align: 'right' },
];

export function makeCarriers() {
  const r = rng(48);
  const tiers = ['ground', 'express', 'priority', 'freight'];
  const rows = [];
  CARRIERS.forEach((c, ci) => {
    tiers.forEach((t, ti) => {
      for (let k = 0; k < 3; k++) {
        rows.push({
          carrier_code: `${c.slice(0, 3).toUpperCase()}-${ti}${k}`,
          carrier: c,
          service_tier: t,
          base_rate_usd: Math.round((8 + ci * 2 + ti * 6 + r() * 5) * 100) / 100,
          sla_days: 1 + ti + Math.floor(r() * 2),
        });
      }
    });
  });
  return rows;
}

export const REGION_COLUMNS = [
  { key: 'dest_region', type: 'str', width: 120, align: 'left' },
  { key: 'zone', type: 'str', width: 90, align: 'left' },
  { key: 'surcharge_pct', type: 'float', width: 110, align: 'right' },
];

export function makeRegions() {
  const r = rng(62);
  const rows = [];
  REGIONS.forEach((reg, i) => {
    for (let k = 0; k < 10; k++) {
      rows.push({
        dest_region: reg,
        zone: `Z${i + 1}-${k}`,
        surcharge_pct: Math.round(r() * 900) / 100,
      });
    }
  });
  return rows.slice(0, 62);
}

export const RETURN_COLUMNS = [
  { key: 'return_id', type: 'str', width: 118, align: 'left' },
  { key: 'shipment_id', type: 'str', width: 118, align: 'left' },
  { key: 'reason_code', type: 'str', width: 130, align: 'left' },
  { key: 'refund_usd', type: 'float', width: 100, align: 'right' },
  { key: 'opened_date', type: 'date', width: 110, align: 'left' },
  { key: 'resolved', type: 'bool', width: 90, align: 'left' },
];

export function makeReturns(count = 3204) {
  const r = rng(902);
  const reasons = ['damaged', 'wrong_item', 'late', 'refused', 'N/A', 'duplicate'];
  const rows = [];
  for (let i = 0; i < count; i++) {
    rows.push({
      return_id: `RET-${20400 + i}`,
      shipment_id: `SHP-${100482 + Math.floor(r() * 12000)}`,
      reason_code: r() < 0.07 ? null : `  ${pick(r, reasons)}  `, // untrimmed on purpose
      refund_usd: Math.round(r() * 24000) / 100,
      opened_date: dateStr(Math.floor(r() * 60)),
      resolved: r() < 0.64,
    });
  }
  return rows;
}

/* ---------------------------------------------------------------------------
   Dataset registry. `builder` is called lazily the first time a dataset's rows
   are needed, so opening the app doesn't materialise everything at once.
   ------------------------------------------------------------------------ */

export const SEED_DATASETS = [
  {
    id: 'ds_ship',
    name: 'shipments_june.csv',
    glyph: '●',
    tone: 'accent',
    source: 'CSV upload',
    sourceKind: 'upload',
    created: 'Jun 21',
    derivedFrom: '',
    encoding: 'UTF-8',
    columns: SHIPMENT_COLUMNS,
    builder: () => makeShipments(12000),
  },
  {
    id: 'ds_carr',
    name: 'carriers_ref',
    glyph: '▤',
    tone: 'float',
    source: 'XLSX upload',
    sourceKind: 'upload',
    created: 'Jun 12',
    derivedFrom: '',
    encoding: 'UTF-8',
    columns: CARRIER_COLUMNS,
    builder: makeCarriers,
  },
  {
    id: 'ds_reg',
    name: 'regions_lookup',
    glyph: '●',
    tone: 'accent',
    source: 'JSON upload',
    sourceKind: 'upload',
    created: 'May 30',
    derivedFrom: '',
    encoding: 'UTF-8',
    columns: REGION_COLUMNS,
    builder: makeRegions,
  },
  {
    id: 'ds_ret',
    name: 'returns_q2',
    glyph: '●',
    tone: 'accent',
    source: 'Parquet upload',
    sourceKind: 'upload',
    created: 'Jun 09',
    derivedFrom: '',
    encoding: 'UTF-8',
    columns: RETURN_COLUMNS,
    builder: () => makeReturns(3204),
  },
];

/* Saved workflows — steps only, no data. Verbatim from Libraries.dc.html. */
export const SEED_WORKFLOWS = [
  {
    id: 'wf_clean',
    name: 'clean_shipments',
    created: 'Jun 20',
    runs: 14,
    lastRun: 'Jun 21',
    steps: [
      { op: 'filter', detail: "status = 'delivered'", params: { column: 'status', operator: '==', value: 'delivered' } },
      { op: 'fillna', detail: 'weight_kg → mean', params: { column: 'weight_kg', strategy: 'mean' } },
      { op: 'cast', detail: 'transit_days → int', params: { column: 'transit_days', to: 'int', onError: 'coerce' } },
      { op: 'group_by', detail: 'carrier · agg cost_usd', params: { by: ['carrier'], aggs: [{ column: 'cost_usd', fn: 'mean' }] } },
      { op: 'sort', detail: 'cost_usd desc', params: { column: 'cost_usd_mean', direction: 'desc', nulls: 'last' } },
    ],
  },
  {
    id: 'wf_returns',
    name: 'weekly_returns_prep',
    created: 'Jun 05',
    runs: 9,
    lastRun: 'Jun 21',
    steps: [
      { op: 'drop', detail: 'resolved', params: { columns: ['resolved'] } },
      { op: 'trim', detail: 'reason_code', params: { column: 'reason_code' } },
      { op: 'replace_value', detail: 'N/A → null', params: { column: 'reason_code', find: 'N/A', replace: null } },
      { op: 'cast', detail: 'refund_usd → float', params: { column: 'refund_usd', to: 'float', onError: 'coerce' } },
      { op: 'filter', detail: 'refund_usd > 0', params: { column: 'refund_usd', operator: '>', value: '0' } },
    ],
  },
  {
    id: 'wf_norm',
    name: 'normalize_carriers',
    created: 'Jun 12',
    runs: 3,
    lastRun: 'Jun 12',
    steps: [
      { op: 'title_case', detail: 'carrier', params: { column: 'carrier' } },
      { op: 'rename', detail: 'carrier → carrier_name', params: { column: 'carrier', to: 'carrier_name' } },
      { op: 'drop_duplicates', detail: 'on carrier_name', params: { columns: ['carrier_name'] } },
    ],
  },
  {
    id: 'wf_dedupe',
    name: 'dedupe_and_cast',
    created: 'Jun 02',
    runs: 0,
    lastRun: '—',
    steps: [
      { op: 'drop_duplicates', detail: 'all columns', params: { columns: [] } },
      { op: 'cast', detail: 'distance_km → int', params: { column: 'distance_km', to: 'int', onError: 'coerce' } },
      { op: 'cast', detail: 'cost_usd → float', params: { column: 'cost_usd', to: 'float', onError: 'coerce' } },
      { op: 'sort', detail: 'shipment_id asc', params: { column: 'shipment_id', direction: 'asc', nulls: 'last' } },
    ],
  },
];

/* The file the ingest wizard pretends to read. Its detected schema and
   validation warnings are what the "Confirm schema" step displays. */
export const INGEST_FIXTURE = {
  file: 'orders_export.csv',
  meta: '138 MB · detected CSV · comma-delimited · UTF-8 · header row present',
  rows: 5129,
  warnings: [
    { col: 'unit_price', msg: '31 values could not be parsed as float — they will become null' },
    { col: 'order_date', msg: 'mixed formats detected (YYYY-MM-DD and DD/MM/YYYY) — normalised on ingest' },
  ],
  columns: [
    { key: 'order_id', type: 'str', width: 118, align: 'left', sample: 'ORD-88120, ORD-88121, ORD-88122' },
    { key: 'customer_id', type: 'str', width: 118, align: 'left', sample: 'CUS-4410, CUS-2087, CUS-9931' },
    { key: 'sku', type: 'str', width: 110, align: 'left', sample: 'SKU-0091, SKU-4410, SKU-1187' },
    { key: 'qty', type: 'int', width: 80, align: 'right', sample: '1, 3, 2, 1, 12' },
    { key: 'unit_price', type: 'float', width: 104, align: 'right', sample: '19.99, 4.50, N/A, 129.00' },
    { key: 'order_date', type: 'date', width: 110, align: 'left', sample: '2026-04-02, 2026-04-02, 2026-04-03' },
    { key: 'channel', type: 'str', width: 100, align: 'left', sample: 'web, retail, partner' },
    { key: 'gift', type: 'bool', width: 80, align: 'left', sample: 'false, false, true' },
  ],
};

export function makeOrders(count = 5129) {
  const r = rng(88120);
  const channels = ['web', 'retail', 'partner'];
  const rows = [];
  for (let i = 0; i < count; i++) {
    rows.push({
      order_id: `ORD-${88120 + i}`,
      customer_id: `CUS-${1000 + Math.floor(r() * 9000)}`,
      sku: `SKU-${String(Math.floor(r() * 9999)).padStart(4, '0')}`,
      qty: 1 + Math.floor(r() * 12),
      unit_price: r() < 0.006 ? null : Math.round((3 + r() * 240) * 100) / 100,
      order_date: dateStr(-60 + Math.floor(r() * 60)),
      channel: pick(r, channels),
      gift: r() < 0.14,
    });
  }
  return rows;
}
