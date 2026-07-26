import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { api } from '../api/index.js';
import { SessionProvider } from './SessionContext.jsx';
import CommandPalette from './CommandPalette.jsx';
import { Toast } from '../components/ui.jsx';
import { useToast } from '../lib/hooks.js';
import './shell.css';

/* Shell-level services every app screen can reach: the catalog of datasets and
   workflows, a toast channel, and the ⌘K palette. */
const ShellCtx = createContext(null);
export const useShell = () => useContext(ShellCtx);

export default function AppLayout() {
  const [datasets, setDatasets] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteOp, setPaletteOp] = useState(null);
  const [toast, pushToast] = useToast();

  const refresh = useCallback(async () => {
    const [d, w] = await Promise.all([api.listDatasets(), api.listWorkflows()]);
    setDatasets(d);
    setWorkflows(w);
    return { datasets: d, workflows: w };
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const value = useMemo(
    () => ({
      datasets,
      workflows,
      refresh,
      toast: pushToast,
      openPalette: () => setPaletteOpen(true),
      /* Workspace subscribes to this so a palette-launched operation opens the
         real operation drawer rather than duplicating its logic here. */
      paletteOp,
      clearPaletteOp: () => setPaletteOp(null),
    }),
    [datasets, workflows, refresh, pushToast, paletteOp]
  );

  return (
    <ShellCtx.Provider value={value}>
      <SessionProvider>
        <Outlet />
        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          datasets={datasets}
          workflows={workflows}
          onRunOp={(op) => setPaletteOp({ op, at: Date.now() })}
        />
        <Toast message={toast} />
      </SessionProvider>
    </ShellCtx.Provider>
  );
}
