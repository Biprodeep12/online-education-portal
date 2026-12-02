// Who is logged in, plus the one-line message bar ("flash") shown at the top of a page.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);

export function SessionProvider({ children }) {
  const [me, setMe] = useState(undefined); // undefined = still checking
  const [flashMsg, setFlashMsg] = useState(null);

  const refresh = useCallback(() => api('/me').then((d) => setMe(d.user)).catch(() => setMe(null)), []);
  useEffect(() => { refresh(); }, [refresh]);

  // the message belongs to one page path, so it disappears when the user moves on
  const flash = useCallback((msg, type = 'ok', forPath) => {
    setFlashMsg({ msg, type, path: forPath || window.location.pathname, id: Date.now() });
  }, []);

  const logout = useCallback(async () => {
    await api('/logout', { method: 'POST' });
    setMe(null);
  }, []);

  return <Ctx.Provider value={{ me, setMe, refresh, flashMsg, flash, logout }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
