import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CommandBar from '../CommandBar.jsx';
import { useShell } from '../AppLayout.jsx';
import { useSession } from '../SessionContext.jsx';
import { api } from '../../api/index.js';
import { CATALOG, STAGES, isTerminal } from '../../api/operations.js';
import { fmtBytes, fmtCount } from '../../api/engine.js';
import {
  Dialog,
  MenuItem,
  PanelHead,
  Popover,
  QualityBar,
  Segmented,
  TypeBadge,
} from '../../components/ui.jsx';
import DataGrid from './DataGrid.jsx';
import RecipeRail from './RecipeRail.jsx';
import ResultPanel from './ResultPanel.jsx';
import OperationDrawer from './OperationDrawer.jsx';
import Visualize from './Visualize.jsx';
import './workspace.css';

const DENSITIES = [
  { value: 24, label: '24', hint: '24px rows' },
  { value: 28, label: '28', hint: '28px rows' },
  { value: 32, label: '32', hint: '32px rows' },
];

export default function Workspace() {
  const navigate = useNavigate();
  const { datasets, refresh, toast, openPalette, paletteOp, clearPaletteOp } = useShell();
  const { snap, setSnap, busy, health, open, run, setCursor, truncate, end } = useSession();

  const [mode, setMode] = useState('prep');
  const [rowHeight, setRowHeight] = useState(28);
  const [selectedCol, setSelectedCol] = useState(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [colsOpen, setColsOpen] = useState(true);
  const [dsOpen, setDsOpen] = useState(true);
  const [vizLeft, setVizLeft] = useState(true);
  const [vizRight, setVizRight] = useState(true);

  const [colMenu, setColMenu] = useState(null);      // {column, at}
  const [stageMenu, setStageMenu] = useState(null);  // {stage, at}
  const [nullPop, setNullPop] = useState(null);      // {column, kind, at}
  const [dsMenu, setDsMenu] = useState(null);

  const [opPanel, setOpPanel] = useState(null);      // {op, column}
  const [branchCut, setBranchCut] = useState(null);  // {op, params}
  const [resultOpen, setResultOpen] = useState(true);
  const [resultTab, setResultTab] = useState('describe');
  const [result, setResult] = useState(null);
  const [resultCol, setResultCol] = useState(null);

  const [saveDs, setSaveDs] = useState(false);
  const [dsName, setDsName] = useState('');
  const [saveWf, setSaveWf] = useState(false);
  const [wfName, setWfName] = useState('');
  const [endConfirm, setEndConfirm] = useState(false);
  const [sessionPop, setSessionPop] = useState(false);
  const [sessionInfo, setSessionInfo] = useState(null);
  const [flash, setFlash] = useState(null);

  const [viz, setViz] = useState({
    mark: 'bar', x: '', y: '', agg: 'mean', color: '', bins: 20, sort: 'desc', legend: true, grid: true, zero: true,
  });

  const flashTimer = useRef(0);

  /* Open a session on the first dataset if the user landed here directly. */
  useEffect(() => {
    if (snap || !datasets.length) return;
    open(datasets[0].id).catch(() => {});
  }, [snap, datasets, open]);

  useEffect(() => {
    if (!snap) return;
    if (!selectedCol || !snap.columns.some((c) => c.key === selectedCol)) {
      setSelectedCol(snap.columns[0]?.key || null);
    }
    setViz((v) => {
      const xOk = snap.columns.some((c) => c.key === v.x);
      const yOk = snap.columns.some((c) => c.key === v.y);
      if (xOk && yOk) return v;
      /* Default X to the lowest-cardinality dimension — an id column makes a
         technically-correct bar chart that tells you nothing. */
      const rank = (c) => {
        const d = snap.profiles[c.key]?.distinct ?? 9999;
        return d >= 3 && d <= 25 ? d : d + 1000; // 3–25 categories reads best
      };
      const dims = snap.columns.filter((c) => !['int', 'float'].includes(c.type)).sort((a, b) => rank(a) - rank(b));
      const meas = snap.columns.filter((c) => ['int', 'float'].includes(c.type));
      return {
        ...v,
        x: xOk ? v.x : dims[0]?.key || snap.columns[0]?.key || '',
        y: yOk ? v.y : meas[meas.length - 1]?.key || meas[0]?.key || '',
      };
    });
  }, [snap, selectedCol]);

  /* An op launched from the ⌘K palette opens the real drawer. */
  useEffect(() => {
    if (!paletteOp) return;
    const { op } = paletteOp;
    clearPaletteOp();
    if (isTerminal(op)) runTerminal(op);
    else setOpPanel({ op, column: selectedCol });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paletteOp]);

  const closeAll = () => {
    setColMenu(null);
    setStageMenu(null);
    setNullPop(null);
    setDsMenu(null);
  };

  const runTerminal = useCallback(
    async (kind, column) => {
      if (!snap) return;
      const col = column || selectedCol;
      setResultTab(kind === 'preview' ? 'describe' : kind);
      setResultCol(kind === 'value_counts' || kind === 'histogram' ? col : null);
      setResultOpen(true);
      setResult(null);
      const res = await api.runOperation(snap.sessionId, {
        op: kind,
        params: { column: col, bins: 20 },
      });
      setResult(res.result);
      toast(`${kind} → terminal result (not recorded in recipe)`);
    },
    [snap, selectedCol, toast]
  );

  /* Load the default describe result once a session exists. */
  useEffect(() => {
    if (snap && !result) runTerminal('describe');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap?.sessionId]);

  const doRun = async (op, params) => {
    /* Parked cursor + a new chainable op = the branch cut. Confirm first. */
    if (!isTerminal(op) && snap.cursor < snap.steps.length - 1) {
      setBranchCut({ op, params });
      return;
    }
    await execute(op, params);
  };

  const execute = async (op, params) => {
    const res = await run(op, params);
    setOpPanel(null);
    setBranchCut(null);
    if (res?.recorded) {
      const col = params?.column || (params?.columns || params?.by || [])[0] || null;
      setFlash(col);
      clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setFlash(null), 500);
      toast(`${op} — step ${res.snapshot.steps.length} recorded`);
      /* keep the terminal result honest after the table changed */
      runTerminal(resultTab === 'histogram' ? 'histogram' : resultTab, resultCol || undefined);
    }
  };

  const openSessionPop = async () => {
    if (!snap) return;
    setSessionInfo(await api.getSession(snap.sessionId));
    setSessionPop(true);
  };

  const doMaterialize = async () => {
    const ds = await api.materialize(snap.sessionId, dsName.trim());
    setSaveDs(false);
    await refresh();
    toast(`Dataset “${ds.name}” written — ${fmtCount(ds.rowCount)} rows`);
  };

  const doSaveWorkflow = async () => {
    const wf = await api.saveWorkflow(snap.sessionId, wfName.trim());
    setSaveWf(false);
    setSnap({ ...snap, dirty: false });
    await refresh();
    toast(`Save workflow — ${wf.stepCount} recipe steps persisted`);
  };

  const doEnd = async () => {
    await end();
    setEndConfirm(false);
    setSessionPop(false);
    toast('Session ended — in-memory dataframe released');
    navigate('/app');
  };

  const columns = snap?.columns || [];
  const rows = snap?.rows || [];
  const steps = snap?.steps || [];
  const profiles = snap?.profiles || {};

  const gridTemplate = useMemo(
    () => [leftOpen ? '218px' : '0px', '1px', 'minmax(0,1fr)', '1px', rightOpen ? '250px' : '0px'].join(' '),
    [leftOpen, rightOpen]
  );

  const selectedProfile = selectedCol ? profiles[selectedCol] : null;

  if (!snap) {
    return (
      <div className="app">
        <CommandBar title="Workspace" onOpenPalette={openPalette} />
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', color: 'var(--fg-2)' }}>
          <div style={{ textAlign: 'center', maxWidth: 380 }}>
            <div className="mono" style={{ fontSize: 11, color: 'var(--fg-3)', marginBottom: 10 }}>NO ACTIVE SESSION</div>
            <p style={{ fontSize: 13, lineHeight: 1.6, marginBottom: 18 }}>
              A session holds a dataframe in memory. Open one from the Library, or upload a file on the Prep canvas.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button type="button" className="btn btn--primary focusable" onClick={() => navigate('/app/prep')}>
                Upload a file
              </button>
              <button type="button" className="btn btn--secondary focusable" onClick={() => navigate('/app/library')}>
                Browse library
              </button>
            </div>
          </div>
        </div>
        <div className="statusbar"><span>no active session</span></div>
      </div>
    );
  }

  return (
    <div className="app" onClick={closeAll}>
      <CommandBar
        title="Workspace"
        onOpenPalette={openPalette}
        left={
          <>
            <span className="cmdbar__rule" />
            <button
              type="button"
              className="focusable"
              style={{ display: 'flex', alignItems: 'center', gap: 7, height: 28, padding: '0 9px', borderRadius: 6, background: 'var(--bg-3)', cursor: 'pointer' }}
              onClick={(e) => {
                e.stopPropagation();
                const r = e.currentTarget.getBoundingClientRect();
                closeAll();
                setDsMenu({ x: r.left, y: r.bottom + 4 });
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: 2, background: 'var(--accent)' }} />
              <span style={{ fontWeight: 600, fontSize: 13 }}>{snap.datasetName}</span>
              <span style={{ color: 'var(--fg-2)', fontSize: 11 }}>▾</span>
            </button>

            <Segmented
              ariaLabel="Workspace mode"
              value={mode}
              onChange={setMode}
              items={[
                { value: 'prep', label: '▦ Prepare', hint: 'Prepare — clean, transform, summarize, inspect' },
                { value: 'viz', label: '◔ Visualize', hint: 'Visualize the current dataframe on a chart canvas' },
              ]}
            />

            {mode === 'prep' && (
              <>
                <span className="cmdbar__rule" />
                <div style={{ display: 'flex', gap: 2 }}>
                  {STAGES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="btn btn--ghost focusable"
                      title={`${s.charAt(0)}${s.slice(1).toLowerCase()} operations`}
                      style={{ letterSpacing: '0.03em' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        const r = e.currentTarget.getBoundingClientRect();
                        closeAll();
                        setStageMenu({ stage: s, at: { x: r.left, y: r.bottom + 4 } });
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        }
        right={
          <>
            <button
              type="button"
              className="btn btn--secondary focusable"
              title="End this session — releases the in-memory dataframe on the backend"
              onClick={(e) => { e.stopPropagation(); setEndConfirm(true); }}
              style={{ color: 'var(--fg-1)' }}
            >
              <span style={{ width: 8, height: 8, borderRadius: 2, background: 'currentColor', opacity: 0.75 }} />
              End session
            </button>
            <span className="cmdbar__rule" />
          </>
        }
      />

      {health === 'restoring' && (
        <div
          style={{
            flex: '0 0 auto',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            height: 30,
            padding: '0 14px',
            background: 'var(--accent-soft)',
            borderBottom: '1px solid var(--accent-line)',
            fontSize: 12,
          }}
        >
          <span className="dot dot--pulse" style={{ background: 'var(--accent)' }} />
          <span style={{ fontWeight: 500 }}>Restoring session</span>
          <span style={{ color: 'var(--fg-1)' }}>
            — replaying {steps.length} recorded steps against frozen original data. Nothing is lost.
          </span>
        </div>
      )}

      {mode === 'prep' ? (
        <div className="ws-body" style={{ gridTemplateColumns: gridTemplate }}>
          {/* ---- left ---- */}
          <div className="pane" style={{ opacity: leftOpen ? 1 : 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
              <PanelHead
                title={`Columns · ${columns.length}`}
                open={colsOpen}
                onToggle={() => setColsOpen((v) => !v)}
                chevron={false}
                right={<span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)' }}>{colsOpen ? '⌄' : '⌃'}</span>}
              />
              {colsOpen && (
                <div style={{ flex: 1, overflowY: 'auto', padding: '4px 0' }} role="listbox" aria-label="Columns">
                  {columns.map((c) => {
                    const p = profiles[c.key];
                    return (
                      <button
                        key={c.key}
                        type="button"
                        role="option"
                        aria-selected={selectedCol === c.key}
                        className={`rowline focusable${selectedCol === c.key ? ' is-selected' : ''}`}
                        onClick={() => setSelectedCol(c.key)}
                      >
                        <TypeBadge type={c.type} />
                        <span style={{ flex: 1, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {c.key}
                        </span>
                        <QualityBar q={p} width={34} />
                        <span
                          className="mono"
                          style={{ fontSize: 10, width: 30, textAlign: 'right', color: p?.null > 5 ? 'var(--q-null)' : 'var(--fg-3)' }}
                        >
                          {p?.null >= 0.5 ? `${p.null.toFixed(0)}%` : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ flex: '0 0 auto', borderTop: '1px solid var(--border)' }}>
              <PanelHead
                title="Datasets"
                open={dsOpen}
                onToggle={() => setDsOpen((v) => !v)}
                right={
                  <button type="button" className="icon-btn icon-btn--sm focusable" onClick={() => navigate('/app/prep')} aria-label="Add data">
                    ＋
                  </button>
                }
              />
              {dsOpen && (
                <div style={{ padding: '0 6px 8px', display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 168, overflowY: 'auto' }}>
                  {datasets.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className="rowline focusable"
                      style={{ borderRadius: 5, padding: '5px 8px' }}
                      onClick={() => open(d.id)}
                    >
                      <span className="mono" style={{ fontSize: 11, color: `var(--${d.tone === 'float' ? 't-float' : 'accent'})`, width: 12, textAlign: 'center' }}>
                        {d.glyph}
                      </span>
                      <span
                        style={{ flex: 1, fontSize: 12, color: d.id === snap.datasetId ? 'var(--fg-0)' : 'var(--fg-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      >
                        {d.name}
                      </span>
                      <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>{fmtCount(d.rowCount)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="splitter" />

          {/* ---- center ---- */}
          <div className="ws-center">
            <div className="ws-toolbar">
              <button
                type="button"
                className="icon-btn icon-btn--sm focusable"
                onClick={() => setLeftOpen((v) => !v)}
                title={leftOpen ? 'Hide columns panel' : 'Show columns panel'}
              >
                {leftOpen ? '◧' : '▢'}
              </button>
              <span style={{ fontSize: 12, color: 'var(--fg-1)' }}>Working table</span>
              <span className="mono" style={{ fontSize: 11, color: 'var(--fg-3)' }}>
                {fmtCount(rows.length)} rows loaded
              </span>
              <span style={{ flex: 1 }} />
              <Segmented ariaLabel="Row density" size="sm" value={rowHeight} onChange={setRowHeight} items={DENSITIES} />
              <button
                type="button"
                className="btn btn--secondary focusable"
                style={{ height: 26 }}
                title="Materialize: write the current table as a new stored dataset"
                onClick={() => { setDsName(`${snap.datasetName.replace(/\.[a-z]+$/i, '')}_clean`); setSaveDs(true); }}
              >
                <span className="mono" style={{ fontSize: 12, color: 'var(--fg-2)' }}>▤</span>Save as dataset
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--sm focusable"
                onClick={() => setRightOpen((v) => !v)}
                title={rightOpen ? 'Hide recipe panel' : 'Show recipe panel'}
              >
                {rightOpen ? '◨' : '▢'}
              </button>
            </div>

            <div className="ws-hint">
              Keyboard: arrows move focused cell · Shift+F10 opens column menu · Enter/Space selects column
            </div>

            <DataGrid
              columns={columns}
              rows={rows}
              profiles={profiles}
              rowHeight={rowHeight}
              selectedCol={selectedCol}
              onSelectCol={setSelectedCol}
              onColumnMenu={(column, at) => { closeAll(); setColMenu({ column, at }); }}
              onNullSegment={(column, kind, at) => { closeAll(); setNullPop({ column, kind, at }); }}
              sort={snap.sort}
              flashColumn={flash}
            />

            <ResultPanel
              open={resultOpen}
              onToggle={() => setResultOpen((v) => !v)}
              tab={resultTab}
              onTab={(t) => runTerminal(t, selectedCol)}
              result={result}
              column={resultCol}
            />
          </div>

          <div className="splitter" />

          {/* ---- right ---- */}
          <div style={{ opacity: rightOpen ? 1 : 0, display: 'flex', minHeight: 0 }}>
            <RecipeRail
              steps={steps}
              cursor={snap.cursor}
              datasetName={snap.datasetName}
              dirty={snap.dirty}
              onSetCursor={setCursor}
              onSaveWorkflow={() => { setWfName(`${snap.datasetName.replace(/\.[a-z]+$/i, '')}_prep`); setSaveWf(true); }}
            />
          </div>
        </div>
      ) : (
        <Visualize
          columns={columns}
          rows={rows}
          viz={viz}
          setViz={setViz}
          leftOpen={vizLeft}
          rightOpen={vizRight}
          onToggleLeft={() => setVizLeft((v) => !v)}
          onToggleRight={() => setVizRight((v) => !v)}
          onSaveChart={async (spec) => { await api.saveChart(spec); toast(`Chart “${spec.title}” saved to library`); }}
          toast={toast}
        />
      )}

      {/* ---- status bar ---- */}
      <div className="statusbar">
        <span className="statusbar__strong">{fmtCount(rows.length)}</span>
        <span style={{ margin: '0 4px' }}>rows ×</span>
        <span className="statusbar__strong">{columns.length}</span>
        <span style={{ margin: '0 4px' }}>cols</span>
        <span className="statusbar__rule" />
        <span>
          step <span className="statusbar__strong">{snap.cursor + 1}</span> of{' '}
          <span className="statusbar__strong">{steps.length}</span>
        </span>
        <span className="statusbar__rule" />
        <span>
          <span className="statusbar__strong">{fmtBytes(snap.memoryMb)}</span> session
        </span>
        {selectedProfile && (
          <>
            <span className="statusbar__rule" />
            <span>
              {selectedCol}:{' '}
              <span style={{ color: selectedProfile.null > 5 ? 'var(--q-null)' : 'var(--fg-1)' }}>
                {selectedProfile.null.toFixed(1)}% null
              </span>
              {selectedProfile.mismatched > 0 && (
                <span style={{ color: 'var(--q-mismatch)' }}> · {selectedProfile.mismatched.toFixed(1)}% mismatch</span>
              )}
            </span>
          </>
        )}
        <span style={{ flex: 1 }} />
        <span style={{ color: 'var(--fg-3)' }}>UTF-8</span>
        <span className="statusbar__rule" />
        <button
          type="button"
          className="statusbar__health focusable"
          title="Session status — click for details"
          onClick={(e) => { e.stopPropagation(); openSessionPop(); }}
        >
          <span
            className={`dot${health === 'restoring' ? ' dot--pulse' : ''}`}
            style={{ background: health === 'live' ? 'var(--ok)' : health === 'restoring' ? 'var(--accent)' : 'var(--warn)' }}
          />
          <span className="statusbar__strong">{health === 'live' ? 'Live' : health === 'restoring' ? 'Restoring' : 'Idle'}</span>
          <span style={{ color: 'var(--fg-3)', fontSize: 9 }}>▴</span>
        </button>
      </div>

      {/* ================= overlays ================= */}

      {/* dataset switcher */}
      <Popover open={!!dsMenu} at={dsMenu} onClose={() => setDsMenu(null)} width={260}>
        <div className="menu__title">open a dataset</div>
        {datasets.map((d) => (
          <MenuItem
            key={d.id}
            icon={d.glyph}
            label={d.name}
            tag={d.id === snap.datasetId ? 'OPEN' : undefined}
            tagTone="chainable"
            onClick={async () => { setDsMenu(null); await open(d.id); toast(`Session opened on ${d.name}`); }}
          />
        ))}
      </Popover>

      {/* column context menu */}
      <Popover open={!!colMenu} at={colMenu?.at} onClose={() => setColMenu(null)}>
        <div className="menu__title">{colMenu?.column}</div>
        {/* these go through doRun, not execute — a quick sort from the menu is
            still a new operation and must hit the branch-cut guard */}
        <MenuItem icon="↑" label="Sort ascending" onClick={() => { const c = colMenu.column; setColMenu(null); doRun('sort', { column: c, direction: 'ascending', nulls: 'last' }); }} />
        <MenuItem icon="↓" label="Sort descending" onClick={() => { const c = colMenu.column; setColMenu(null); doRun('sort', { column: c, direction: 'descending', nulls: 'last' }); }} />
        <div className="menu__sep" />
        <MenuItem icon="✎" label="Rename column" onClick={() => { setOpPanel({ op: 'rename', column: colMenu.column }); setColMenu(null); }} />
        <MenuItem icon="⤳" label="Cast type…" onClick={() => { setOpPanel({ op: 'cast', column: colMenu.column }); setColMenu(null); }} />
        <MenuItem icon="▽" label="Filter on this column" onClick={() => { setOpPanel({ op: 'filter', column: colMenu.column }); setColMenu(null); }} />
        <MenuItem icon="✕" label="Drop column" onClick={() => { setOpPanel({ op: 'drop', column: colMenu.column }); setColMenu(null); }} />
        <div className="menu__sep" />
        <MenuItem icon="#" label="value_counts" tag="TERM" onClick={() => { const c = colMenu.column; setColMenu(null); runTerminal('value_counts', c); }} />
        <MenuItem icon="▥" label="histogram" tag="TERM" onClick={() => { const c = colMenu.column; setColMenu(null); runTerminal('histogram', c); }} />
      </Popover>

      {/* stage operation menu */}
      <Popover open={!!stageMenu} at={stageMenu?.at} onClose={() => setStageMenu(null)} width={214} maxHeight={330}>
        <div className="menu__title">{stageMenu?.stage}</div>
        {stageMenu &&
          CATALOG[stageMenu.stage].map((op) => (
            <MenuItem
              key={op}
              label={<span className="mono">{op}</span>}
              tag={isTerminal(op) ? 'TERMINAL' : 'CHAIN'}
              tagTone={isTerminal(op) ? 'terminal' : 'chain'}
              onClick={() => {
                setStageMenu(null);
                if (isTerminal(op)) runTerminal(op, selectedCol);
                else setOpPanel({ op, column: selectedCol });
              }}
            />
          ))}
      </Popover>

      {/* null / mismatch quality popover */}
      <Popover open={!!nullPop} at={nullPop?.at} onClose={() => setNullPop(null)} width={286}>
        {nullPop && (
          <>
            <div style={{ padding: '9px 11px', borderBottom: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 500 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: nullPop.kind === 'null' ? 'var(--q-null)' : 'var(--q-mismatch)' }} />
                {nullPop.kind === 'null'
                  ? `${profiles[nullPop.column].null.toFixed(1)}% nulls`
                  : `${profiles[nullPop.column].mismatched.toFixed(1)}% mismatched`}{' '}
                in <span className="mono">{nullPop.column}</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--fg-2)', marginTop: 3 }}>
                {fmtCount(nullPop.kind === 'null' ? profiles[nullPop.column].nullCount : profiles[nullPop.column].mismatchCount)} of{' '}
                {fmtCount(rows.length)} rows{nullPop.kind === 'null' ? ' are empty in this column.' : ' cannot be read as this column’s type.'}
              </div>
            </div>
            <div style={{ padding: 5 }}>
              {nullPop.kind === 'null' ? (
                <>
                  <QuickOp icon="⌾" name="fillna" desc="Replace nulls with mean, median, mode or a constant" onClick={() => { setOpPanel({ op: 'fillna', column: nullPop.column }); setNullPop(null); }} />
                  <QuickOp icon="⊘" name="dropna" desc="Drop the rows that are null in this column" onClick={() => { setOpPanel({ op: 'dropna', column: nullPop.column }); setNullPop(null); }} />
                </>
              ) : (
                <>
                  <QuickOp icon="⤳" name="cast" desc="Coerce unreadable values to null, or keep them" onClick={() => { setOpPanel({ op: 'cast', column: nullPop.column }); setNullPop(null); }} />
                  <QuickOp icon="⇄" name="replace_value" desc="Swap the offending literal for something valid" onClick={() => { setOpPanel({ op: 'replace_value', column: nullPop.column }); setNullPop(null); }} />
                </>
              )}
            </div>
          </>
        )}
      </Popover>

      {/* session status popover */}
      {sessionPop && sessionInfo && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 58 }} onClick={() => setSessionPop(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="pop-in"
            style={{ position: 'fixed', right: 12, bottom: 34, width: 292, background: 'var(--bg-4)', border: '1px solid var(--border-strong)', borderRadius: 9, boxShadow: 'var(--shadow)', overflow: 'hidden' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 13px', borderBottom: '1px solid var(--border)' }}>
              <span className="dot" style={{ width: 8, height: 8, background: 'var(--ok)' }} />
              <span style={{ fontSize: 13, fontWeight: 600 }}>Session {sessionInfo.status}</span>
              <span style={{ flex: 1 }} />
              <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)' }}>GET /session</span>
            </div>
            <div style={{ padding: 5 }}>
              {[
                ['dataset', sessionInfo.dataset],
                ['rows × cols', `${fmtCount(sessionInfo.rowCount)} × ${sessionInfo.colCount}`],
                ['memory', fmtBytes(sessionInfo.memoryMb)],
                ['recipe steps', String(sessionInfo.stepCount)],
                ['started', new Date(sessionInfo.startedAt).toLocaleTimeString()],
                ['ttl', sessionInfo.ttl],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 9px', fontSize: 12 }}>
                  <span style={{ color: 'var(--fg-2)' }}>{k}</span>
                  <span className="mono">{v}</span>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, padding: '9px 12px 12px', borderTop: '1px solid var(--border)' }}>
              <button type="button" className="btn btn--secondary btn--md focusable" style={{ flex: 1, justifyContent: 'center' }} onClick={openSessionPop}>
                ↻ Refresh
              </button>
              <button type="button" className="btn focusable" style={{ height: 30, padding: '0 14px', border: '1px solid var(--border-strong)', color: 'var(--fg-1)' }} onClick={() => { setSessionPop(false); setEndConfirm(true); }}>
                End session
              </button>
            </div>
          </div>
        </div>
      )}

      {/* operation drawer */}
      {opPanel && (
        <OperationDrawer
          op={opPanel.op}
          column={opPanel.column}
          columns={columns}
          busy={busy}
          onCancel={() => setOpPanel(null)}
          onRun={doRun}
        />
      )}

      {/* branch cut confirm */}
      <Dialog open={!!branchCut} onClose={() => setBranchCut(null)} labelledBy="branch-title">
        <div className="sheet__head" style={{ borderBottom: 'none', paddingBottom: 12 }}>
          <span className="sheet__glyph" style={{ background: 'color-mix(in oklab, var(--q-mismatch) 15%, transparent)', color: 'var(--q-mismatch)', fontSize: 16 }}>⚠</span>
          <div id="branch-title" className="sheet__title">
            Cut branch and discard {steps.length - snap.cursor - 1} step
            {steps.length - snap.cursor - 1 === 1 ? '' : 's'}?
          </div>
        </div>
        <div className="sheet__body" style={{ padding: '0 18px 4px' }}>
          Your cursor is parked at step {snap.cursor + 1}. Running{' '}
          <span className="mono" style={{ color: 'var(--fg-0)' }}>{branchCut?.op}</span> here will permanently discard
          every step after it. This cannot be undone.
        </div>
        <div style={{ margin: '12px 18px', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
          {steps.slice(snap.cursor + 1).map((s, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', background: 'color-mix(in oklab, var(--q-mismatch) 6%, transparent)', borderBottom: '1px solid var(--border)' }}>
              <span className="mono" style={{ fontSize: 11, color: 'var(--q-mismatch)', textDecoration: 'line-through' }}>
                {s.op} · {s.detail}
              </span>
            </div>
          ))}
        </div>
        <div className="sheet__foot" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--secondary btn--md focusable" onClick={() => setBranchCut(null)}>Keep steps</button>
          <button
            type="button"
            className="btn btn--danger btn--md focusable"
            onClick={async () => { await truncate(snap.cursor); await execute(branchCut.op, branchCut.params); }}
          >
            Cut branch &amp; run
          </button>
        </div>
      </Dialog>

      {/* save as dataset */}
      <Dialog open={saveDs} onClose={() => setSaveDs(false)} width={500} labelledBy="saveds-title">
        <div className="sheet__head">
          <span className="sheet__glyph" style={{ background: 'var(--t-float-bg)', color: 'var(--t-float)', fontFamily: 'var(--mono)', fontSize: 15 }}>▤</span>
          <div style={{ flex: 1 }}>
            <div id="saveds-title" className="sheet__title">Save as dataset</div>
            <div className="sheet__sub">Materializes the working table as a new immutable dataset.</div>
          </div>
        </div>
        <div className="sheet__body">
          <div className="meta meta--sm" style={{ color: 'var(--fg-3)', marginBottom: 7 }}>Dataset name</div>
          <input
            className="focusable mono"
            value={dsName}
            onChange={(e) => setDsName(e.target.value)}
            spellCheck={false}
            style={{ width: '100%', height: 34, padding: '0 12px', borderRadius: 7, background: 'var(--bg-1)', border: '1px solid var(--border-strong)', color: 'var(--fg-0)', fontSize: 13, outline: 'none' }}
          />
          <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
            <Stat value={`${fmtCount(rows.length)} × ${columns.length}`} label="rows × columns after recipe" />
            <Stat value={`${steps.length} step${steps.length === 1 ? '' : 's'}`} label="recipe baked into the copy" />
          </div>
        </div>
        <div className="sheet__foot">
          <div style={{ flex: 1, fontSize: 11, color: 'var(--fg-3)', lineHeight: 1.5 }}>The source dataset stays untouched.</div>
          <button type="button" className="btn btn--secondary btn--md focusable" onClick={() => setSaveDs(false)}>Cancel</button>
          <button type="button" className={`btn btn--primary btn--md focusable${dsName.trim() ? '' : ' is-disabled'}`} onClick={doMaterialize}>
            Write dataset
          </button>
        </div>
      </Dialog>

      {/* save workflow */}
      <Dialog open={saveWf} onClose={() => setSaveWf(false)} width={520} labelledBy="savewf-title">
        <div className="sheet__head">
          <span className="sheet__glyph" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>⤓</span>
          <div style={{ flex: 1 }}>
            <div id="savewf-title" className="sheet__title">Save workflow</div>
            <div className="sheet__sub">
              Persists the {steps.length} recipe steps as a replayable pipeline — no data is stored.
            </div>
          </div>
        </div>
        <div className="sheet__body">
          <div className="meta meta--sm" style={{ color: 'var(--fg-3)', marginBottom: 7 }}>Workflow name</div>
          <input
            className="focusable mono"
            value={wfName}
            onChange={(e) => setWfName(e.target.value)}
            spellCheck={false}
            style={{ width: '100%', height: 34, padding: '0 12px', borderRadius: 7, background: 'var(--bg-1)', border: '1px solid var(--border-strong)', color: 'var(--fg-0)', fontSize: 13, outline: 'none' }}
          />
          <div className="meta meta--sm" style={{ color: 'var(--fg-3)', margin: '14px 0 7px' }}>Steps · {steps.length}</div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: 'var(--bg-1)', maxHeight: 190, overflowY: 'auto' }}>
            {steps.map((s, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderBottom: '1px solid var(--border)' }}>
                <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)', width: 14 }}>{i + 1}</span>
                <span className="mono" style={{ fontSize: 11, fontWeight: 600, width: 84 }}>{s.op}</span>
                <span className="mono" style={{ flex: 1, fontSize: 11, color: 'var(--fg-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {s.detail}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="sheet__foot">
          <div style={{ flex: 1, fontSize: 11, color: 'var(--fg-3)', lineHeight: 1.5 }}>Reusable across datasets from the Library.</div>
          <button type="button" className="btn btn--secondary btn--md focusable" onClick={() => setSaveWf(false)}>Cancel</button>
          <button type="button" className={`btn btn--primary btn--md focusable${wfName.trim() ? '' : ' is-disabled'}`} onClick={doSaveWorkflow}>
            Save workflow
          </button>
        </div>
      </Dialog>

      {/* end session */}
      <Dialog open={endConfirm} onClose={() => setEndConfirm(false)} width={452} labelledBy="end-title">
        <div className="sheet__head" style={{ borderBottom: 'none', paddingBottom: 10 }}>
          <span className="sheet__glyph" style={{ background: 'color-mix(in oklab, var(--q-mismatch) 16%, transparent)', color: 'var(--q-mismatch)', fontSize: 13 }}>◼</span>
          <div id="end-title" style={{ fontSize: 14, fontWeight: 600 }}>End this session?</div>
        </div>
        <div style={{ padding: '0 18px 12px 59px', fontSize: 12, color: 'var(--fg-1)', lineHeight: 1.55 }}>
          This releases the in-memory dataframe on the backend and frees its{' '}
          <span className="mono" style={{ color: 'var(--fg-0)' }}>{fmtBytes(snap.memoryMb)}</span>. Your saved datasets
          are kept.
        </div>
        {snap.dirty && steps.length > 0 && (
          <div
            style={{
              margin: '0 18px 14px 59px',
              display: 'flex',
              gap: 9,
              padding: '10px 12px',
              borderRadius: 7,
              background: 'color-mix(in oklab, var(--warn) 12%, transparent)',
              border: '1px solid color-mix(in oklab, var(--warn) 35%, transparent)',
            }}
          >
            <span style={{ flex: '0 0 auto', color: 'var(--warn)', fontSize: 13, lineHeight: 1.3 }}>⚠</span>
            <div style={{ fontSize: 12, color: 'var(--fg-1)', lineHeight: 1.55 }}>
              Your <span style={{ color: 'var(--fg-0)' }}>{steps.length} recipe steps aren’t saved automatically.</span>{' '}
              Save the workflow before ending, or you won’t be able to restore this session later.
            </div>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px 16px' }}>
          {snap.dirty && steps.length > 0 && (
            <button
              type="button"
              className="btn btn--primary btn--md focusable"
              onClick={() => { setEndConfirm(false); setWfName(`${snap.datasetName.replace(/\.[a-z]+$/i, '')}_prep`); setSaveWf(true); }}
            >
              <span className="mono" style={{ fontSize: 12 }}>▤</span>Save workflow…
            </button>
          )}
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn--secondary btn--md focusable" onClick={() => setEndConfirm(false)}>Keep working</button>
          <button type="button" className="btn btn--danger-outline btn--md focusable" onClick={doEnd}>
            End {snap.dirty && steps.length > 0 ? 'without saving' : 'session'}
          </button>
        </div>
      </Dialog>
    </div>
  );
}

function QuickOp({ icon, name, desc, onClick }) {
  return (
    <button
      type="button"
      className="menu__item focusable"
      style={{ alignItems: 'flex-start', padding: '7px 8px' }}
      onClick={onClick}
    >
      <span className="menu__icon" style={{ color: 'var(--accent)' }}>{icon}</span>
      <span style={{ flex: 1, textAlign: 'left' }}>
        <span className="mono" style={{ display: 'block', fontSize: 12, color: 'var(--fg-0)' }}>{name}</span>
        <span style={{ display: 'block', fontSize: 11, color: 'var(--fg-2)' }}>{desc}</span>
      </span>
    </button>
  );
}

function Stat({ value, label }) {
  return (
    <div style={{ flex: 1, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-1)', padding: '10px 12px' }}>
      <div className="mono" style={{ fontSize: 15, color: 'var(--fg-0)' }}>{value}</div>
      <div style={{ fontSize: 11, color: 'var(--fg-2)', marginTop: 2 }}>{label}</div>
    </div>
  );
}
