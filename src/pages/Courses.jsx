// FR-2 Browse and enrol in courses, and the student's own desk.
import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, inr, nice, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Bar, Load, Page, Tag } from '../components/Layout.jsx';
import { CourseRow } from './Auth.jsx';

export function CourseList() {
  const [params, setParams] = useSearchParams();
  const [f, setF] = useState({ q: params.get('q') || '', class: params.get('class') || '', board: params.get('board') || '', subject: params.get('subject') || '' });
  const q = useApi(`/courses?${params.toString()}`);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    setParams(Object.fromEntries(Object.entries(f).filter(([, v]) => v)));
  };
  return (
    <Load q={q}>{(d) => (
      <Page title="Courses" sub={`${d.courses.length} course${d.courses.length === 1 ? '' : 's'} found`}>
        <form className="panel filters" onSubmit={submit}>
          <div><label htmlFor="q">Search</label><input id="q" name="q" value={f.q} onChange={set('q')} placeholder="e.g. trigonometry, physics" /></div>
          <div><label htmlFor="fc">Class</label><select id="fc" name="class" value={f.class} onChange={set('class')}><option value="">Any</option>{['9', '10', '11', '12'].map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label htmlFor="fb">Board</label><select id="fb" name="board" value={f.board} onChange={set('board')}><option value="">Any</option>{['CBSE', 'ICSE', 'WBCHSE'].map((b) => <option key={b}>{b}</option>)}</select></div>
          <div><label htmlFor="fs">Subject</label><select id="fs" name="subject" value={f.subject} onChange={set('subject')}><option value="">Any</option>{d.subjects.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div><button className="btn" type="submit">Search</button></div>
        </form>
        <div className="panel">
          {d.courses.length ? d.courses.map((c) => <CourseRow key={c.id} c={c} />)
            : <p><b>No course found.</b> Try another keyword or clear the filters.</p>}
        </div>
      </Page>
    )}</Load>
  );
}

export function CourseDetail({ id }) {
  const { me, flash } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const q = useApi(`/courses/${id}`);
  const enrol = async () => {
    try {
      const d = await api(`/courses/${id}/enrol`, { method: 'POST' });
      if (d.checkout) return navigate(`/checkout/${id}`);
      const to = me.role === 'student' ? `/learn/${id}` : pathname;
      flash(d.message, 'ok', to);
      if (to === pathname) q.reload();
      else navigate(to);
    } catch (ex) {
      flash(ex.message, ex.status === 409 ? 'warn' : 'error');
    }
  };
  return (
    <Load q={q}>{({ course: c, lessons, enrolled }) => (
      <Page crumb={`Class ${c.class_level} · ${c.board} · ${c.subject}`} title={c.title} sub={c.description}>
        <div className="grid g-side">
          <div className="panel">
            <h2>What is inside</h2>
            <table>
              <thead><tr><th>#</th><th>Chapter</th><th>Topic</th></tr></thead>
              <tbody>
                {lessons.length ? lessons.map((l, i) => <tr key={l.id}><td>{i + 1}</td><td>{l.chapter}</td><td>{l.topic}</td></tr>)
                  : <tr><td colSpan={3} className="muted">Lessons will be added soon.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="panel">
            <h2>Fee</h2>
            <div className="price big">{inr(c.fee)}</div>
            <p><small>Teacher: {c.teacher || 'to be assigned'}<br />Batch: {c.batch || '-'}</small></p>
            {!c.active ? <p><Tag kind="bad">Not available</Tag></p>
              : enrolled ? (<><p><Tag kind="ok">Enrolled</Tag></p><Link className="btn" to={`/learn/${c.id}`}>Go to lessons</Link></>)
                : me && ['student', 'parent'].includes(me.role) ? (
                  <>
                    <button className="btn" type="button" onClick={enrol}>{c.fee ? 'Buy and enrol' : 'Enrol free'}</button>
                    {me.role === 'parent' && <p style={{ marginTop: 8 }}><small>The course is added to your child's account.</small></p>}
                  </>
                ) : !me ? <Link className="btn" to={`/login?next=${encodeURIComponent(pathname)}`}>Log in to enrol</Link> : null}
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

export function StudentHome() {
  const { me } = useSession();
  const q = useApi('/student/home');
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long' });
  return (
    <Load q={q}>{(d) => (
      <Page crumb={today} title={`Hello, ${me.name.split(' ')[0]}`} actions={<Link className="btn ghost" to="/courses">Browse courses</Link>}>
        <div className="grid g-side">
          <div className="panel">
            <h2>My courses</h2>
            {d.courses.length ? d.courses.map((c) => (
              <div className="course" key={c.id}>
                <div className="cls">{c.class_level}<small>CLASS</small></div>
                <div>
                  <h3><Link to={`/learn/${c.id}`}>{c.title}</Link></h3>
                  <small>{c.n_done} of {c.n_lessons} lessons done</small>
                  <Bar pct={c.n_lessons ? Math.round((100 * c.n_done) / c.n_lessons) : 0} />
                </div>
                <div><Link className="btn small" to={`/learn/${c.id}`}>Continue</Link></div>
              </div>
            )) : <p className="muted">You have not joined a course yet. <Link to="/courses">Browse courses</Link>.</p>}
          </div>
          <div>
            <div className="panel">
              <h3>Next live classes</h3>
              {d.classes.length ? d.classes.map((c) => (
                <div className="item" key={c.id}>
                  {c.state === 'live' && <><Tag kind="live">LIVE</Tag> </>}<b>{c.topic}</b><br />
                  <small>{c.title} &middot; {nice(c.starts_at)}</small>
                  {c.state === 'live' && <div style={{ marginTop: 8 }}><Link className="btn small" to={`/classes/${c.id}/join`}>Join now</Link></div>}
                </div>
              )) : <p className="muted">No classes scheduled.</p>}
            </div>
            <div className="panel">
              <h3>Tests waiting</h3>
              {d.tests.length ? d.tests.map((t) => (
                <div className="item" key={t.id}><Link to={`/test/${t.id}`}>{t.title}</Link><br /><small>{t.course} &middot; {t.duration_min} min</small></div>
              )) : <p className="muted">Nothing pending.</p>}
            </div>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}
