import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from '../api/index.js';

/* ============================================================================
   Client-side demo gate. There is no security here — see README. Its only job
   is to decide which Overview variant you land on and to give the shell a
   name to show.
   ========================================================================= */

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    api
      .getCurrentUser()
      .then((u) => live && setUser(u))
      .catch(() => {})
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);

  const signIn = useCallback(async (username, password) => {
    const u = await api.signIn(username, password);
    setUser(u);
    return u;
  }, []);

  const signUp = useCallback(async (profile) => {
    const u = await api.signUp(profile);
    setUser(u);
    return u;
  }, []);

  const signOut = useCallback(async () => {
    await api.signOut();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, ready, signIn, signUp, signOut }), [user, ready, signIn, signUp, signOut]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

export function RequireAuth({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: 'var(--bg-0)',
          color: 'var(--fg-3)',
          fontFamily: 'var(--mono)',
          fontSize: 12,
        }}
      >
        restoring session…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
