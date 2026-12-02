// FR-1 Register (two steps with OTP) and log in, plus the public home page.
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, inr, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Field, Flash, Load, Page, Seg, focusFirstError, validate } from '../components/Layout.jsx';

const roleHome = (u) => ({ admin: '/admin/reports', teacher: '/teach', parent: `/progress/${u.child_id}`, student: '/dashboard' }[u.role]);

export function CourseRow({ c, to, right }) {
  return (
    <div className="course">
      <div className="cls">{c.class_level}<small>Class</small></div>
      <div>
        <h3><Link to={to || `/course/${c.id}`}>{c.title}</Link></h3>
        <div className="meta">{c.board} &middot; {c.subject} &middot; {c.teacher || 'Teacher to be assigned'}</div>
        {c.description && <div className="desc">{c.description}</div>}
      </div>
      {right !== undefined ? right : <div className={`price${c.fee ? '' : ' free'}`}>{inr(c.fee)}</div>}
    </div>
  );
}

export function Home() {
  const { me } = useSession();
  const q = useApi('/courses?featured=1&limit=4');
  return (
    <Page>
      <section className="hero page-head" aria-labelledby="hero-h">
        <div>
          <div className="eyebrow">Classes 9 to 12 &middot; CBSE, ICSE, WBCHSE</div>
          <h1 id="hero-h">Learn at home, ask anything, and see exactly where you stand.</h1>
          <p className="lede">Recorded lessons and notes, live classes with your teacher, timed tests with solutions,
            a doubt desk, and one progress report that parents can read too.</p>
          <div className="actions">
            <Link className="btn" to="/courses">Browse courses</Link>
            {!me && <Link className="btn ghost" to="/register">Create an account</Link>}
          </div>
        </div>
        <ol className="steps" aria-label="How it works">
          <li>Find your class, board and subject</li>
          <li>Enrol free, or pay once for a paid course</li>
          <li>Watch lessons, read notes, mark them done</li>
          <li>Join the live class when it starts</li>
          <li>Write the test before the timer runs out</li>
          <li>Post a doubt, get an answer from the teacher</li>
          <li>Check the report, find the weak topics</li>
        </ol>
      </section>
      <div className="block-head"><h2>Courses open now</h2><Link to="/courses">All courses</Link></div>
      <div className="block">
        <Load q={q}>{(d) => d.courses.map((c) => <CourseRow key={c.id} c={c} />)}</Load>
      </div>
    </Page>
  );
}

const DEMO = [
  ['Student', 'riya@oep.test', 'riya123'],
  ['Parent', 'sudipta@oep.test', 'parent123'],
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
    <div className="auth">
      <Flash />
      <div className="panel">
        <h1>Log in</h1>
        <p className="lead">Use the email or mobile number you registered with.</p>
        {err && <div className="note error" role="alert">{err}</div>}
        <form onSubmit={submit} noValidate style={{ marginTop: err ? 16 : 0 }}>
          <Field id="ident" label="Email or mobile" error={errs.ident}>
            <input name="ident" autoComplete="username" autoFocus value={f.ident} onChange={(e) => setF({ ...f, ident: e.target.value })} />
          </Field>
          <Field id="password" label="Password" error={errs.password}>
            <input name="password" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </Field>
          <div className="form-actions"><button className={`btn full${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Log in</button></div>
        </form>
        <details className="demo" open>
          <summary>Demo accounts</summary>
          <table className="plain">
            <tbody>
              {DEMO.map(([r, e, p]) => (
                <tr key={r}><td>{r}</td><td>{e}</td><td>{p}</td>
                  <td className="num"><button type="button" onClick={() => setF({ ident: e, password: p })}>Use</button></td></tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>
      <p className="aside">New here? <Link to="/register">Create an account</Link></p>
    </div>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Register() {
  const navigate = useNavigate();
  const [f, setF] = useState({ role: 'student', name: '', email: '', mobile: '', class_level: '10', board: 'CBSE', child_email: '', password: '' });
  const [errs, setErrs] = useState({});
  const [server, setServer] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = validate(f, {
      name: (x) => (x.length >= 3 ? '' : 'Write your full name.'),
      email: (x) => (EMAIL.test(x) ? '' : 'Enter a valid email address.'),
      mobile: (x) => (/^\d{10}$/.test(x) ? '' : 'Mobile number must be 10 digits.'),
      child_email: (x, all) => (all.role === 'parent' && !EMAIL.test(x) ? "Enter your child's registered email." : ''),
      password: (x) => (x.length >= 6 ? '' : 'Use at least 6 characters.'),
    });
    setErrs(v);
    setServer([]);
    if (Object.keys(v).length) return focusFirstError(form, v);
    setBusy(true);
    try {
      await api('/register', { method: 'POST', body: f });
      navigate('/verify');
    } catch (ex) {
      setServer(ex.body.errors || [ex.message]);
      setBusy(false);
    }
  };
  return (
    <div className="auth wide">
      <div className="panel">
        <div className="stepper" aria-label="Step 1 of 2"><span className="on">1. Your details</span><span>2. Verify with OTP</span></div>
        <h1>Create your account</h1>
        <p className="lead">Teachers and administrators are added by the portal administrator.</p>
        {server.length > 0 && <div className="note error" role="alert">{server.map((m) => <div key={m}>{m}</div>)}</div>}
        <form onSubmit={submit} id="reg" noValidate style={{ marginTop: server.length ? 16 : 0 }}>
          <div className="field">
            <div className="lbl" aria-hidden="true">I am a</div>
            <Seg label="I am a" value={f.role} onChange={(role) => setF({ ...f, role })} options={[['student', 'Student'], ['parent', 'Parent']]} />
          </div>
          <Field id="name" label="Full name" error={errs.name}><input name="name" autoComplete="name" value={f.name} onChange={set('name')} /></Field>
          <div className="row">
            <Field id="email" label="Email" error={errs.email}><input name="email" type="email" autoComplete="email" value={f.email} onChange={set('email')} /></Field>
            <Field id="mobile" label="Mobile" hint="10 digits, no country code" error={errs.mobile}>
              <input name="mobile" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={f.mobile} onChange={set('mobile')} />
            </Field>
          </div>
          {f.role === 'student' ? (
            <div className="row">
              <Field id="cls" label="Class"><select name="class_level" value={f.class_level} onChange={set('class_level')}>{['9', '10', '11', '12'].map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field id="board" label="Board"><select name="board" value={f.board} onChange={set('board')}>{['CBSE', 'ICSE', 'WBCHSE'].map((b) => <option key={b}>{b}</option>)}</select></Field>
            </div>
          ) : (
            <Field id="child" label="Your child's registered email" hint="Your account is linked to this student." error={errs.child_email}>
              <input name="child_email" type="email" value={f.child_email} onChange={set('child_email')} />
            </Field>
          )}
          <Field id="pw" label="Password" hint="6 or more characters" error={errs.password}>
            <input name="password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} />
          </Field>
          <div className="form-actions">
            <button className={`btn${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Send OTP</button>
            <span className="muted">Already registered? <Link to="/login">Log in</Link></span>
          </div>
        </form>
      </div>
      <p className="aside">The OTP checks that the mobile number and email are really yours. In this prototype it is shown on the next screen instead of being sent by SMS.</p>
    </div>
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
    if (!/^\d{6}$/.test(otp)) return setErr('The OTP has 6 digits.');
    setBusy(true);
    try {
      const d = await api('/register/verify', { method: 'POST', body: { otp } });
      setMe(d.user);
      const to = roleHome(d.user);
      flash(d.message, 'ok', to);
      navigate(to);
    } catch (ex) {
      setBusy(false);
      if (ex.status === 410) {
        flash(ex.message, 'error', '/register');
        navigate('/register');
      } else setErr(ex.message);
    }
  };
  return (
    <div className="auth">
      <div className="panel">
        <div className="stepper" aria-label="Step 2 of 2"><span>1. Your details</span><span className="on">2. Verify with OTP</span></div>
        <h1>Enter the OTP</h1>
        <p className="lead">We sent a 6 digit code to <b>{p.mobile}</b> and <b>{p.email}</b>. It is valid for {p.valid_min} minutes.</p>
        <div className="note warn" id="demo-sms">Demo SMS: Your OEP verification code is <b id="otp-code">{p.otp}</b></div>
        <form onSubmit={submit} noValidate style={{ marginTop: 20 }}>
          <Field id="otp" label="OTP" error={err}>
            <input name="otp" className="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={otp}
              onChange={(e) => { setOtp(e.target.value.replace(/\D/g, '')); setErr(''); }} />
          </Field>
          <div className="form-actions"><button className={`btn full${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Verify and create account</button></div>
        </form>
      </div>
      <p className="aside">Wrong details? <Link to="/register">Start again</Link></p>
    </div>
  );
}
