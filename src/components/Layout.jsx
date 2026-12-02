// Page frame and the small building blocks every page uses.
// Logged-in users get a top bar with the menu of their role; visitors get a lighter bar.
import { Children, cloneElement, isValidElement, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../session.jsx';
import { cap } from '../api.js';
import Icon from './Icon.jsx';

const starts = (...prefixes) => (p) => prefixes.some((x) => p.startsWith(x));

// top menu per role: [label, path, isActive]
function navFor(me) {
  switch (me.role) {
    case 'student':
      return [
        ['Desk', '/dashboard', (p) => p === '/dashboard'],
        ['Courses', '/courses', starts('/course', '/learn', '/lesson', '/checkout')],
        ['Timetable', '/classes', starts('/classes')],
        ['Tests', '/tests', starts('/test', '/result')],
        ['Progress', '/progress', starts('/progress')],
        ['Doubts', '/doubts', starts('/doubts')],
        ['Payments', '/payments', starts('/payments', '/invoice')],
      ];
    case 'parent':
      return [
        ["Child's report", `/progress/${me.child_id}`, starts('/progress', '/result')],
        ['Courses', '/courses', starts('/course', '/checkout')],
        ['Payments', '/payments', starts('/payments', '/invoice')],
      ];
    case 'teacher':
      return [
        ['Overview', '/teach', (p) => p === '/teach'],
        ['Lessons', '/teach/content', starts('/teach/content')],
        ['Live classes', '/teach/classes', starts('/teach/classes')],
        ['Tests', '/teach/tests', starts('/teach/tests')],
        ['Doubts', '/teach/doubts', starts('/teach/doubts')],
        ['Batch report', '/teach/report', starts('/teach/report', '/progress', '/result')],
      ];
    default:
      return [
        ['Reports', '/admin/reports', starts('/admin/reports', '/invoice')],
        ['Users', '/admin/users', starts('/admin/users')],
        ['Courses', '/admin/courses', starts('/admin/courses')],
      ];
  }
}

function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Online Education Portal, home">
      <b>OEP</b><span>Online Education Portal</span>
    </Link>
  );
}

function AppBar({ me }) {
  const { pathname } = useLocation();
  const { logout } = useSession();
  const navigate = useNavigate();
  const out = async () => {
    await logout();
    navigate('/');
  };
  return (
    <header className="appbar">
      <div className="appbar-in">
        <Brand />
        <nav className="mainnav" aria-label="Main">
          {navFor(me).map(([label, to, on]) => (
            <Link key={to + label} to={to} className={on(pathname) ? 'on' : ''} aria-current={on(pathname) ? 'page' : undefined}>{label}</Link>
          ))}
        </nav>
        <div className="me">
          <span className="me-text"><b>{me.name}</b><small>{cap(me.role)}</small></span>
          <button type="button" className="icon-btn" title="Log out" aria-label="Log out" onClick={out}><Icon name="logout" /></button>
        </div>
      </div>
    </header>
  );
}

function PublicBar({ me }) {
  const { pathname } = useLocation();
  const { logout } = useSession();
  return (
    <header className="appbar">
      <div className="appbar-in">
        <Brand />
        <nav className="mainnav" aria-label="Main">
          <Link to="/courses" className={pathname.startsWith('/course') ? 'on' : ''}>Courses</Link>
        </nav>
        <div className="me">
          {me ? (
            <>
              <Link className="btn small" to="/dashboard">My account</Link>
              <button type="button" className="btn ghost small" onClick={logout}>Log out</button>
            </>
          ) : (
            <>
              <Link className="btn ghost small" to="/login">Log in</Link>
              <Link className="btn small" to="/register">Register</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

// message after an action; stays 6 s (errors until closed) and only on the page it was meant for
export function Flash() {
  const { flashMsg, clearFlash } = useSession();
  const { pathname } = useLocation();
  const show = flashMsg && flashMsg.path === pathname;
  useEffect(() => {
    if (!show || flashMsg.type === 'error') return undefined;
    const t = setTimeout(clearFlash, 6000);
    return () => clearTimeout(t);
  }, [show, flashMsg, clearFlash]);
  if (!show) return null;
  return (
    <div className="toasts" aria-live="polite">
      <div className={`flash ${flashMsg.type}`} role={flashMsg.type === 'error' ? 'alert' : 'status'} key={flashMsg.id}>
        <span>{flashMsg.msg}</span>
        <button type="button" className="toast-x" aria-label="Dismiss" onClick={clearFlash}><Icon name="x" size={14} /></button>
      </div>
    </div>
  );
}

// crumb: a string, or a list of [label, path] pairs ending with the current page's label
function Crumbs({ crumb }) {
  if (!crumb) return null;
  if (!Array.isArray(crumb)) return <div className="crumb">{crumb}</div>;
  return (
    <nav className="crumb" aria-label="Breadcrumb">
      {crumb.map((c, i) => {
        const [label, to] = Array.isArray(c) ? c : [c];
        return (
          <span key={i}>
            {to ? <Link to={to}>{label}</Link> : label}
            {i < crumb.length - 1 && <span className="sep" aria-hidden="true">/</span>}
          </span>
        );
      })}
    </nav>
  );
}

export function Page({ crumb, title, sub, actions, children, narrow = false }) {
  return (
    <div className={narrow ? 'narrow' : undefined}>
      <Flash />
      {title && (
        <header className="page-head">
          <div className="page-title">
            <Crumbs crumb={crumb} />
            <h1>{title}</h1>
            {sub && <p className="sub">{sub}</p>}
          </div>
          {actions && <div className="actions">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  );
}

export function Shell({ children, bare = false }) {
  const { me } = useSession();
  return (
    <div className={me && !bare ? 'app' : 'app public'}>
      <a className="skip" href="#main">Skip to content</a>
      {me && !bare ? <AppBar me={me} /> : <PublicBar me={me} />}
      <main className="wrap" id="main">{children}</main>
      <footer><span>Online Education Portal</span><span>ESC591 mini project prototype</span></footer>
    </div>
  );
}

// shows a page once its data has loaded; 401 sends the visitor to the login page
export function Load({ q, children }) {
  const { pathname, search } = useLocation();
  if (q.error) {
    if (q.error.status === 401) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
    return <ErrorView status={q.error.status} msg={q.error.message} />;
  }
  if (!q.data) return <Loading />;
  return children(q.data);
}

export function Loading({ label = 'Loading' }) {
  return (
    <div className="loading" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      <i /><i /><i />
    </div>
  );
}

export function ErrorView({ status = 404, msg = 'That page or record does not exist.' }) {
  return (
    <Page crumb={`Error ${status}`} title={msg}>
      <p><Link to="/">Back to the home page</Link></p>
    </Page>
  );
}

export function Tag({ kind = '', children }) {
  return <span className={`tag ${kind}`}>{children}</span>;
}

// a white section with an optional heading row; `tools` sit on the right of the heading
export function Block({ title, tools, children, className = '', id, flush = false }) {
  return (
    <section className={`block ${flush ? 'flush ' : ''}${className}`} id={id} aria-labelledby={title && id ? `${id}-h` : undefined}>
      {(title || tools) && (
        <div className="block-head">
          {title && <h2 id={id ? `${id}-h` : undefined}>{title}</h2>}
          {tools && <div className="block-tools">{tools}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <b>{title}</b>
      {children && <div>{children}</div>}
    </div>
  );
}

// one horizontal bar with the label on the left and the value on the right
export function Meter({ label, value, pct, tone = '', title }) {
  return (
    <div className={`meter ${tone}`} title={title}>
      {label && <span className="meter-label">{label}</span>}
      <span className="meter-track" role="img" aria-label={`${label || ''} ${pct ?? 0}%`}>
        <i style={{ width: `${Math.max(0, Math.min(100, pct || 0))}%` }} />
      </span>
      {value !== undefined && <span className="meter-value">{value}</span>}
    </div>
  );
}

// row of filter tabs: options = [[value, label, count?], ...]
export function Seg({ value, options, onChange, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, l, n]) => (
        <button key={v || 'all'} type="button" aria-pressed={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {l}{n !== undefined && <span className="count">{n}</span>}
        </button>
      ))}
    </div>
  );
}

// label + control + inline error; the control gets the aria attributes it needs
export function Field({ id, label, hint, error, children, className = '' }) {
  const kids = Children.map(children, (c) => (isValidElement(c) && ['input', 'select', 'textarea'].includes(c.type)
    ? cloneElement(c, {
      id,
      'aria-invalid': error ? 'true' : undefined,
      'aria-describedby': [error && `${id}-err`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined,
    })
    : c));
  return (
    <div className={`field${error ? ' has-err' : ''} ${className}`}>
      <label htmlFor={id}>{label}</label>
      {kids}
      {hint && !error && <small className="hint" id={`${id}-hint`}>{hint}</small>}
      {error && <small className="err" id={`${id}-err`}>{error}</small>}
    </div>
  );
}

// checks a form before it is sent: rules = { name: (value, all) => message or '' }
export function validate(values, rules) {
  const errs = {};
  for (const [k, rule] of Object.entries(rules)) {
    const m = rule(String(values[k] ?? '').trim(), values);
    if (m) errs[k] = m;
  }
  return errs;
}

export function focusFirstError(form, errs) {
  const first = Object.keys(errs)[0];
  if (first) form.querySelector(`[name="${first}"]`)?.focus();
}

// sorting for tables: columns = { key: (row) => value }
export function useSort(rows, columns, start = [Object.keys(columns)[0], 'asc']) {
  const [[key, dir], setSort] = useState(start);
  const sorted = useMemo(() => {
    const get = columns[key];
    const out = [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      if (x === y) return 0;
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * (dir === 'asc' ? 1 : -1);
    });
    return out;
  }, [rows, columns, key, dir]);
  const th = (k, label, cls = '') => (
    <th className={cls} aria-sort={key === k ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="sort" onClick={() => setSort([k, key === k && dir === 'asc' ? 'desc' : 'asc'])}>
        {label}<Icon name={key === k && dir === 'desc' ? 'down' : 'up'} size={12} />
      </button>
    </th>
  );
  return [sorted, th];
}

export function usePages(rows, size = 10) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const cur = Math.min(page, pages - 1);
  const slice = rows.slice(cur * size, cur * size + size);
  const pager = rows.length > size ? (
    <div className="pager">
      <span>{cur * size + 1} to {Math.min(rows.length, cur * size + size)} of {rows.length}</span>
      <button type="button" className="icon-btn" aria-label="Previous page" disabled={cur === 0} onClick={() => setPage(cur - 1)}><Icon name="left" /></button>
      <button type="button" className="icon-btn" aria-label="Next page" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}><Icon name="right" /></button>
    </div>
  ) : null;
  return [slice, pager, setPage];
}

export function SearchBox({ value, onChange, placeholder, label = 'Search', name = 'q', id = 'search' }) {
  return (
    <div className="searchbox">
      <Icon name="search" />
      <input id={id} name={name} type="search" value={value} placeholder={placeholder} aria-label={label} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
