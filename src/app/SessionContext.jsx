import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { api } from '../api/index.js';

/* ============================================================================
   One live session, shared across the app shell.

   A session is a real thing here, not a routing detail: it holds an in-memory
   dataframe, it costs memory, it accumulates an unsaved recipe, and ending it
   throws that recipe away. Overview's "Resume", Library's "Open in workspace"
   and the Canvas' "Commit & open" all hand off through this context.
   ========================================================================= */

const Ctx = createContext(null);

export function SessionProvider({ children }) {
  const [snap, setSnap] = useState(null);          // current dataframe snapshot
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState('idle');    // live | idle | restoring
  const [lastTouched, setLastTouched] = useState(null); // {rowKeys, colKeys} for the cell flash
  const pending = useRef(null);

  const open = useCallback(async (datasetId) => {
    setBusy(true);
    setHealth('restoring');
    try {
      const s = await api.createSession(datasetId);
      setSnap(s);
      setHealth('live');
      return s;
    } finally {
      setBusy(false);
    }
  }, []);

  const openWithWorkflow = useCallback(async (workflowId, datasetId) => {
    setBusy(true);
    setHealth('restoring');
    try {
      const { snapshot, skipped } = await api.replayWorkflow(workflowId, datasetId);
      setSnap(snapshot);
      setHealth('live');
      return { snapshot, skipped };
    } finally {
      setBusy(false);
    }
  }, []);

  const run = useCallback(
    async (op, params) => {
      if (!snap) return null;
      setBusy(true);
      try {
        const res = await api.runOperation(snap.sessionId, { op, params });
        if (res.snapshot) setSnap(res.snapshot);
        /* Mark the touched column so changed cells can flash — this is what
           makes an operation legible rather than a silent table swap. */
        if (res.recorded) {
          const key = params?.column || (params?.columns || params?.by || [])[0] || null;
          setLastTouched({ column: key, at: Date.now() });
        }
        return res;
      } finally {
        setBusy(false);
      }
    },
    [snap]
  );

  const setCursor = useCallback(
    async (index) => {
      if (!snap) return;
      const s = await api.setCursor(snap.sessionId, index);
      setSnap(s);
    },
    [snap]
  );

  const truncate = useCallback(
    async (index) => {
      if (!snap) return;
      const s = await api.truncateFrom(snap.sessionId, index);
      setSnap(s);
    },
    [snap]
  );

  const restore = useCallback(async () => {
    if (!snap) return;
    setHealth('restoring');
    const s = await api.restoreSession(snap.sessionId);
    setSnap(s);
    setHealth('live');
  }, [snap]);

  const end = useCallback(async () => {
    if (!snap) return;
    await api.endSession(snap.sessionId);
    setSnap(null);
    setHealth('idle');
  }, [snap]);

  const value = useMemo(
    () => ({
      snap,
      setSnap,
      busy,
      health,
      lastTouched,
      open,
      openWithWorkflow,
      run,
      setCursor,
      truncate,
      restore,
      end,
      pending,
    }),
    [snap, busy, health, lastTouched, open, openWithWorkflow, run, setCursor, truncate, restore, end]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
