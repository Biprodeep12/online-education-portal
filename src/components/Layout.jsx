// Page shell: sidebar for logged-in users, a thin top bar for visitors, and the page header.
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../session.jsx';
import { cap } from '../api.js';
import Icon from './Icon.jsx';

const starts = (...prefixes) => (p) => prefixes.some((x) => p.startsWith(x));

// sidebar groups per role: [group label, [[label, path, icon, isActive], ...]]
function navFor(me) {
  switch (me.role) {
    case 'student':
      return [
        ['Learning', [
          ['My desk', '/dashboard', 'home', (p) => p === '/dashboard'],
          ['Courses', '/courses', 'book', starts('/course', '/learn', '/lesson')],
          ['Timetable', '/classes', 'calendar', starts('/classes')],
        ]],
        ['Results', [
          ['Tests', '/tests', 'check', starts('/test', '/result')],
          ['Progress', '/progress', 'trend', starts('/progress')],
        ]],
        ['Help and account', [
          ['Doubts', '/doubts', 'chat', starts('/doubts')],
          ['Payments', '/payments', 'card', starts('/payments', '/invoice', '/checkout')],
        ]],
      ];
    case 'parent':
      return [
        ['My child', [["Child's report", `/progress/${me.child_id}`, 'user', starts('/progress', '/result')]]],
        ['Account', [
          ['Courses', '/courses', 'book', starts('/course')],
          ['Payments', '/payments', 'card', starts('/payments', '/invoice', '/checkout')],
        ]],
      ];
    case 'teacher':
      return [
        ['Teaching', [
          ['Overview', '/teach', 'grid', (p) => p === '/teach'],
          ['Lessons', '/teach/content', 'file', starts('/teach/content')],
          ['Live classes', '/teach/classes', 'video', starts('/teach/classes')],
          ['Tests', '/teach/tests', 'check', starts('/teach/tests')],
        ]],
        ['Students', [
          ['Doubts', '/teach/doubts', 'chat', starts('/teach/doubts')],
          ['Batch report', '/teach/report', 'table', starts('/teach/report', '/progress', '/result')],
        ]],
      ];
    default:
      return [
        ['Administration', [
          ['Reports', '/admin/reports', 'bars', starts('/admin/reports', '/invoice')],
          ['Users', '/admin/users', 'users', starts('/admin/users')],
          ['Courses', '/admin/courses', 'layers', starts('/admin/courses')],
        ]],
      ];
  }
}

const initials = (name) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

function Sidebar({ me }) {
  const { pathname } = useLocation();
  const { logout } = useSession();
  const navigate = useNavigate();
  const out = async () => {
    await logout();
    navigate('/');
  };
  return (
    <aside className="side">
      <div className="side-in">
        <Link className="brand" to="/"><b>OEP</b><span>Online Education Portal</span></Link>
        <nav>
          {navFor(me).map(([group, items]) => (
            <div className="nav-group" key={group}>
              <span>{group}</span>
              {items.map(([label, to, icon, on]) => (
                <Link key={to + label} to={to} className={on(pathname) ? 'on' : ''}>
                  <Icon name={icon} />
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="who">
          <span className="avatar">{initials(me.name)}</span>
          <div className="who-text"><b>{me.name}</b>{cap(me.role)}</div>
          <button type="button" className="icon-btn" title="Log out" aria-label="Log out" onClick={out}><Icon name="logout" /></button>
        </div>
      </div>
    </aside>
  );
}

function Topbar({ me }) {
  const { pathname } = useLocation();
  const { logout } = useSession();
  return (
    <header className="topbar">
      <Link className="brand" to="/"><b>OEP</b><span>Online Education Portal</span></Link>
      <nav><Link to="/courses" className={pathname.startsWith('/course') ? 'on' : ''}>Courses</Link></nav>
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
    </header>
  );
}

export function Flash() {
  const { flashMsg } = useSession();
  const { pathname } = useLocation();
  if (!flashMsg || flashMsg.path !== pathname) return null;
  return <div className={`flash ${flashMsg.type}`} role="status" key={flashMsg.id}>{flashMsg.msg}</div>;
}

// sticky header row: small crumb, title, one grey line, buttons on the right
export function Page({ crumb, title, sub, actions, children }) {
  return (
    <>
      <Flash />
      {title && (
        <header className="page-head">
          <div>
            {crumb && <div className="crumb">{crumb}</div>}
            <h1>{title}</h1>
            {sub && <p className="sub">{sub}</p>}
          </div>
          {actions && <div className="actions">{actions}</div>}
        </header>
      )}
      {children}
    </>
  );
}

export function Shell({ children, bare = false }) {
  const { me } = useSession();
  if (me && !bare) {
    return (
      <div className="app">
        <Sidebar me={me} />
        <div className="main">
          <main className="wrap">{children}</main>
          <footer>Online Education Portal &middot; ESC591 mini project prototype</footer>
        </div>
      </div>
    );
  }
  return (
    <div className="public">
      <Topbar me={me} />
      <main className="wrap">{children}</main>
      <footer>Online Education Portal &middot; ESC591 mini project prototype</footer>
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
  if (!q.data) return <div className="loading" aria-busy="true">Loading...</div>;
  return children(q.data);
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

export function Stats({ items }) {
  return (
    <div className="stats">
      {items.map(([label, value]) => (
        <div key={label}><b>{value}</b><span>{label}</span></div>
      ))}
    </div>
  );
}

export function Bar({ pct, tone = '' }) {
  return <div className={`bar ${tone}`}><i style={{ width: `${pct || 0}%` }} /></div>;
}
