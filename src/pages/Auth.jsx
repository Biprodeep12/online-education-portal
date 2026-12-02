// FR-1 Register (two steps with OTP) and log in, plus the public home page.
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, inr, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Flash, Load, Page } from '../components/Layout.jsx';

const roleHome = (u) => ({ admin: '/admin/reports', teacher: '/teach', parent: `/progress/${u.child_id}`, student: '/dashboard' }[u.role]);

export function CourseRow({ c, to, right }) {
  return (
    <div className="course">
      <div className="cls">{c.class_level}<small>CLASS</small></div>
      <div>
        <h3><Link to={to || `/course/${c.id}`}>{c.title}</Link></h3>
        <small>{c.board} &middot; {c.subject} &middot; {c.teacher || 'Teacher to be assigned'}</small>
        <div>{c.description}</div>
      </div>
      {right !== undefined ? right : <div className="price">{inr(c.fee)}</div>}
    </div>
  );
}

export function Home() {
  const { me } = useSession();
  const q = useApi('/courses?featured=1&limit=4');
  return (
    <Page
      crumb="Classes 9 to 12 · CBSE, ICSE, WBCHSE"
      title="Learn at home, ask anything, and see exactly where you stand."
      actions={<>
        <Link className="btn" to="/courses">Browse courses</Link>
        {!me && <Link className="btn ghost" to="/register">Create an account</Link>}
      </>}
    >
      <p className="intro">Recorded lessons and notes, live classes with your teacher, timed tests with solutions, a doubt desk,
        and one progress report that parents can read too.</p>
      <div className="grid g-side">
        <div className="panel">
          <h2>Courses open now</h2>
          <Load q={q}>{(d) => d.courses.map((c) => <CourseRow key={c.id} c={c} />)}</Load>
        </div>
        <div className="panel">
          <h2>How it works</h2>
          <ol className="steps">
            <li>Find your class, board and subject</li>
            <li>Enrol free, or pay once for a paid course</li>
            <li>Watch lessons, read notes, mark them done</li>
            <li>Join the live class when it starts</li>
            <li>Write the test before the timer runs out</li>
            <li>Post a doubt, get an answer from the teacher</li>
            <li>Check the report, find the weak topics</li>
          </ol>
        </div>
      </div>
    </Page>
  );
}

export function Login() {
  const { me, setMe } = useSession();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [f, setF] = useState({ ident: '', password: '' });
  const [err, setErr] = useState('');
  if (me) return <Navigate to={roleHome(me)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const { user } = await api('/login', { method: 'POST', body: f });
      setMe(user);
      const next = params.get('next');
      navigate(next && next.startsWith('/') ? next : roleHome(user));
    } catch (ex) {
      setErr(ex.message);
    }
  };
  return (
    <div className="auth">
      <Flash />
      <div className="panel">
        <h1>Log in</h1>
        <p className="muted">Online Education Portal</p>
        {err && <div className="flash error">{err}</div>}
        <form onSubmit={submit}>
          <label htmlFor="ident">Email or mobile</label>
          <input id="ident" name="ident" autoFocus value={f.ident} onChange={(e) => setF({ ...f, ident: e.target.value })} />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          <div className="form-actions"><button className="btn" type="submit">Log in</button> <Link to="/register">New here? Register</Link></div>
        </form>
      </div>
      <div className="panel">
        <h3>Demo accounts</h3>
        <table>
          <thead><tr><th>Role</th><th>Email</th><th>Password</th></tr></thead>
          <tbody>
            <tr><td>Student</td><td>riya@oep.test</td><td>riya123</td></tr>
            <tr><td>Parent</td><td>sudipta@oep.test</td><td>parent123</td></tr>
            <tr><td>Teacher</td><td>rahul@oep.test</td><td>teach123</td></tr>
            <tr><td>Admin</td><td>admin@oep.test</td><td>admin123</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Register() {
  const navigate = useNavigate();
  const [f, setF] = useState({ role: 'student', name: '', email: '', mobile: '', class_level: '10', board: 'CBSE', child_email: '', password: '' });
  const [errors, setErrors] = useState([]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('/register', { method: 'POST', body: f });
      navigate('/verify');
    } catch (ex) {
      setErrors(ex.body.errors || [ex.message]);
    }
  };
  return (
    <div className="auth wide">
      <div className="panel">
        <div className="crumb">Step 1 of 2</div>
        <h1>Create your account</h1>
        {errors.map((m) => <div className="flash error" key={m}>{m}</div>)}
        <form onSubmit={submit} id="reg">
          <label htmlFor="role">I am a</label>
          <select id="role" name="role" value={f.role} onChange={set('role')}>
            <option value="student">Student</option>
            <option value="parent">Parent</option>
          </select>
          <label htmlFor="name">Full name</label><input id="name" name="name" value={f.name} onChange={set('name')} />
          <div className="row">
            <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" value={f.email} onChange={set('email')} /></div>
            <div><label htmlFor="mobile">Mobile (10 digits)</label><input id="mobile" name="mobile" value={f.mobile} onChange={set('mobile')} /></div>
          </div>
          {f.role === 'student' ? (
            <div className="row">
              <div><label htmlFor="cls">Class</label><select id="cls" name="class_level" value={f.class_level} onChange={set('class_level')}>{['9', '10', '11', '12'].map((c) => <option key={c}>{c}</option>)}</select></div>
              <div><label htmlFor="board">Board</label><select id="board" name="board" value={f.board} onChange={set('board')}>{['CBSE', 'ICSE', 'WBCHSE'].map((b) => <option key={b}>{b}</option>)}</select></div>
            </div>
          ) : (
            <><label htmlFor="child">Your child's registered email</label><input id="child" name="child_email" value={f.child_email} onChange={set('child_email')} /></>
          )}
          <label htmlFor="pw">Password (6 or more characters)</label><input id="pw" name="password" type="password" value={f.password} onChange={set('password')} />
          <div className="form-actions"><button className="btn" type="submit">Send OTP</button> <Link to="/login">Log in instead</Link></div>
        </form>
      </div>
      <div className="note">
        <b>Why an OTP?</b> The portal checks that the mobile number or email is really yours before it creates the account.
        In this prototype the OTP is shown on the next screen instead of being sent by SMS.
        Teachers and administrators are added by the portal administrator.
      </div>
    </div>
  );
}

export function Verify() {
  const { setMe, flash } = useSession();
  const navigate = useNavigate();
  const [p, setP] = useState(null);
  const [otp, setOtp] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { api('/register/pending').then(setP).catch(() => navigate('/register', { replace: true })); }, [navigate]);
  if (!p) return null;

  const submit = async (e) => {
    e.preventDefault();
    try {
      const d = await api('/register/verify', { method: 'POST', body: { otp } });
      setMe(d.user);
      const to = roleHome(d.user);
      flash(d.message, 'ok', to);
      navigate(to);
    } catch (ex) {
      if (ex.status === 410) {
        flash(ex.message, 'error', '/register');
        navigate('/register');
      } else setErr(ex.message);
    }
  };
  return (
    <div className="auth">
      <div className="panel">
        <div className="crumb">Step 2 of 2</div>
        <h1>Enter the OTP</h1>
        <p className="muted">We sent a 6 digit code to <b>{p.mobile}</b> and <b>{p.email}</b>. It is valid for {p.valid_min} minutes.</p>
        <div className="flash warn" id="demo-sms">Demo SMS: Your OEP verification code is <b id="otp-code">{p.otp}</b></div>
        {err && <div className="flash error">{err}</div>}
        <form onSubmit={submit}>
          <label htmlFor="otp">OTP</label><input id="otp" name="otp" maxLength={6} autoFocus value={otp} onChange={(e) => setOtp(e.target.value)} />
          <div className="form-actions"><button className="btn" type="submit">Verify and create account</button></div>
        </form>
      </div>
    </div>
  );
}
