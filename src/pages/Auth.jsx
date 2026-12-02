// FR-1 Register (two steps with OTP) and log in, plus the public welcome page.
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Brand, Field, Flash, Load, Page, focusFirstError, validate } from '../components/Layout.jsx';
import { CourseCard } from '../components/Course.jsx';
import Icon from '../components/Icon.jsx';

export const roleHome = (u) => ({ admin: '/admin/users', teacher: '/teach', student: '/dashboard' }[u.role]);

export function Home() {
  const { me } = useSession();
  const q = useApi('/courses?featured=1&limit=4');
  return (
    <Page>
      <section className="hero page-head" aria-labelledby="hero-h">
        <div className="hero-text">
          <p className="eyebrow">For Classes 9 to 12</p>
          <h1 id="hero-h">Your lessons, live classes and tests in one place.</h1>
          <p className="lede">Watch a lesson, join your teacher's class, write the weekly test and ask a doubt,
            all from the same account. Your progress report shows which topics need another look.</p>
          <div className="actions">
            {me ? <Link className="btn big" to="/dashboard">Go to my account</Link> : <Link className="btn big" to="/register">Create a free account</Link>}
            <Link className="btn ghost big" to="/courses">Browse courses</Link>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="art-card a1"><span className="cover math"><span className="cover-class">10</span><span className="cover-sub">Mathematics</span></span><i /><i /></div>
          <div className="art-card a2"><b>Unit Test 2</b><span className="art-timer">04:12</span><i /><i /></div>
          <div className="art-card a3"><b>Progress</b><span className="art-bar"><i style={{ width: '72%' }} /></span><span className="art-bar"><i style={{ width: '45%' }} /></span></div>
        </div>
      </section>

      <section className="features" aria-label="What you can do">
        <div><span className="feat-ic"><Icon name="book" size={22} /></span><h3>Learn at your pace</h3><p>Recorded lessons and notes for every chapter. Mark each one done as you go.</p></div>
        <div><span className="feat-ic"><Icon name="live" size={22} /></span><h3>Join live classes</h3><p>Your teacher's class opens ten minutes early. Joining marks you present.</p></div>
        <div><span className="feat-ic"><Icon name="pencil" size={22} /></span><h3>Test yourself</h3><p>Timed tests with solutions, and a report of the topics you should revise.</p></div>
      </section>

      <div className="section-head"><h2>Courses open now</h2><Link to="/courses">See all courses</Link></div>
      <Load q={q}>{(d) => <div className="course-grid">{d.courses.map((c) => <CourseCard key={c.id} c={c} />)}</div>}</Load>
    </Page>
  );
}

// two-column frame for the sign-in pages: product on the left, the form on the right
function AuthFrame({ children, side }) {
  return (
    <div className="auth">
      <aside className="auth-side">
        <Brand />
        <div>
          <h2>Learn, practise and ask, in one place.</h2>
          <p>{side || 'Lessons, live classes, timed tests and a doubt desk for students of Classes 9 to 12.'}</p>
        </div>
        <ul>
          <li><Icon name="check" /> Recorded lessons and notes</li>
          <li><Icon name="check" /> Live classes with attendance</li>
          <li><Icon name="check" /> Tests with solutions and a progress report</li>
        </ul>
      </aside>
      <div className="auth-main">
        <Flash />
        <div className="panel">{children}</div>
      </div>
    </div>
  );
}

const DEMO = [
  ['Student', 'riya@oep.test', 'riya123'],
  ['Teacher', 'rahul@oep.test', 'teach123'],
  ['Admin', 'admin@oep.test', 'admin123'],
];

export function Login() {
  const { me, setMe } = useSession();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [f, setF] = useState({ ident: '', password: '' });
  const [errs, setErrs] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (me) return <Navigate to={roleHome(me)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    const v = validate(f, { ident: (x) => (x ? '' : 'Enter your email or mobile number.'), password: (x) => (x ? '' : 'Enter your password.') });
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(e.currentTarget, v);
    setBusy(true);
    try {
      const { user } = await api('/login', { method: 'POST', body: f });
      setMe(user);
      const next = params.get('next');
      navigate(next && next.startsWith('/') ? next : roleHome(user));
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };
  return (
    <AuthFrame>
      <h1>Welcome back</h1>
      <p className="lead">Log in with the email or mobile number you registered with.</p>
      {err && <div className="note error" role="alert">{err}</div>}
      <form onSubmit={submit} noValidate>
        <Field id="ident" label="Email or mobile" error={errs.ident}>
          <input name="ident" autoComplete="username" autoFocus value={f.ident} onChange={(e) => setF({ ...f, ident: e.target.value })} />
        </Field>
        <Field id="password" label="Password" error={errs.password}>
          <input name="password" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        <button className={`btn big full${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Log in</button>
      </form>
      <p className="switch">New here? <Link to="/register">Create an account</Link></p>
      <div className="demo">
        <b>Demo accounts</b>
        {DEMO.map(([r, e, p]) => (
          <button type="button" key={r} onClick={() => setF({ ident: e, password: p })}><span>{r}</span>{e}</button>
        ))}
      </div>
    </AuthFrame>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Register() {
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', email: '', mobile: '', class_level: '10', board: 'CBSE', password: '' });
  const [errs, setErrs] = useState({});
  const [server, setServer] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = validate(f, {
      name: (x) => (x.length >= 3 ? '' : 'Write your full name.'),
      email: (x) => (EMAIL.test(x) ? '' : 'Enter a valid email address.'),
      mobile: (x) => (/^\d{10}$/.test(x) ? '' : 'Mobile number must be 10 digits.'),
      password: (x) => (x.length >= 6 ? '' : 'Use at least 6 characters.'),
    });
    setErrs(v);
    setServer('');
    if (Object.keys(v).length) return focusFirstError(form, v);
    setBusy(true);
    try {
      await api('/register', { method: 'POST', body: f });
      navigate('/verify');
    } catch (ex) {
      setServer(ex.message);
      setBusy(false);
    }
  };
  return (
    <AuthFrame side="Create a student account in two short steps. Teachers are added by the portal administrator.">
      <p className="step">Step 1 of 2</p>
      <h1>Create your account</h1>
      <p className="lead">We will send a one-time code to your mobile to confirm it is yours.</p>
      {server && <div className="note error" role="alert">{server}</div>}
      <form onSubmit={submit} id="reg" noValidate>
        <Field id="name" label="Full name" error={errs.name}><input name="name" autoComplete="name" value={f.name} onChange={set('name')} /></Field>
        <div className="row">
          <Field id="email" label="Email" error={errs.email}><input name="email" type="email" autoComplete="email" value={f.email} onChange={set('email')} /></Field>
          <Field id="mobile" label="Mobile" hint="10 digits" error={errs.mobile}>
            <input name="mobile" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={f.mobile} onChange={set('mobile')} />
          </Field>
        </div>
        <div className="row">
          <Field id="cls" label="Class"><select name="class_level" value={f.class_level} onChange={set('class_level')}>{['9', '10', '11', '12'].map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field id="board" label="Board"><select name="board" value={f.board} onChange={set('board')}>{['CBSE', 'ICSE', 'WBCHSE'].map((b) => <option key={b}>{b}</option>)}</select></Field>
        </div>
        <Field id="pw" label="Password" hint="6 or more characters" error={errs.password}>
          <input name="password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} />
        </Field>
        <button className={`btn big full${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Send the code</button>
      </form>
      <p className="switch">Already registered? <Link to="/login">Log in</Link></p>
    </AuthFrame>
  );
}

export function Verify() {
  const { setMe, flash } = useSession();
  const navigate = useNavigate();
  const [p, setP] = useState(null);
  const [otp, setOtp] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/register/pending').then(setP).catch(() => navigate('/register', { replace: true })); }, [navigate]);
  if (!p) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp)) return setErr('The code has 6 digits.');
    setBusy(true);
    try {
      const d = await api('/register/verify', { method: 'POST', body: { otp } });
      setMe(d.user);
      flash(d.message, 'ok', '/dashboard');
      navigate('/dashboard');
    } catch (ex) {
      setBusy(false);
      if (ex.status === 410) {
        flash(ex.message, 'error', '/register');
        navigate('/register');
      } else setErr(ex.message);
    }
  };
  return (
    <AuthFrame>
      <p className="step">Step 2 of 2</p>
      <h1>Enter the code</h1>
      <p className="lead">We sent a 6 digit code to <b>{p.mobile}</b>. It works for {p.valid_min} minutes.</p>
      <div className="note warn" id="demo-sms">Demo SMS: your OEP code is <b id="otp-code">{p.otp}</b></div>
      <form onSubmit={submit} noValidate>
        <Field id="otp" label="Code" error={err}>
          <input name="otp" className="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={otp}
            onChange={(e) => { setOtp(e.target.value.replace(/\D/g, '')); setErr(''); }} />
        </Field>
        <button className={`btn big full${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Verify and start</button>
      </form>
      <p className="switch">Wrong details? <Link to="/register">Start again</Link></p>
    </AuthFrame>
  );
}
