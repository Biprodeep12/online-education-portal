// Small fetch wrapper for the /api routes. Errors come back as { error } with a status code.
import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `Request failed (${status})`);
    this.status = status;
    this.body = body || {};
  }
}

export async function api(path, { method = 'GET', body, form } = {}) {
  const opts = { method, credentials: 'same-origin', headers: {} };
  if (form) opts.body = form; // FormData for file uploads
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

// loads a GET route for a page; reload() fetches it again after a change
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const load = useCallback(() => {
    if (!path) return;
    setState((s) => ({ ...s, loading: true }));
    api(path)
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error) => setState({ data: null, error, loading: false }));
  }, [path]);
  useEffect(load, [load]);
  return { ...state, reload: load };
}

// ---------------------------------------------------------------- display helpers
const pad = (n) => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toDate(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}

// "04 Dec 2026, 05:00 PM"
export function nice(s) {
  const d = toDate(s);
  if (!d) return '';
  const h = d.getHours() % 12 || 12;
  return `${pad(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}, ${pad(h)}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

export const rupees = (v) => `Rs. ${Number(v || 0).toLocaleString('en-IN')}`;
export const inr = (v) => (v ? rupees(v) : 'Free');
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// "05:00 PM"
export function clock(s) {
  const d = toDate(s);
  if (!d) return '';
  const h = d.getHours() % 12 || 12;
  return `${pad(h)}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// "Today", "Tomorrow", "Yesterday" or "Fri 04 Dec"
export function dayName(s, at = new Date()) {
  const d = toDate(s);
  if (!d) return '';
  const diff = Math.round((new Date(dayKey(d)) - new Date(dayKey(at))) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return `${DAY[d.getDay()]} ${pad(d.getDate())} ${MON[d.getMonth()]}`;
}

export const sameDay = (a, b) => {
  const x = toDate(a);
  const y = toDate(b);
  return !!x && !!y && dayKey(x) === dayKey(y);
};

// "in 2 h 05 min", "in 3 days", "started 5 min ago"
export function until(s, at = new Date()) {
  const d = toDate(s);
  if (!d) return '';
  const mins = Math.round((d - at) / 60000);
  const abs = Math.abs(mins);
  let txt;
  if (abs < 60) txt = `${abs} min`;
  else if (abs < 24 * 60) txt = `${Math.floor(abs / 60)} h${abs % 60 ? ` ${pad(abs % 60)} min` : ''}`;
  else {
    const days = Math.round(abs / 1440);
    txt = `${days} day${days === 1 ? '' : 's'}`;
  }
  return mins >= 0 ? `in ${txt}` : `${txt} ago`;
}

export const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

// value kept in localStorage, so a filter is still set when the user comes back
export function useSaved(key, initial) {
  const [v, setV] = useState(() => {
    try {
      const s = localStorage.getItem(`oep:${key}`);
      return s === null ? initial : JSON.parse(s);
    } catch {
      return initial;
    }
  });
  const set = useCallback((x) => {
    setV(x);
    try { localStorage.setItem(`oep:${key}`, JSON.stringify(x)); } catch { /* private mode */ }
  }, [key]);
  return [v, set];
}

// re-renders every `ms` so countdowns stay current
export function useNow(ms = 30000) {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return t;
}
