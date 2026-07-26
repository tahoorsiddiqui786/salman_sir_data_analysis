import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CommandBar from './CommandBar.jsx';
import { useShell } from './AppLayout.jsx';
import { useSession } from './SessionContext.jsx';
import { api } from '../api/index.js';
import { fmtBytes, fmtCount } from '../api/engine.js';
import { Dialog, Popover, MenuItem, Segmented, TypeBadge } from '../components/ui.jsx';

/* ============================================================================
   Library — the two things the product persists.

     Datasets   immutable stored data
     Workflows  recorded steps, no data

   Deleting is dependency-aware: a dataset others were derived from cannot go
   until they do, and we show which ones rather than throwing an error.
   ========================================================================= */

export default function Library() {
  const navigate = useNavigate();
  const { datasets, workflows, refresh, toast, openPalette } = useShell();
  const { open, openWithWorkflow } = useSession();

  const [view, setView] = useState('datasets');
  const [selD, setSelD] = useState(0);
  const [selW, setSelW] = useState(0);
  const [query, setQuery] = useState('');
  const [schema, setSchema] = useState(null);

  const [rename, setRename] = useState(null); // {kind, id, name, value}
  const [del, setDel] = useState(null);       // {kind, id, name, blocked, dependents}
  const [replay, setReplay] = useState(null); // {workflow, at}
  const searchRef = useRef(null);

  /* The "/" hint in the search box has to actually do something. */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filteredD = useMemo(
    () => datasets.filter((d) => d.name.toLowerCase().includes(query.toLowerCase())),
    [datasets, query]
  );
  const filteredW = useMemo(
    () => workflows.filter((w) => w.name.toLowerCase().includes(query.toLowerCase())),
    [workflows, query]
  );

  const dataset = filteredD[Math.min(selD, filteredD.length - 1)];
  const workflow = filteredW[Math.min(selW, filteredW.length - 1)];
  const datasetId = dataset?.id;

  /* Profile the selected dataset so the schema pane shows real null rates
     rather than a static list. The throwaway session is ended immediately. */
  useEffect(() => {
    if (!datasetId) {
      setSchema(null);
      return undefined;
    }
    let live = true;
    api
      .createSession(datasetId)
      .then(async (s) => {
        if (live) setSchema({ columns: s.columns, profiles: s.profiles });
        await api.endSession(s.sessionId);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [datasetId]);

  const doRename = async () => {
    const name = rename.value.trim();
    if (rename.kind === 'dataset') await api.renameDataset(rename.id, name);
    else await api.renameWorkflow(rename.id, name);
    setRename(null);
    await refresh();
    toast(`Renamed to “${name}”`);
  };

  const askDelete = (kind, item) => {
    const dependents =
      kind === 'dataset' ? datasets.filter((d) => (d.derivedFromIds || []).includes(item.id)).map((d) => d.name) : [];
    setDel({ kind, id: item.id, name: item.name, blocked: dependents.length > 0, dependents });
  };

  const doDelete = async () => {
    try {
      if (del.kind === 'dataset') await api.deleteDataset(del.id);
      else await api.deleteWorkflow(del.id);
      setDel(null);
      await refresh();
      setSelD(0);
      setSelW(0);
      toast(`${del.kind === 'dataset' ? 'Dataset' : 'Workflow'} “${del.name}” deleted`);
    } catch (e) {
      /* The adapter is the authority on dependencies — trust its refusal. */
      if (e.code === 'HAS_DEPENDENTS') setDel((d) => ({ ...d, blocked: true, dependents: e.dependents }));
    }
  };

  const openInWorkspace = useCallback(
    async (id) => {
      await open(id);
      navigate('/app/workspace');
    },
    [open, navigate]
  );

  return (
    <div className="app">
      <CommandBar
        title="Library"
        onOpenPalette={openPalette}
        left={
          <>
            <span className="cmdbar__rule" />
            <Segmented
              ariaLabel="Library view"
              value={view}
              onChange={setView}
              items={[
                { value: 'datasets', label: `Datasets · ${datasets.length}` },
                { value: 'workflows', label: `Workflows · ${workflows.length}` },
              ]}
            />
          </>
        }
        right={
          <>
            <label style={{ display: 'flex', alignItems: 'center', gap: 7, height: 28, padding: '0 10px', borderRadius: 6, background: 'var(--bg-2)', border: '1px solid var(--border)' }}>
              <input
                ref={searchRef}
                className="focusable"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search…"
                aria-label="Search the library"
                style={{ background: 'transparent', border: 'none', outline: 'none', color: 'var(--fg-0)', fontSize: 12, width: 120 }}
              />
              <kbd>/</kbd>
            </label>
            <button type="button" className="btn btn--primary focusable" onClick={() => navigate('/app/prep')}>
              ＋ {view === 'datasets' ? 'Upload dataset' : 'New workflow'}
            </button>
          </>
        }
      />

      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 340px', minHeight: 0 }}>
        {/* ---------------- list ---------------- */}
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, borderRight: '1px solid var(--border)' }}>
          {view === 'datasets' ? (
            <>
              <div className="meta meta--sm" style={{ display: 'flex', alignItems: 'center', gap: 10, height: 32, flex: '0 0 32px', padding: '0 16px', background: 'var(--bg-1)', borderBottom: '1px solid var(--border)', color: 'var(--fg-3)' }}>
                <span style={{ width: 16, flex: '0 0 16px' }} />
                <span style={{ flex: 1, minWidth: 96 }}>Name</span>
                <span style={{ width: 92, textAlign: 'right' }}>Rows</span>
                <span style={{ width: 42, textAlign: 'right' }}>Cols</span>
                <span style={{ width: 62, textAlign: 'right' }}>Size</span>
                <span style={{ width: 118, paddingLeft: 14 }}>Source</span>
                <span style={{ width: 60, textAlign: 'right' }}>Created</span>
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }} role="listbox" aria-label="Datasets">
                {filteredD.map((d, i) => (
                  <button
                    key={d.id}
                    type="button"
                    role="option"
                    aria-selected={i === selD}
                    className={`rowline focusable${i === selD ? ' is-selected' : ''}`}
                    style={{ gap: 10, padding: '9px 16px', borderBottom: '1px solid var(--border)' }}
                    onClick={() => setSelD(i)}
                    onDoubleClick={() => openInWorkspace(d.id)}
                  >
                    <span className="mono" style={{ fontSize: 12, width: 16, flex: '0 0 16px', color: d.sourceKind === 'upload' ? 'var(--accent)' : 'var(--t-float)' }}>
                      {d.glyph}
                    </span>
                    <span style={{ flex: 1, minWidth: 96, textAlign: 'left' }}>
                      <span className="selectable" style={{ display: 'block', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {d.name}
                      </span>
                      {d.derivedFrom && (
                        <span style={{ display: 'block', fontSize: 11, color: 'var(--warn)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {d.derivedFrom}
                        </span>
                      )}
                    </span>
                    <span className="mono selectable tnum" style={{ width: 92, textAlign: 'right', fontSize: 12, color: 'var(--fg-1)' }}>{fmtCount(d.rowCount)}</span>
                    <span className="mono selectable" style={{ width: 42, textAlign: 'right', fontSize: 12, color: 'var(--fg-1)' }}>{d.colCount}</span>
                    <span className="mono selectable" style={{ width: 62, textAlign: 'right', fontSize: 12, color: 'var(--fg-2)' }}>{fmtBytes(d.sizeMb)}</span>
                    <span style={{ width: 118, paddingLeft: 14, textAlign: 'left' }}>
                      <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', height: 17, padding: '0 7px', borderRadius: 4, background: 'var(--bg-3)', fontSize: 10, color: d.sourceKind === 'join' ? 'var(--warn)' : d.sourceKind === 'mat' ? 'var(--t-float)' : 'var(--fg-2)' }}>
                        {d.source}
                      </span>
                    </span>
                    <span className="mono selectable" style={{ width: 60, textAlign: 'right', fontSize: 11, color: 'var(--fg-3)' }}>{d.created}</span>
                  </button>
                ))}
                {!filteredD.length && <Empty>No datasets match “{query}”.</Empty>}
              </div>
            </>
          ) : (
            <>
              <div className="meta meta--sm" style={{ display: 'flex', alignItems: 'center', gap: 10, height: 32, flex: '0 0 32px', padding: '0 16px', background: 'var(--bg-1)', borderBottom: '1px solid var(--border)', color: 'var(--fg-3)' }}>
                <span style={{ width: 16, flex: '0 0 16px' }} />
                <span style={{ flex: 1, minWidth: 96 }}>Workflow</span>
                <span style={{ width: 56, textAlign: 'right' }}>Steps</span>
                <span style={{ width: 250, paddingLeft: 14 }}>Pipeline</span>
                <span style={{ width: 64, textAlign: 'right' }}>Last run</span>
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }} role="listbox" aria-label="Workflows">
                {filteredW.map((w, i) => (
                  <button
                    key={w.id}
                    type="button"
                    role="option"
                    aria-selected={i === selW}
                    className={`rowline focusable${i === selW ? ' is-selected' : ''}`}
                    style={{ gap: 10, padding: '11px 16px', borderBottom: '1px solid var(--border)' }}
                    onClick={() => setSelW(i)}
                  >
                    <span className="mono" style={{ fontSize: 12, width: 16, flex: '0 0 16px', color: 'var(--accent)' }}>⤓</span>
                    <span className="selectable" style={{ flex: 1, minWidth: 96, fontSize: 13, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {w.name}
                    </span>
                    <span className="mono selectable" style={{ width: 56, textAlign: 'right', fontSize: 12, color: 'var(--fg-1)' }}>{w.stepCount}</span>
                    <span className="mono selectable" style={{ width: 250, paddingLeft: 14, fontSize: 11, color: 'var(--fg-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' }}>
                      {w.pipeline}
                    </span>
                    <span className="mono selectable" style={{ width: 64, textAlign: 'right', fontSize: 11, color: 'var(--fg-3)' }}>{w.lastRun}</span>
                  </button>
                ))}
                {!filteredW.length && <Empty>No workflows match “{query}”.</Empty>}
              </div>
            </>
          )}
        </div>

        {/* ---------------- detail ---------------- */}
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--bg-1)', overflowY: 'auto' }}>
          {view === 'datasets' && dataset && (
            <div style={{ padding: '18px 18px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                <span className="mono" style={{ fontSize: 14, color: dataset.sourceKind === 'upload' ? 'var(--accent)' : 'var(--t-float)' }}>{dataset.glyph}</span>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{dataset.name}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--fg-2)', marginBottom: 16 }}>
                {dataset.derivedFrom || `Uploaded ${dataset.created} · immutable stored data`}
              </div>

              {dataset.ephemeral && (
                <div
                  style={{
                    display: 'flex',
                    gap: 9,
                    padding: '10px 12px',
                    marginBottom: 16,
                    borderRadius: 7,
                    background: 'color-mix(in oklab, var(--warn) 12%, transparent)',
                    border: '1px solid color-mix(in oklab, var(--warn) 35%, transparent)',
                    fontSize: 12,
                    color: 'var(--fg-1)',
                    lineHeight: 1.5,
                  }}
                >
                  <span style={{ color: 'var(--warn)' }}>⚠</span>
                  <span>
                    Too large for browser storage — this dataset lives in memory only and will be gone after a reload.
                    A real backend has no such limit.
                  </span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 18 }}>
                <Stat value={fmtCount(dataset.rowCount)} label="rows" />
                <Stat value={String(dataset.colCount)} label="columns" />
                <Stat value={fmtBytes(dataset.sizeMb)} label="on disk" />
                <Stat value={dataset.encoding} label="encoding" />
              </div>

              <div className="meta meta--sm" style={{ color: 'var(--fg-3)', marginBottom: 8 }}>
                Schema · {dataset.colCount} columns
              </div>
              <div style={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden', marginBottom: 16 }}>
                {(schema?.columns || dataset.columns).map((c) => {
                  const p = schema?.profiles?.[c.key];
                  return (
                    <div key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 10px', borderBottom: '1px solid var(--border)' }}>
                      <TypeBadge type={c.type} />
                      <span className="mono selectable" style={{ flex: 1, fontSize: 12, color: 'var(--fg-1)' }}>{c.key}</span>
                      {p && p.null >= 0.5 && <span className="mono" style={{ fontSize: 11, color: 'var(--q-null)' }}>{p.null.toFixed(0)}%</span>}
                      {p && p.mismatched >= 0.5 && <span className="mono" style={{ fontSize: 11, color: 'var(--q-mismatch)' }}>{p.mismatched.toFixed(0)}%</span>}
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn--primary btn--md focusable" style={{ flex: 1, justifyContent: 'center' }} onClick={() => openInWorkspace(dataset.id)}>
                  Open in workspace
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--md focusable"
                  onClick={async () => { await api.duplicateDataset(dataset.id); await refresh(); toast(`${dataset.name} duplicated`); }}
                >
                  Duplicate
                </button>
                <button type="button" className="btn btn--secondary btn--md focusable" onClick={() => setRename({ kind: 'dataset', id: dataset.id, name: dataset.name, value: dataset.name })}>
                  Rename
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--md focusable"
                  aria-label={`Delete ${dataset.name}`}
                  style={{ width: 32, padding: 0, justifyContent: 'center', color: 'var(--q-mismatch)' }}
                  onClick={() => askDelete('dataset', dataset)}
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {view === 'workflows' && workflow && (
            <div style={{ padding: '18px 18px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                <span className="mono" style={{ fontSize: 14, color: 'var(--accent)' }}>⤓</span>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{workflow.name}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--fg-2)', marginBottom: 16 }}>
                Created {workflow.created} · run {workflow.runs}× {workflow.runs === 0 ? '· never run' : `· last ${workflow.lastRun}`}
              </div>

              <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--primary btn--md focusable"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setReplay({ workflow, at: { x: r.left - 30, y: r.bottom + 6 } });
                  }}
                >
                  ▷ Replay on dataset…
                </button>
                <button type="button" className="btn btn--secondary btn--md focusable" onClick={() => setRename({ kind: 'workflow', id: workflow.id, name: workflow.name, value: workflow.name })}>
                  Rename
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--md focusable"
                  aria-label={`Delete ${workflow.name}`}
                  style={{ width: 32, padding: 0, justifyContent: 'center', color: 'var(--q-mismatch)' }}
                  onClick={() => askDelete('workflow', workflow)}
                >
                  ✕
                </button>
              </div>

              <div className="meta meta--sm" style={{ color: 'var(--fg-3)', marginBottom: 8 }}>
                Recorded steps · {workflow.stepCount}
              </div>
              <div style={{ position: 'relative', paddingLeft: 6 }}>
                {workflow.steps.map((s, i) => (
                  <div key={i} style={{ display: 'flex', gap: 10, padding: '2px 0' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent)', marginTop: 8, flex: '0 0 auto' }} />
                      {i < workflow.steps.length - 1 && <span style={{ width: 1, flex: 1, background: 'var(--border-strong)', margin: '2px 0' }} />}
                    </div>
                    <div style={{ flex: 1, background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 6, padding: '7px 10px', marginBottom: 6 }}>
                      <div className="mono selectable" style={{ fontSize: 11, color: 'var(--fg-3)' }}>step {i + 1}</div>
                      <div className="selectable" style={{ fontSize: 12, fontWeight: 500 }}>{s.op}</div>
                      <div className="mono selectable" style={{ fontSize: 11, color: 'var(--fg-2)' }}>{s.detail}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 6, padding: '8px 10px', background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 11, color: 'var(--fg-2)', lineHeight: 1.5 }}>
                This workflow stores <span style={{ color: 'var(--fg-0)' }}>steps only, no data</span>. Replay applies it
                to any compatible dataset.
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="statusbar">
        <span>
          {view === 'datasets'
            ? `${datasets.length} datasets · ${fmtBytes(datasets.reduce((a, d) => a + (d.sizeMb || 0), 0))} stored`
            : `${workflows.length} workflows · ${workflows.reduce((a, w) => a + w.stepCount, 0)} recorded steps`}
        </span>
        <span style={{ flex: 1 }} />
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="dot" style={{ background: 'var(--ok)' }} />
          <span className="statusbar__strong">Live</span>
        </span>
      </div>

      {/* replay target picker */}
      <Popover open={!!replay} at={replay?.at} onClose={() => setReplay(null)} width={280} maxHeight={280}>
        <div className="menu__title">replay {replay?.workflow.name} on…</div>
        {replay &&
          datasets.map((d) => (
            <MenuItem
              key={d.id}
              icon={d.glyph}
              label={d.name}
              onClick={async () => {
                const wf = replay.workflow;
                setReplay(null);
                const { skipped } = await openWithWorkflow(wf.id, d.id);
                await refresh();
                toast(
                  skipped.length
                    ? `Replayed ${wf.stepCount - skipped.length} of ${wf.stepCount} steps — ${skipped.length} skipped`
                    : `Replayed ${wf.stepCount} steps on ${d.name}`
                );
                navigate('/app/workspace');
              }}
            />
          ))}
      </Popover>

      {/* rename */}
      <Dialog open={!!rename} onClose={() => setRename(null)} labelledBy="rename-title">
        <div className="sheet__head">
          <span className="sheet__glyph" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>✎</span>
          <div id="rename-title" className="sheet__title">Rename {rename?.kind}</div>
        </div>
        <div className="sheet__body">
          <div className="meta meta--sm" style={{ color: 'var(--fg-3)', marginBottom: 7 }}>New name</div>
          <input
            className="focusable mono"
            value={rename?.value || ''}
            onChange={(e) => setRename((r) => ({ ...r, value: e.target.value }))}
            spellCheck={false}
            style={{ width: '100%', height: 34, padding: '0 12px', borderRadius: 7, background: 'var(--bg-1)', border: '1px solid var(--border-strong)', color: 'var(--fg-0)', fontSize: 13, outline: 'none' }}
          />
        </div>
        <div className="sheet__foot" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--secondary btn--md focusable" onClick={() => setRename(null)}>Cancel</button>
          <button
            type="button"
            className={`btn btn--primary btn--md focusable${rename?.value.trim() && rename.value.trim() !== rename.name ? '' : ' is-disabled'}`}
            onClick={doRename}
          >
            Rename
          </button>
        </div>
      </Dialog>

      {/* delete — blocked or normal */}
      <Dialog open={!!del} onClose={() => setDel(null)} labelledBy="del-title">
        {del?.blocked ? (
          <>
            <div className="sheet__head" style={{ borderBottom: 'none', paddingBottom: 12 }}>
              <span className="sheet__glyph" style={{ background: 'color-mix(in oklab, var(--q-mismatch) 16%, transparent)', color: 'var(--q-mismatch)', fontSize: 15 }}>⊘</span>
              <div id="del-title" className="sheet__title">
                Can’t delete <span className="mono">{del.name}</span>
              </div>
            </div>
            <div className="sheet__body" style={{ padding: '0 18px 4px' }}>
              Other datasets are derived from it. Delete or re-point these first, then try again:
            </div>
            <div style={{ margin: '12px 18px', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
              {del.dependents.map((dep) => (
                <div key={dep} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', background: 'color-mix(in oklab, var(--q-mismatch) 6%, transparent)', borderBottom: '1px solid var(--border)' }}>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--t-float)' }}>⋈</span>
                  <span className="mono" style={{ flex: 1, fontSize: 12 }}>{dep}</span>
                  <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>depends on this</span>
                </div>
              ))}
            </div>
            <div className="sheet__foot" style={{ justifyContent: 'flex-end', padding: '6px 16px 16px' }}>
              <button type="button" className="btn btn--secondary btn--md focusable" onClick={() => setDel(null)}>Got it</button>
            </div>
          </>
        ) : (
          <>
            <div className="sheet__head" style={{ borderBottom: 'none', paddingBottom: 12 }}>
              <span className="sheet__glyph" style={{ background: 'color-mix(in oklab, var(--q-mismatch) 15%, transparent)', color: 'var(--q-mismatch)', fontSize: 15 }}>✕</span>
              <div id="del-title" className="sheet__title">
                Delete {del?.kind} <span className="mono">{del?.name}</span>?
              </div>
            </div>
            <div className="sheet__body" style={{ padding: '0 18px 4px' }}>
              {del?.kind === 'dataset'
                ? 'Permanently removes this stored data and its schema. This cannot be undone.'
                : 'Removes the recorded steps. Datasets it was replayed on are untouched.'}
            </div>
            <div className="sheet__foot" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn--secondary btn--md focusable" onClick={() => setDel(null)}>Cancel</button>
              <button type="button" className="btn btn--danger btn--md focusable" onClick={doDelete}>Delete {del?.kind}</button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}

function Stat({ value, label }) {
  return (
    <div style={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 6, padding: '10px 12px' }}>
      <div className="mono selectable tnum" style={{ fontSize: 16 }}>{value}</div>
      <div style={{ fontSize: 11, color: 'var(--fg-2)', marginTop: 2 }}>{label}</div>
    </div>
  );
}

function Empty({ children }) {
  return <div style={{ padding: '28px 18px', fontSize: 12, color: 'var(--fg-3)', textAlign: 'center' }}>{children}</div>;
}
