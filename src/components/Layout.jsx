// Page frame and the small building blocks every page uses.
// Logged-in users get a top bar with the few menu items of their role; visitors get a lighter bar.
import { Children, cloneElement, isValidElement, useEffect } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../session.jsx';
import { cap } from '../api.js';
import Icon from './Icon.jsx';

const starts = (...prefixes) => (p) => prefixes.some((x) => p.startsWith(x));

// top menu per role: [label, path, isActive]
function navFor(me) {
  if (me.role === 'student') {
    return [
      ['Home', '/dashboard', (p) => p === '/dashboard'],
      ['Courses', '/course', starts('/course', '/learn', '/lesson', '/checkout', '/invoice')],
      ['Classes', '/classes', starts('/classes')],
      ['Tests', '/tests', starts('/test', '/result')],
      ['Doubts', '/doubts', starts('/doubts')],
      ['Progress', '/progress', starts('/progress')],
    ];
  }
  if (me.role === 'teacher') {
    return [
      ['Lessons', '/teach', (p) => p === '/teach'],
      ['Live classes', '/teach/classes', starts('/teach/classes')],
      ['Tests', '/teach/tests', starts('/teach/tests')],
      ['Doubts', '/teach/doubts', starts('/teach/doubts')],
    ];
  }
  return [
    ['Users', '/admin/users', starts('/admin/users')],
    ['Courses', '/admin/courses', starts('/admin/courses')],
  ];
}

export function Brand({ to = '/' }) {
  return (
    <Link className="brand" to={to} aria-label="Online Education Portal, home">
      <span className="brand-mark" aria-hidden="true">O</span>
      <span className="brand-name">Online Education Portal</span>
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
            <Link key={label} to={to === '/course' ? '/courses' : to} className={on(pathname) ? 'on' : ''} aria-current={on(pathname) ? 'page' : undefined}>{label}</Link>
          ))}
        </nav>
        <div className="me">
          <span className="avatar" aria-hidden="true">{me.name[0]}</span>
          <span className="me-text"><b>{me.name.split(' ')[0]}</b><small>{cap(me.role)}</small></span>
          <button type="button" className="icon-btn" title="Log out" aria-label="Log out" onClick={out}><Icon name="logout" size={18} /></button>
        </div>
      </div>
    </header>
  );
}

function PublicBar({ me }) {
  return (
    <header className="appbar public">
      <div className="appbar-in">
        <Brand />
        <div className="me">
          <Link className="link" to="/courses">Courses</Link>
          {me ? <Link className="btn small" to="/dashboard">My account</Link> : (
            <>
              <Link className="link" to="/login">Log in</Link>
              <Link className="btn small" to="/register">Sign up</Link>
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

// back: [label, path] shown as a small link above the title
export function Page({ back, title, sub, actions, children, narrow = false }) {
  return (
    <div className={narrow ? 'narrow' : undefined}>
      <Flash />
      {title && (
        <header className="page-head">
          <div>
            {back && <Link className="back" to={back[1]}><Icon name="left" size={14} />{back[0]}</Link>}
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
  const inside = me && !bare;
  return (
    <div className={inside ? 'app' : 'app public'}>
      <a className="skip" href="#main">Skip to content</a>
      {inside ? <AppBar me={me} /> : !bare && <PublicBar me={me} />}
      <main className={bare ? 'bare' : 'wrap'} id="main">{children}</main>
      {!bare && <footer><span>Online Education Portal</span><span>ESC591 mini project prototype</span></footer>}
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
    <div className="error-page" data-status={status}>
      <Page title={msg} sub={`Error ${status}`}>
        <p><Link className="btn ghost" to="/">Back to the home page</Link></p>
      </Page>
    </div>
  );
}

export function Tag({ kind = '', children }) {
  return <span className={`tag ${kind}`}>{children}</span>;
}

// a white card with an optional heading row; `tools` sit on the right of the heading
export function Card({ title, tools, children, className = '', flush = false }) {
  return (
    <section className={`card${flush ? ' flush' : ''} ${className}`}>
      {(title || tools) && (
        <div className="card-head">
          {title && <h2>{title}</h2>}
          {tools && <div className="card-tools">{tools}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ icon = 'book', title, children }) {
  return (
    <div className="empty">
      <span className="empty-ic"><Icon name={icon} size={26} /></span>
      <b>{title}</b>
      {children && <div>{children}</div>}
    </div>
  );
}

// one progress bar with an optional label on the left and the value on the right
export function Meter({ label, value, pct, tone = '' }) {
  const p = Math.max(0, Math.min(100, pct || 0));
  return (
    <div className={`meter ${tone}`}>
      {(label || value !== undefined) && (
        <div className="meter-top">
          {label && <span>{label}</span>}
          {value !== undefined && <b>{value}</b>}
        </div>
      )}
      <span className="meter-track" role="img" aria-label={`${label || 'Progress'} ${p}%`}><i style={{ width: `${p}%` }} /></span>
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
