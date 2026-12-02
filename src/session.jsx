// Who is logged in, the short message that pops up after an action ("flash"),
// and the confirm box used before anything that cannot be undone.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);

export function SessionProvider({ children }) {
  const [me, setMe] = useState(undefined); // undefined = still checking
  const [flashMsg, setFlashMsg] = useState(null);
  const [ask, setAsk] = useState(null);
  const answer = useRef(null);

  const refresh = useCallback(() => api('/me').then((d) => setMe(d.user)).catch(() => setMe(null)), []);
  useEffect(() => { refresh(); }, [refresh]);

  // the message belongs to one page path, so it is shown on the page the user lands on
  const flash = useCallback((msg, type = 'ok', forPath) => {
    setFlashMsg({ msg, type, path: forPath || window.location.pathname, id: Date.now() });
  }, []);
  const clearFlash = useCallback(() => setFlashMsg(null), []);

  // await confirm({ title, body, ok, danger }) -> true / false
  const confirm = useCallback((opts) => new Promise((resolve) => {
    answer.current = resolve;
    setAsk(opts);
  }), []);
  const close = useCallback((yes) => {
    answer.current?.(yes);
    answer.current = null;
    setAsk(null);
  }, []);

  const logout = useCallback(async () => {
    await api('/logout', { method: 'POST' });
    setMe(null);
  }, []);

  return (
    <Ctx.Provider value={{ me, setMe, refresh, flashMsg, flash, clearFlash, confirm, logout }}>
      {children}
      {ask && <ConfirmBox {...ask} onClose={close} />}
    </Ctx.Provider>
  );
}

function ConfirmBox({ title, body, ok = 'Confirm', danger = false, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    const cancel = (e) => { e.preventDefault(); onClose(false); };
    d.addEventListener('cancel', cancel);
    return () => d.removeEventListener('cancel', cancel);
  }, [onClose]);
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="confirm-title">
      <h2 id="confirm-title">{title}</h2>
      {body && <div className="confirm-body">{body}</div>}
      <div className="confirm-actions">
        <button type="button" className="btn ghost" onClick={() => onClose(false)}>Go back</button>
        <button type="button" className={`btn${danger ? ' red' : ''}`} id="confirm-ok" onClick={() => onClose(true)} autoFocus>{ok}</button>
      </div>
    </dialog>
  );
}

export const useSession = () => useContext(Ctx);
