import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../api/index.js';
import { TypeBadge } from '../../components/ui.jsx';
import { useEscape, useFocusTrap } from '../../lib/hooks.js';
import { fmtCount } from '../../api/engine.js';

/* ============================================================================
   Upload & ingest — three steps: Drop → Confirm schema → Ingest.

   Ingest is the only way raw bytes become a dataset, and it freezes what it
   writes. That's why the schema step is a confirmation rather than a preview:
   this is the last moment a type can be corrected cheaply.
   ========================================================================= */

const TABS = [
  ['drop', '1 · Drop'],
  ['schema', '2 · Confirm schema'],
  ['progress', '3 · Ingest'],
];

const phasesFor = (d) => [
  ['File read & delimiter sniffed', d ? d.meta.split(' · ')[0] : ''],
  ['Types canonicalized', d ? `${d.columns.length} columns` : ''],
  ['Null & mismatch counts computed', d ? `${d.rows.toLocaleString('en-US')} rows` : ''],
  ['Written to immutable store', ''],
];

export default function IngestOverlay({ onClose, onDone, toast }) {
  const [step, setStep] = useState('drop');
  const [detected, setDetected] = useState(null);
  const [error, setError] = useState(null);
  const [over, setOver] = useState(false);
  const [phase, setPhase] = useState(0);
  const [overrides, setOverrides] = useState({});
  const fileInput = useRef(null);
  const trapRef = useFocusTrap(true);
  useEscape(onClose, true);

  const sniff = async (file) => {
    setError(null);
    try {
      const d = await api.sniffFile(file);
      setDetected(d);
      setOverrides({});
      setStep('schema');
    } catch (e) {
      setError({ file: e.file || file?.name, msg: e.message, detail: e.detail });
    }
  };

  const commit = async () => {
    setStep('progress');
    setPhase(0);
    const cols = detected.columns.map((c) => ({ ...c, type: overrides[c.key] || c.type }));
    const ds = await api.ingestFile({ ...detected, columns: cols });
    onDone(ds);
    toast(`${ds.name} ingested — now in Datasets, drag it onto the canvas`);
  };

  /* Phase ticker purely for legibility — the write itself is one call. */
  const phases = phasesFor(detected);

  useEffect(() => {
    if (step !== 'progress') return undefined;
    const id = setInterval(() => setPhase((p) => Math.min(p + 1, phases.length)), 300);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  return createPortal(
    <div className="scrim" style={{ background: 'rgba(6,7,10,0.6)' }} onMouseDown={onClose}>
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-label="Upload and ingest"
        className="sheet"
        style={{ width: 940, display: 'flex', flexDirection: 'column', background: 'var(--bg-1)', borderRadius: 12 }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 46, flex: '0 0 46px', padding: '0 12px 0 16px', borderBottom: '1px solid var(--border)' }}>
          <span className="mono" style={{ fontSize: 14, color: 'var(--fg-2)' }}>⤓</span>
          <span style={{ fontWeight: 600, fontSize: 13 }}>Upload &amp; ingest</span>
          <span style={{ flex: 1 }} />
          <div className="seg" role="tablist" aria-label="Ingest steps">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={step === id}
                className={`seg__item focusable${step === id ? ' is-active' : ''}`}
                onClick={() => {
                  if (id === 'schema' && !detected) return;
                  if (id === 'progress' && !detected) return;
                  if (id === 'progress') commit();
                  else setStep(id);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <span style={{ flex: 1 }} />
          <button type="button" className="icon-btn focusable" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
          {/* ---- 1 · drop ---- */}
          {step === 'drop' && (
            <div style={{ padding: '40px 40px 44px', display: 'flex', justifyContent: 'center' }}>
              <div style={{ width: 560, maxWidth: '100%' }}>
                {error && (
                  <div
                    className="shake"
                    style={{ display: 'flex', gap: 12, border: '1px solid var(--q-mismatch)', borderRadius: 9, background: 'color-mix(in oklab, var(--q-mismatch) 9%, transparent)', padding: '14px 16px', marginBottom: 18 }}
                  >
                    <span style={{ display: 'grid', placeItems: 'center', width: 28, height: 28, flex: '0 0 28px', borderRadius: 7, background: 'color-mix(in oklab, var(--q-mismatch) 18%, transparent)', color: 'var(--q-mismatch)', fontSize: 15 }}>!</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--q-mismatch)' }}>{error.msg}</span>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--fg-2)' }}>{error.file}</span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--fg-1)', lineHeight: 1.5, marginTop: 5 }}>{error.detail}</div>
                      <button type="button" className="btn btn--secondary focusable" style={{ height: 26, marginTop: 11 }} onClick={() => setError(null)}>
                        ↺ Choose a different file
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className={`dropzone focusable${over ? ' is-over' : ''}`}
                  style={{ padding: '48px 32px', width: '100%' }}
                  onClick={() => fileInput.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                  onDragLeave={() => setOver(false)}
                  onDrop={(e) => { e.preventDefault(); setOver(false); sniff(e.dataTransfer.files[0]); }}
                >
                  <div style={{ fontSize: 26, color: 'var(--fg-3)', marginBottom: 12 }}>⤓</div>
                  <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Drop a file to ingest</div>
                  <div style={{ fontSize: 12, color: 'var(--fg-2)' }}>
                    or click to browse — it will be parsed into a clean canonical table and stored immutably
                  </div>
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  className="sr-only"
                  accept=".csv,.xlsx,.xls,.parquet,.json,.tsv"
                  onChange={(e) => e.target.files[0] && sniff(e.target.files[0])}
                />

                <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 16 }}>
                  {['CSV', 'XLSX', 'Parquet', 'JSON'].map((f) => (
                    <span key={f} className="mono" style={{ display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 10px', borderRadius: 5, background: 'var(--bg-3)', fontSize: 11, color: 'var(--fg-1)' }}>
                      {f}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', gap: 18, marginTop: 16 }}>
                  <button
                    type="button"
                    className="focusable"
                    style={{ fontSize: 12, color: 'var(--accent)', cursor: 'pointer' }}
                    onClick={() => sniff({ demo: true })}
                  >
                    Use the sample file instead
                  </button>
                  <button
                    type="button"
                    className="focusable"
                    style={{ fontSize: 11, color: 'var(--fg-3)', borderBottom: '1px dashed var(--border-strong)', paddingBottom: 1, cursor: 'pointer' }}
                    onClick={() => sniff({ name: 'ledger_2019.xls', size: 4200000, text: async () => '' })}
                  >
                    Preview a rejected-file error
                  </button>
                </div>
                <p style={{ textAlign: 'center', fontSize: 11, color: 'var(--fg-3)', marginTop: 14, lineHeight: 1.5 }}>
                  CSV, TSV and JSON are parsed in the browser for real — types are inferred from your data. XLSX and
                  Parquet need the server-side parser.
                </p>
              </div>
            </div>
          )}

          {/* ---- 2 · schema ---- */}
          {step === 'schema' && detected && (
            <div style={{ padding: '22px 28px 32px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '12px 16px', marginBottom: 16 }}>
                <span className="mono" style={{ fontSize: 16, color: 'var(--t-float)' }}>▤</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{detected.file}</div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--fg-2)' }}>{detected.meta}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="mono" style={{ fontSize: 15 }}>{fmtCount(detected.rows)} × {detected.columns.length}</div>
                  <div style={{ fontSize: 11, color: 'var(--fg-2)' }}>rows × columns detected</div>
                </div>
              </div>

              {detected.warnings?.length > 0 && (
                <div style={{ border: '1px solid var(--warn)', borderRadius: 8, background: 'color-mix(in oklab, var(--warn) 8%, transparent)', padding: '12px 14px', marginBottom: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: 'var(--warn)', marginBottom: 8 }}>
                    ⚠ {detected.warnings.length} validation warnings — review before ingest
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {detected.warnings.map((w) => (
                      <div key={w.col} style={{ display: 'flex', gap: 8, fontSize: 12, color: 'var(--fg-1)' }}>
                        <span className="mono" style={{ color: 'var(--warn)' }}>•</span>
                        <span>
                          <span className="mono" style={{ color: 'var(--fg-0)' }}>{w.col}</span> — {w.msg}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="meta meta--sm" style={{ color: 'var(--fg-3)', marginBottom: 8 }}>
                Detected schema · confirm or override each type
              </div>
              <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: 'var(--bg-2)' }}>
                <div className="meta meta--sm" style={{ display: 'flex', alignItems: 'center', height: 30, padding: '0 14px', background: 'var(--bg-1)', borderBottom: '1px solid var(--border)', color: 'var(--fg-3)' }}>
                  <span style={{ width: 210 }}>Column</span>
                  <span style={{ width: 130 }}>Type</span>
                  <span style={{ flex: 1 }}>Sample values</span>
                </div>
                {detected.columns.map((c) => {
                  const changed = overrides[c.key] && overrides[c.key] !== c.type;
                  return (
                    <div key={c.key} style={{ display: 'flex', alignItems: 'center', height: 36, padding: '0 14px', borderBottom: '1px solid var(--border)' }}>
                      <span className="mono selectable" style={{ width: 210, fontSize: 12 }}>{c.key}</span>
                      <span style={{ width: 130 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 24, padding: '0 6px', borderRadius: 5, background: 'var(--bg-1)', border: `1px solid ${changed ? 'var(--accent)' : 'var(--border)'}` }}>
                          <TypeBadge type={overrides[c.key] || c.type} />
                          <select
                            className="focusable"
                            aria-label={`Type for ${c.key}`}
                            value={overrides[c.key] || c.type}
                            onChange={(e) => setOverrides((o) => ({ ...o, [c.key]: e.target.value }))}
                            style={{ background: 'transparent', border: 'none', outline: 'none', color: 'var(--fg-2)', fontSize: 10, cursor: 'pointer', width: 18 }}
                          >
                            {['int', 'float', 'str', 'date', 'bool'].map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </span>
                      </span>
                      <span className="mono selectable" style={{ flex: 1, fontSize: 11, color: 'var(--fg-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: 12 }}>
                        {c.sample}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 16 }}>
                <div style={{ fontSize: 12, color: 'var(--fg-2)', flex: 1 }}>
                  Ingesting freezes this as the immutable original. It joins your datasets on the left.
                </div>
                <button type="button" className="btn btn--secondary btn--md focusable" onClick={onClose}>Cancel</button>
                <button type="button" className="btn btn--primary btn--md focusable" onClick={commit}>
                  Ingest {fmtCount(detected.rows)} rows
                </button>
              </div>
            </div>
          )}

          {/* ---- 3 · progress ---- */}
          {step === 'progress' && (
            <div style={{ padding: '56px 40px', display: 'flex', justifyContent: 'center' }}>
              <div style={{ width: 520, maxWidth: '100%' }}>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 3 }}>Ingesting {detected?.file}</div>
                <div style={{ fontSize: 12, color: 'var(--fg-2)', marginBottom: 20 }}>
                  Parsing → canonicalizing types → writing immutable store
                </div>
                <div style={{ position: 'relative', height: 6, borderRadius: 3, background: 'var(--bg-3)', overflow: 'hidden', marginBottom: 20 }}>
                  <div style={{ position: 'absolute', top: 0, left: 0, width: '40%', height: '100%', background: 'var(--accent)', borderRadius: 3, animation: 'sweep 1.1s linear infinite' }} />
                </div>
                <div style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-2)', overflow: 'hidden' }}>
                  {phases.map(([label, meta], i) => {
                    const done = i < phase;
                    return (
                      <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
                        <span style={{ width: 16, textAlign: 'center', color: done ? 'var(--ok)' : 'var(--fg-3)' }}>{done ? '✓' : '○'}</span>
                        <span style={{ flex: 1, fontSize: 12, color: done ? 'var(--fg-0)' : 'var(--fg-2)' }}>{label}</span>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)' }}>{meta}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
