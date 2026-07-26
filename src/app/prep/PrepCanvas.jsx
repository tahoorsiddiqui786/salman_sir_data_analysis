import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CommandBar from '../CommandBar.jsx';
import { useShell } from '../AppLayout.jsx';
import { useSession } from '../SessionContext.jsx';
import { api } from '../../api/index.js';
import { display, fmtCount, isNull } from '../../api/engine.js';
import { Dialog, PanelHead, TypeBadge } from '../../components/ui.jsx';
import IngestOverlay from './IngestOverlay.jsx';
import './prep.css';

/* ============================================================================
   Prep canvas — assemble & join sources, then send to the workspace.

   Two ways to join, both real:
     · select two tables and press "Join selected" (keys are guessed)
     · drag a column from one table onto a column in another (those become the
       keys directly)
   The larger table always drives as the left side, because that's the one
   whose row order you want preserved.
   ========================================================================= */

const JOIN_TYPES = [
  { id: 'inner', name: 'inner', desc: 'Only rows matched in both. Drops unmatched from either side.', lf: 1, rf: 1 },
  { id: 'left', name: 'left', desc: 'All left rows; right columns null where unmatched.', lf: 1, rf: 0.35 },
  { id: 'right', name: 'right', desc: 'All right rows; left columns null where unmatched.', lf: 0.35, rf: 1 },
  { id: 'outer', name: 'outer', desc: 'Everything from both sides, nulls where there was no match.', lf: 1, rf: 1 },
];

const NODE_W = 200;

export default function PrepCanvas() {
  const navigate = useNavigate();
  const { datasets, refresh, toast, openPalette } = useShell();
  const { open } = useSession();

  const [nodes, setNodes] = useState([]);          // {id, dsId, x, y, colsOpen, hidden:[]}
  const [selected, setSelected] = useState([]);
  const [join, setJoin] = useState(null);          // {left, right, keys, type}
  const [joinPreview, setJoinPreview] = useState(null);
  const [inspTab, setInspTab] = useState('preview');
  const [steps, setSteps] = useState([]);
  const [cursor, setCursor] = useState(-1);

  const [sideOpen, setSideOpen] = useState(true);
  const [recipeOpen, setRecipeOpen] = useState(true);
  const [inspOpen, setInspOpen] = useState(true);
  const [addOpen, setAddOpen] = useState(true);
  const [dsOpen, setDsOpen] = useState(true);
  const [expanded, setExpanded] = useState({});

  const [ingest, setIngest] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [preview, setPreview] = useState(null);    // single-node preview rows
  const [colDrag, setColDrag] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  const surfaceRef = useRef(null);
  const dragging = useRef(null);
  const colDragRef = useRef(null);
  const nextId = useRef(1);

  const dsById = useCallback((id) => datasets.find((d) => d.id === id), [datasets]);
  const nodeById = useCallback((id) => nodes.find((n) => n.id === id), [nodes]);

  const addStep = (op, detail) => {
    setSteps((s) => {
      const next = [...s, { op, detail }];
      setCursor(next.length - 1);
      return next;
    });
  };

  /* ---- placing tables ---- */

  const placeNode = (dsId, x, y) => {
    const id = `n${nextId.current++}`;
    setNodes((ns) => [...ns, { id, dsId, x, y, colsOpen: true, hidden: [] }]);
    return id;
  };

  const onSurfaceDrop = (e) => {
    e.preventDefault();
    setDropping(false);
    const dsId = e.dataTransfer.getData('application/x-dataset');
    if (!dsId) return;
    const r = surfaceRef.current.getBoundingClientRect();
    placeNode(dsId, Math.max(8, e.clientX - r.left - NODE_W / 2), Math.max(8, e.clientY - r.top - 20));
  };

  /* ---- node dragging ---- */

  useEffect(() => {
    const onMove = (e) => {
      const d = dragging.current;
      if (!d) return;
      const r = surfaceRef.current.getBoundingClientRect();
      setNodes((ns) =>
        ns.map((n) =>
          n.id === d.id
            ? {
                ...n,
                x: Math.max(0, Math.min(e.clientX - r.left - d.dx, r.width - NODE_W)),
                y: Math.max(0, Math.min(e.clientY - r.top - d.dy, r.height - 40)),
              }
            : n
        )
      );
    };
    const onUp = () => {
      dragging.current = null;
      setNodes((ns) => [...ns]);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  /* ---- joins ---- */

  const createJoin = useCallback(
    async (leftNodeId, rightNodeId, keys) => {
      const a = dsById(nodeById(leftNodeId).dsId);
      const b = dsById(nodeById(rightNodeId).dsId);
      /* larger table drives */
      let L = leftNodeId;
      let R = rightNodeId;
      let k = keys;
      if (b.rowCount > a.rowCount) {
        L = rightNodeId;
        R = leftNodeId;
        k = keys.map((p) => ({ left: p.right, right: p.left }));
      }
      const ld = dsById(nodeById(L).dsId);
      const rd = dsById(nodeById(R).dsId);
      const resolved = k || (await api.guessJoinKeys(ld.id, rd.id));
      const spec = { left: L, right: R, keys: resolved, type: 'inner' };
      setJoin(spec);
      setInspTab('keys');
      setInspOpen(true);
      setSelected([]);
      addStep('join', `${strip(ld.name)}.${resolved[0].left} ⋈ ${strip(rd.name)}.${resolved[0].right}`);
      toast('Join created — configure keys, type & diagnostics below');
    },
    [dsById, nodeById, toast]
  );

  /* Recompute the join preview whenever its spec changes. */
  useEffect(() => {
    if (!join) {
      setJoinPreview(null);
      return;
    }
    let live = true;
    const ld = dsById(nodeById(join.left)?.dsId);
    const rd = dsById(nodeById(join.right)?.dsId);
    if (!ld || !rd) return;
    api
      .previewJoin({ leftId: ld.id, rightId: rd.id, keys: join.keys, type: join.type })
      .then((p) => live && setJoinPreview(p))
      .catch(() => {});
    // eslint-disable-next-line consistent-return
    return () => {
      live = false;
    };
  }, [join, dsById, nodeById]);

  /* Single-node preview rows. */
  useEffect(() => {
    if (join || selected.length !== 1) {
      setPreview(null);
      return;
    }
    const n = nodeById(selected[0]);
    if (!n) return;
    api.getDatasetPreview(n.dsId, 12).then(setPreview).catch(() => {});
  }, [selected, join, nodeById]);

  const commitJoin = async () => {
    const ld = dsById(nodeById(join.left).dsId);
    const rd = dsById(nodeById(join.right).dsId);
    const ds = await api.commitJoin({ leftId: ld.id, rightId: rd.id, keys: join.keys, type: join.type });
    await refresh();
    await open(ds.id);
    toast(`${ds.name} committed — ${fmtCount(ds.rowCount)} rows`);
    navigate('/app/workspace');
  };

  /* ---- connectors ---- */

  const connector = (() => {
    if (!join) return null;
    const l = nodeById(join.left);
    const r = nodeById(join.right);
    if (!l || !r) return null;
    return {
      x1: l.x + NODE_W / 2,
      y1: l.y + 30,
      x2: r.x + NODE_W / 2,
      y2: r.y + 30,
      mx: (l.x + r.x) / 2 + NODE_W / 2 - 12,
      my: (l.y + r.y) / 2 + 18,
    };
  })();

  const bodyCols = [sideOpen ? '236px' : '0px', 'minmax(0,1fr)', recipeOpen ? '238px' : '0px'].join(' ');
  const bodyRows = inspOpen ? 'minmax(0,1fr) 300px' : 'minmax(0,1fr) 34px';

  return (
    <div className="app">
      <CommandBar
        title="Prep canvas"
        onOpenPalette={openPalette}
        left={
          <span style={{ fontSize: 12, color: 'var(--fg-2)', whiteSpace: 'nowrap' }}>
            — assemble &amp; join sources, then send to the workspace
          </span>
        }
      />

      <div className="pc-body" style={{ gridTemplateColumns: bodyCols, gridTemplateRows: bodyRows }}>
        {/* ---------------- sidebar ---------------- */}
        <div className="pc-side" style={{ opacity: sideOpen ? 1 : 0 }}>
          <div style={{ flex: '0 0 auto', padding: '10px 14px 14px', borderBottom: '1px solid var(--border)' }}>
            <button
              type="button"
              className="meta focusable"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', cursor: 'pointer', marginBottom: 10 }}
              onClick={() => setAddOpen((v) => !v)}
              aria-expanded={addOpen}
            >
              Add data
              <span style={{ fontSize: 12, color: 'var(--fg-3)' }}>{addOpen ? '▾' : '▸'}</span>
            </button>
            {addOpen && (
              <button
                type="button"
                className="dropzone focusable"
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '16px 12px', width: '100%' }}
                onClick={() => setIngest(true)}
              >
                <span style={{ fontSize: 19, color: 'var(--fg-3)' }}>⤓</span>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Upload &amp; ingest a file</span>
                <span style={{ fontSize: 11, color: 'var(--fg-2)', lineHeight: 1.4 }}>CSV · XLSX · Parquet · JSON</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
            <PanelHead
              title={`Datasets · ${datasets.length}`}
              open={dsOpen}
              onToggle={() => setDsOpen((v) => !v)}
              right={dsOpen && <span style={{ fontSize: 10, color: 'var(--fg-3)' }}>drag onto canvas ↗</span>}
            />
            {dsOpen && (
              <div style={{ flex: 1, overflowY: 'auto', padding: '8px 10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {datasets.map((d) => (
                  <div key={d.id} style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-2)', overflow: 'hidden' }}>
                    <div
                      role="button"
                      tabIndex={0}
                      className="focusable"
                      draggable
                      title="Drag onto the canvas to place this table"
                      onDragStart={(e) => e.dataTransfer.setData('application/x-dataset', d.id)}
                      onClick={() => setExpanded((x) => ({ ...x, [d.id]: !x[d.id] }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          const r = surfaceRef.current.getBoundingClientRect();
                          placeNode(d.id, 40 + nodes.length * 26, 40 + nodes.length * 22);
                          toast(`${d.name} placed on the canvas`);
                        }
                      }}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', cursor: 'grab' }}
                    >
                      <span className="mono" style={{ fontSize: 13, width: 14, textAlign: 'center', color: d.sourceKind === 'join' || d.sourceKind === 'mat' ? 'var(--t-float)' : 'var(--accent)' }}>
                        {d.glyph}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</div>
                        <div className="mono" style={{ fontSize: 10, color: 'var(--fg-3)', marginTop: 1 }}>
                          {fmtCount(d.rowCount)} × {d.colCount}
                        </div>
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--fg-3)' }}>{expanded[d.id] ? '▾' : '▸'}</span>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)' }}>⠿</span>
                    </div>
                    {expanded[d.id] && (
                      <div style={{ borderTop: '1px solid var(--border)', padding: '6px 8px', maxHeight: 150, overflowY: 'auto' }}>
                        {d.columns.map((c) => (
                          <div key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 7, height: 22, padding: '0 4px' }}>
                            <TypeBadge type={c.type} />
                            <span className="mono" style={{ flex: 1, fontSize: 11, color: 'var(--fg-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {c.key}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ---------------- canvas ---------------- */}
        <div className="pc-canvas">
          <div style={{ flex: '0 0 auto', height: 34, display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px', background: 'var(--bg-1)', borderBottom: '1px solid var(--border)' }}>
            <button type="button" className="icon-btn icon-btn--sm focusable" onClick={() => setSideOpen((v) => !v)} title={sideOpen ? 'Hide sources' : 'Show sources'}>
              {sideOpen ? '◧' : '▢'}
            </button>
            <span style={{ fontSize: 12, color: 'var(--fg-1)' }}>Canvas</span>
            <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)' }}>
              {nodes.length} table{nodes.length === 1 ? '' : 's'}
              {join ? ' · 1 join' : ''}
              {selected.length ? ` · ${selected.length} selected` : ''}
            </span>
            <span style={{ flex: 1 }} />
            <button
              type="button"
              className={`btn btn--secondary focusable${selected.length === 2 ? '' : ' is-disabled'}`}
              style={{ height: 26 }}
              title="Join the two selected tables"
              onClick={() => createJoin(selected[0], selected[1], null)}
            >
              <span className="mono">⋈</span> Join selected
            </button>
            <button
              type="button"
              className={`btn btn--secondary focusable${nodes.length ? '' : ' is-disabled'}`}
              style={{ height: 26 }}
              onClick={() => setClearConfirm(true)}
            >
              Clear
            </button>
            <button type="button" className="icon-btn icon-btn--sm focusable" onClick={() => setRecipeOpen((v) => !v)} title={recipeOpen ? 'Hide recipe' : 'Show recipe'}>
              {recipeOpen ? '◨' : '▢'}
            </button>
          </div>

          <div
            ref={surfaceRef}
            className={`pc-surface${dropping ? ' is-dropping' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDropping(true); }}
            onDragLeave={() => setDropping(false)}
            onDrop={onSurfaceDrop}
            onClick={() => setSelected([])}
          >
            <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1, overflow: 'visible' }}>
              {connector && (
                <line
                  x1={connector.x1}
                  y1={connector.y1}
                  x2={connector.x2}
                  y2={connector.y2}
                  stroke="var(--t-float)"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                  style={{ animation: 'dashFlow 0.9s linear infinite', animationPlayState: 'var(--ambient-play)' }}
                />
              )}
            </svg>

            {connector && (
              <button
                type="button"
                className="focusable"
                title="Edit join"
                onClick={(e) => { e.stopPropagation(); setInspOpen(true); setInspTab('keys'); }}
                style={{
                  position: 'absolute',
                  left: connector.mx,
                  top: connector.my,
                  width: 24,
                  height: 24,
                  borderRadius: 7,
                  background: 'var(--bg-4)',
                  border: '1px solid var(--t-float)',
                  color: 'var(--t-float)',
                  display: 'grid',
                  placeItems: 'center',
                  fontFamily: 'var(--mono)',
                  fontSize: 13,
                  zIndex: 3,
                  cursor: 'pointer',
                }}
              >
                ⋈
              </button>
            )}

            {nodes.length === 0 && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, pointerEvents: 'none' }}>
                <div style={{ width: 54, height: 54, borderRadius: 13, border: '1.5px dashed var(--border-strong)', display: 'grid', placeItems: 'center', color: 'var(--fg-3)', fontSize: 24 }}>⌗</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--fg-1)' }}>Drag a dataset here to begin</div>
                <div style={{ fontSize: 12, color: 'var(--fg-3)', maxWidth: 360, textAlign: 'center', lineHeight: 1.5 }}>
                  Drop one table to inspect it, or drop a second and press Join selected. To set join keys directly,
                  drag a column from one table onto a column in another.
                </div>
              </div>
            )}

            {nodes.map((n) => {
              const d = dsById(n.dsId);
              if (!d) return null;
              const isSel = selected.includes(n.id);
              const keyCols = join
                ? join.keys.flatMap((k) => (join.left === n.id ? [k.left] : join.right === n.id ? [k.right] : []))
                : [];
              return (
                <div
                  key={n.id}
                  className={`pc-node${isSel ? ' is-selected' : ''}`}
                  style={{ left: n.x, top: n.y }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected((s) => {
                      const next = s.includes(n.id) ? s.filter((x) => x !== n.id) : [...s, n.id];
                      return next.length > 2 ? next.slice(next.length - 2) : next;
                    });
                  }}
                >
                  <div
                    className="pc-node__head"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const r = surfaceRef.current.getBoundingClientRect();
                      dragging.current = { id: n.id, dx: e.clientX - r.left - n.x, dy: e.clientY - r.top - n.y };
                    }}
                  >
                    <span className="mono" style={{ fontSize: 13, width: 14, textAlign: 'center', color: d.sourceKind === 'upload' ? 'var(--accent)' : 'var(--t-float)' }}>
                      {d.glyph}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</div>
                      <div className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>{fmtCount(d.rowCount)} × {d.colCount}</div>
                    </div>
                    {join && (join.left === n.id || join.right === n.id) && (
                      <span className="pill pill--chainable" style={{ height: 16 }}>{join.left === n.id ? 'LEFT' : 'RIGHT'}</span>
                    )}
                    <button
                      type="button"
                      className="icon-btn icon-btn--sm focusable"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => { e.stopPropagation(); setNodes((ns) => ns.map((x) => (x.id === n.id ? { ...x, colsOpen: !x.colsOpen } : x))); }}
                      title="Collapse/expand schema"
                    >
                      {n.colsOpen ? '▾' : '▸'}
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--sm focusable"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setNodes((ns) => ns.filter((x) => x.id !== n.id));
                        if (join && (join.left === n.id || join.right === n.id)) setJoin(null);
                        setSelected((s) => s.filter((x) => x !== n.id));
                      }}
                      title="Remove from canvas"
                      style={{ color: 'var(--fg-3)' }}
                    >
                      ✕
                    </button>
                  </div>

                  {n.colsOpen && (
                    <div style={{ maxHeight: 184, overflowY: 'auto', padding: '5px 0' }}>
                      {d.columns.map((c) => {
                        const isKey = keyCols.includes(c.key);
                        const isTarget = dragOverCol?.nodeId === n.id && dragOverCol?.col === c.key;
                        const isDragging = colDrag?.nodeId === n.id && colDrag?.col === c.key;
                        return (
                          <div
                            key={c.key}
                            className={`pc-node__col${isTarget ? ' is-target' : ''}${isDragging ? ' is-dragging' : ''}`}
                            draggable
                            title="Drag onto a column in another table to join on these keys"
                            onDragStart={(e) => {
                              e.stopPropagation();
                              colDragRef.current = { nodeId: n.id, col: c.key };
                              setColDrag({ nodeId: n.id, col: c.key });
                              e.dataTransfer.effectAllowed = 'link';
                              e.dataTransfer.setData('text/plain', c.key);
                            }}
                            onDragEnd={() => { colDragRef.current = null; setColDrag(null); setDragOverCol(null); }}
                            onDragOver={(e) => {
                              const dc = colDragRef.current;
                              if (dc && dc.nodeId !== n.id) {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = 'link';
                                setDragOverCol({ nodeId: n.id, col: c.key });
                              }
                            }}
                            onDrop={(e) => {
                              const dc = colDragRef.current;
                              if (!dc || dc.nodeId === n.id) return;
                              e.preventDefault();
                              e.stopPropagation();
                              colDragRef.current = null;
                              setColDrag(null);
                              setDragOverCol(null);
                              createJoin(dc.nodeId, n.id, [{ left: dc.col, right: c.key }]);
                            }}
                          >
                            <TypeBadge type={c.type} />
                            <span className="mono" style={{ flex: 1, fontSize: 11, color: isKey ? 'var(--fg-0)' : 'var(--fg-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {c.key}
                            </span>
                            {isKey && <span style={{ fontSize: 9, fontWeight: 600, color: 'var(--t-float)', letterSpacing: '0.03em' }}>KEY</span>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ---------------- inspector ---------------- */}
        <div className="pc-inspector">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 34, flex: '0 0 34px', padding: '0 8px 0 12px', borderBottom: '1px solid var(--border)' }}>
            <span className="meta">{join ? 'Join' : selected.length === 1 ? 'Table' : 'Inspector'}</span>
            {join && (
              <div className="seg" style={{ marginLeft: 6 }} role="tablist" aria-label="Join detail">
                {['preview', 'keys', 'type', 'diagnostics'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={inspTab === t}
                    className={`seg__item focusable${inspTab === t ? ' is-active' : ''}`}
                    onClick={() => setInspTab(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
            <span style={{ flex: 1 }} />
            {join && (
              <button type="button" className="btn btn--sm focusable" style={{ background: 'var(--t-float)', color: '#06201e', fontWeight: 600 }} onClick={commitJoin}>
                ⋈ Commit &amp; open in workspace →
              </button>
            )}
            <button type="button" className="icon-btn icon-btn--sm focusable" onClick={() => setInspOpen((v) => !v)} aria-expanded={inspOpen}>
              {inspOpen ? '▾' : '▴'}
            </button>
          </div>

          {inspOpen && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px' }}>
              {!join && selected.length !== 1 && (
                <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: 'var(--fg-3)' }}>
                  <span style={{ fontSize: 13, color: 'var(--fg-2)' }}>Nothing selected</span>
                  <span style={{ fontSize: 12, textAlign: 'center', maxWidth: 460, lineHeight: 1.5 }}>
                    Click a table on the canvas to inspect its schema, or select two tables and press{' '}
                    <span className="mono" style={{ color: 'var(--fg-1)' }}>Join selected</span> to configure a join with
                    keys, type and match diagnostics.
                  </span>
                </div>
              )}

              {!join && selected.length === 1 && preview && <NodePreview preview={preview} />}

              {join && joinPreview && (
                <JoinDetail
                  join={join}
                  setJoin={setJoin}
                  p={joinPreview}
                  tab={inspTab}
                  leftCols={dsById(nodeById(join.left)?.dsId)?.columns || []}
                  rightCols={dsById(nodeById(join.right)?.dsId)?.columns || []}
                />
              )}
            </div>
          )}
        </div>

        {/* ---------------- recipe ---------------- */}
        <div className="pc-recipe" style={{ opacity: recipeOpen ? 1 : 0 }}>
          <PanelHead
            title={`Recipe · ${steps.length ? `${cursor + 1}/${steps.length}` : '0 steps'}`}
            right={
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn--secondary btn--sm focusable${steps.length ? '' : ' is-disabled'}`}
                  title="Delete the last recipe step"
                  onClick={() => { setSteps((s) => s.slice(0, -1)); setCursor((c) => c - 1); if (steps.length === 1) setJoin(null); }}
                >
                  ↺ Undo
                </button>
              </div>
            }
          />
          <div style={{ flex: 1, overflowY: 'auto', padding: '6px 0' }}>
            <div className="mono" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px 8px', fontSize: 10, color: 'var(--fg-3)' }}>
              <span style={{ width: 12, textAlign: 'center' }}>◆</span>ORIGINAL · sources
            </div>
            {steps.map((s, i) => (
              <button
                key={i}
                type="button"
                className={`recipe__step focusable${i === cursor ? ' is-cursor' : ''}`}
                onClick={() => setCursor(i)}
              >
                <span className="mono" style={{ fontSize: 10, width: 11, textAlign: 'center', color: i === cursor ? 'var(--accent)' : 'var(--fg-2)' }}>
                  {i === cursor ? '◉' : '●'}
                </span>
                <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)', width: 12 }}>{i + 1}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 12, fontWeight: 500 }}>{s.op}</span>
                  <span className="mono" style={{ display: 'block', fontSize: 11, color: 'var(--fg-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.detail}
                  </span>
                </span>
              </button>
            ))}
            {!steps.length && (
              <div style={{ padding: '14px 12px', fontSize: 11, color: 'var(--fg-3)', lineHeight: 1.55, textAlign: 'center' }}>
                Operations you run on the canvas — join, and column ops in the workspace — are recorded here as
                replayable steps.
              </div>
            )}
          </div>
          <div className="pane-note">Click any step to move the cursor — non-destructive; earlier steps stay.</div>
        </div>
      </div>

      <div className="statusbar">
        <span>{datasets.length} datasets · {nodes.length} on canvas</span>
        <span style={{ flex: 1 }} />
        <span>{join ? `${join.type} join · ${joinPreview ? fmtCount(joinPreview.rowCount) : '…'} result rows` : 'no join configured'}</span>
      </div>

      {ingest && (
        <IngestOverlay
          toast={toast}
          onClose={() => setIngest(false)}
          onDone={async (ds) => {
            setIngest(false);
            await refresh();
            placeNode(ds.id, 60, 60);
          }}
        />
      )}

      <Dialog open={clearConfirm} onClose={() => setClearConfirm(false)} width={440} labelledBy="clear-title">
        <div className="sheet__head" style={{ borderBottom: 'none', paddingBottom: 12 }}>
          <span className="sheet__glyph" style={{ background: 'color-mix(in oklab, var(--warn) 16%, transparent)', color: 'var(--warn)', fontSize: 15 }}>⌫</span>
          <div id="clear-title" className="sheet__title">Clear the canvas?</div>
        </div>
        <div className="sheet__body" style={{ padding: '0 18px 4px' }}>
          This removes <b style={{ color: 'var(--fg-0)' }}>{nodes.length} table{nodes.length === 1 ? '' : 's'}</b>
          {join ? ' and the configured join' : ''} from the canvas. Your ingested datasets and the recipe are kept — you
          can drag tables back on at any time.
        </div>
        <div className="sheet__foot" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--secondary btn--md focusable" onClick={() => setClearConfirm(false)}>Cancel</button>
          <button
            type="button"
            className="btn btn--md focusable"
            style={{ background: 'var(--warn)', color: '#20160a', fontWeight: 600 }}
            onClick={() => { setNodes([]); setJoin(null); setSelected([]); setClearConfirm(false); toast('Canvas cleared'); }}
          >
            Clear canvas
          </button>
        </div>
      </Dialog>
    </div>
  );
}

const strip = (n = '') => n.replace(/\.[a-z0-9]+$/i, '');

/* ---------------------------------------------------------------------------
   inspector panes
   ------------------------------------------------------------------------ */

function MiniGrid({ columns, rows, title, meta }) {
  return (
    <div className="pc-grid">
      <div className="pc-grid__head">
        <span className="meta meta--sm" style={{ color: 'var(--fg-3)' }}>{title}</span>
        <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>{meta}</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <div style={{ width: 'max-content', minWidth: '100%' }}>
          <div style={{ display: 'flex', position: 'sticky', top: 0, background: 'var(--bg-1)', borderBottom: '1px solid var(--border-strong)' }}>
            {columns.map((c) => (
              <div key={c.key} className="pc-grid__th" style={{ width: c.width || 110, flex: `0 0 ${c.width || 110}px` }}>
                <span style={{ flex: 1, fontSize: 11, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.key}</span>
                <TypeBadge type={c.type} />
              </div>
            ))}
          </div>
          {rows.map((r, i) => (
            <div key={i} style={{ display: 'flex' }}>
              {columns.map((c) => {
                const v = r[c.key];
                return (
                  <div
                    key={c.key}
                    className="pc-grid__td selectable"
                    style={{
                      width: c.width || 110,
                      flex: `0 0 ${c.width || 110}px`,
                      textAlign: c.align === 'right' ? 'right' : 'left',
                      fontFamily: c.type === 'int' || c.type === 'float' ? 'var(--mono)' : undefined,
                      color: isNull(v) ? 'var(--fg-3)' : 'var(--fg-1)',
                    }}
                  >
                    {display(v, c.type)}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function NodePreview({ preview }) {
  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <span className="mono" style={{ display: 'grid', placeItems: 'center', width: 34, height: 34, borderRadius: 8, background: 'var(--bg-3)', fontSize: 15, color: 'var(--accent)' }}>
          {preview.glyph}
        </span>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{preview.name}</div>
          <div className="mono selectable" style={{ fontSize: 11, color: 'var(--fg-2)' }}>
            {fmtCount(preview.rowCount)} rows × {preview.colCount} columns · {preview.source} · {preview.encoding}
          </div>
        </div>
      </div>
      <MiniGrid columns={preview.columns} rows={preview.rows} title="Preview · first 12 rows" meta={`${preview.colCount} columns`} />
    </div>
  );
}

function JoinDetail({ join, setJoin, p, tab, leftCols, rightCols }) {
  return (
    <div style={{ maxWidth: 940 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '12px 14px', marginBottom: 16 }}>
        <span className="mono" style={{ fontSize: 16, color: 'var(--t-float)' }}>⋈</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{strip(p.leftName)} ⋈ {strip(p.rightName)}</div>
          <div className="mono selectable" style={{ fontSize: 11, color: 'var(--fg-2)' }}>
            {join.type} join · key: {join.keys.map((k) => `${k.left} = ${k.right}`).join(', ')}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="mono selectable" style={{ fontSize: 15 }}>{fmtCount(p.rowCount)} × {p.colCount}</div>
          <div style={{ fontSize: 11, color: 'var(--fg-2)' }}>result rows × cols</div>
        </div>
      </div>

      {tab === 'preview' && (
        <MiniGrid columns={p.columns.slice(0, 10)} rows={p.rows} title="Result preview · first 8 rows" meta={`${fmtCount(p.rowCount)} × ${p.colCount}`} />
      )}

      {tab === 'keys' && (
        <>
          <div style={{ fontSize: 12, color: 'var(--fg-2)', marginBottom: 12 }}>
            Rows match where every key pair is equal. The left dataset drives row order.
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 680 }}>
            {join.keys.map((k, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <KeySelect columns={leftCols} value={k.left} onChange={(v) => setJoin({ ...join, keys: join.keys.map((x, j) => (j === i ? { ...x, left: v } : x)) })} />
                <span className="mono" style={{ color: 'var(--fg-2)' }}>=</span>
                <KeySelect columns={rightCols} value={k.right} onChange={(v) => setJoin({ ...join, keys: join.keys.map((x, j) => (j === i ? { ...x, right: v } : x)) })} />
                <span className="mono" style={{ fontSize: 11, color: p.diagnostics.leftPct > 80 ? 'var(--ok)' : 'var(--warn)', width: 92, textAlign: 'right' }}>
                  {p.diagnostics.leftPct.toFixed(1)}% match
                </span>
                {join.keys.length > 1 && (
                  <button type="button" className="icon-btn icon-btn--sm focusable" onClick={() => setJoin({ ...join, keys: join.keys.filter((_, j) => j !== i) })} aria-label="Remove key pair">✕</button>
                )}
              </div>
            ))}
            <button
              type="button"
              className="focusable"
              style={{ fontSize: 11, color: 'var(--fg-3)', cursor: 'pointer', marginTop: 2, textAlign: 'left' }}
              onClick={() => setJoin({ ...join, keys: [...join.keys, { left: leftCols[0].key, right: rightCols[0].key }] })}
            >
              ＋ add key pair
            </button>
          </div>
        </>
      )}

      {tab === 'type' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, maxWidth: 680 }}>
          {JOIN_TYPES.map((j) => (
            <button key={j.id} type="button" className={`joincard focusable${join.type === j.id ? ' is-on' : ''}`} onClick={() => setJoin({ ...join, type: j.id })} style={{ textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <span style={{ position: 'relative', width: 34, height: 20, display: 'inline-block' }}>
                  <span style={{ position: 'absolute', left: 0, top: 0, width: 20, height: 20, borderRadius: '50%', background: `color-mix(in oklab, var(--accent) ${j.lf * 55}%, transparent)`, border: '1.5px solid var(--accent-line)' }} />
                  <span style={{ position: 'absolute', left: 14, top: 0, width: 20, height: 20, borderRadius: '50%', background: `color-mix(in oklab, var(--accent) ${j.rf * 55}%, transparent)`, border: '1.5px solid var(--accent-line)' }} />
                </span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 600, color: join.type === j.id ? 'var(--accent)' : 'var(--fg-0)' }}>{j.name}</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--fg-2)', lineHeight: 1.4 }}>{j.desc}</div>
            </button>
          ))}
        </div>
      )}

      {tab === 'diagnostics' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14, maxWidth: 680 }}>
            <MatchStat label={`${strip(p.leftName)} rows matched`} pct={p.diagnostics.leftPct} detail={`${fmtCount(p.diagnostics.leftMatched)} of ${fmtCount(p.leftRows)}`} />
            <MatchStat label={`${strip(p.rightName)} rows matched`} pct={p.diagnostics.rightPct} detail={`${fmtCount(p.diagnostics.rightMatched)} of ${fmtCount(p.rightRows)}`} />
          </div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: 'var(--bg-2)' }}>
            <UnmatchedRow color="var(--q-null)" label={`Unmatched in ${strip(p.leftName)}`} count={p.diagnostics.leftUnmatched} fate={join.type === 'inner' || join.type === 'right' ? 'dropped' : 'kept, nulls'} />
            <UnmatchedRow color="var(--q-mismatch)" label={`Unmatched in ${strip(p.rightName)}`} count={p.diagnostics.rightUnmatched} fate={join.type === 'inner' || join.type === 'left' ? 'dropped' : 'kept, nulls'} />
          </div>
        </>
      )}
    </div>
  );
}

function KeySelect({ columns, value, onChange }) {
  const c = columns.find((x) => x.key === value);
  return (
    <label style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, height: 32, padding: '0 10px', background: 'var(--bg-2)', border: '1px solid var(--border-strong)', borderRadius: 6 }}>
      {c && <TypeBadge type={c.type} />}
      <select
        className="focusable mono"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--fg-0)', fontSize: 12, cursor: 'pointer', minWidth: 0 }}
      >
        {columns.map((x) => (
          <option key={x.key} value={x.key}>{x.key}</option>
        ))}
      </select>
    </label>
  );
}

function MatchStat({ label, pct, detail }) {
  const color = pct > 80 ? 'var(--ok)' : pct > 40 ? 'var(--warn)' : 'var(--q-mismatch)';
  return (
    <div style={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
        <span style={{ fontSize: 12, color: 'var(--fg-1)' }}>{label}</span>
        <span className="mono selectable" style={{ fontSize: 16, color }}>{pct.toFixed(1)}%</span>
      </div>
      <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-3)', overflow: 'hidden', marginBottom: 6 }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, transition: 'width var(--m2-cell) var(--m2-ease)' }} />
      </div>
      <div className="mono selectable" style={{ fontSize: 11, color: 'var(--fg-2)' }}>{detail}</div>
    </div>
  );
}

function UnmatchedRow({ color, label, count, fate }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderBottom: '1px solid var(--border)' }}>
      <span style={{ width: 8, height: 8, borderRadius: 2, background: color }} />
      <span style={{ flex: 1, fontSize: 12, color: 'var(--fg-1)' }}>{label}</span>
      <span className="mono selectable" style={{ fontSize: 12 }}>{fmtCount(count)}</span>
      <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)', width: 96, textAlign: 'right' }}>{fate}</span>
    </div>
  );
}
