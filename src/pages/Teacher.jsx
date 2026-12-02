// Teacher desk: lessons (FR-3), live classes (FR-4), tests (FR-5), doubts (FR-6), batch report (FR-7).
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, nice, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Load, Page, Stats, Tag } from '../components/Layout.jsx';

// posts a form, shows the message bar and reloads the page data
function useAction(reload) {
  const { flash } = useSession();
  return async (fn, form) => {
    try {
      const d = await fn();
      flash(d.message, 'ok');
      form?.reset();
      reload();
      return true;
    } catch (ex) {
      flash(ex.message, 'error');
      return false;
    }
  };
}

export function TeacherHome() {
  const { me } = useSession();
  const q = useApi('/teach/home');
  return (
    <Load q={q}>{({ mine, pending, upcoming }) => (
      <Page crumb="Teacher desk" title={me.name} actions={<Link className="btn" to="/teach/classes">Schedule a class</Link>}>
        <Stats items={[
          ['Courses', mine.length],
          ['Students', mine.reduce((s, c) => s + c.n_students, 0)],
          ['Doubts to answer', pending.length],
          ['Classes ahead', upcoming.length],
        ]} />
        <div className="grid g2">
          <div className="panel">
            <h3>Doubts waiting</h3>
            {pending.length ? pending.map((d) => (
              <div className="item" key={d.id}><b>{d.student}</b> <small>{d.course} &middot; {d.topic}</small><br />{d.text}</div>
            )) : <p className="muted">All doubts answered.</p>}
            <div className="panel-foot"><Link to="/teach/doubts">Open doubt desk</Link></div>
          </div>
          <div className="panel">
            <h3>Upcoming classes</h3>
            {upcoming.length ? upcoming.map((c) => (
              <div className="item" key={c.id}>{c.state === 'live' && <><Tag kind="live">LIVE</Tag> </>}<b>{c.topic}</b><br /><small>{c.title} &middot; {nice(c.starts_at)}</small></div>
            )) : <p className="muted">Nothing scheduled.</p>}
            <div className="panel-foot"><Link to="/teach/classes">Schedule a class</Link></div>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

export function TeachContent() {
  const q = useApi('/teach/content');
  const act = useAction(q.reload);
  const submit = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    act(() => api('/teach/content', { method: 'POST', form: new FormData(form) }), form);
  };
  return (
    <Load q={q}>{({ mine, lessons }) => (
      <Page title="Lessons and notes">
        <div className="grid g-side">
          <div className="panel">
            <h2>Published lessons</h2>
            <table>
              <thead><tr><th>Course</th><th>Chapter</th><th>Topic</th><th>Material</th></tr></thead>
              <tbody>
                {lessons.length ? lessons.map((l) => (
                  <tr key={l.id}><td>{l.title}</td><td>{l.chapter}</td><td>{l.topic}</td>
                    <td><small>{[l.video_file && 'Video', l.notes_file && 'PDF', l.notes_text && 'Text'].filter(Boolean).join(' ')}</small></td></tr>
                )) : <tr><td colSpan={4} className="muted">No lessons yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="panel">
            <h3>Upload a lesson</h3>
            <form onSubmit={submit}>
              <label htmlFor="lc">Course</label><select id="lc" name="course_id">{mine.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
              <label htmlFor="lch">Chapter</label><input id="lch" name="chapter" />
              <label htmlFor="lt">Topic</label><input id="lt" name="topic" />
              <label htmlFor="lv">Video (MP4 or WebM)</label><input id="lv" type="file" name="video" accept=".mp4,.webm" />
              <label htmlFor="ln">Notes (PDF)</label><input id="ln" type="file" name="notes" accept=".pdf" />
              <label htmlFor="lx">Or type short notes</label><textarea id="lx" name="notes_text" />
              <div className="form-actions"><button className="btn" type="submit">Publish lesson</button></div>
            </form>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

export function TeachClasses() {
  const q = useApi('/teach/classes');
  const act = useAction(q.reload);
  const submit = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    act(() => api('/teach/classes', { method: 'POST', body }), form);
  };
  return (
    <Load q={q}>{({ mine, classes }) => (
      <Page title="Live classes">
        <div className="grid g-side">
          <div className="panel">
            <h2>Scheduled classes</h2>
            <table>
              <thead><tr><th>When</th><th>Course</th><th>Topic</th><th className="num">Present</th><th /></tr></thead>
              <tbody>
                {classes.length ? classes.map((c) => (
                  <tr key={c.id}><td>{nice(c.starts_at)}</td><td>{c.title}</td><td>{c.topic}</td>
                    <td className="num">{c.present} / {c.strength}</td>
                    <td className="num"><Link to={`/teach/classes/${c.id}/attendance`}>Attendance</Link></td></tr>
                )) : <tr><td colSpan={5} className="muted">No classes yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="panel">
            <h3>Schedule a class</h3>
            <form onSubmit={submit}>
              <label htmlFor="cc">Course / batch</label><select id="cc" name="course_id">{mine.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.batch})</option>)}</select>
              <label htmlFor="ct">Topic</label><input id="ct" name="topic" />
              <label htmlFor="cs">Date and time</label><input id="cs" type="datetime-local" name="starts_at" />
              <label htmlFor="cd">Duration (minutes)</label><input id="cd" type="number" name="duration_min" defaultValue={60} min={15} max={180} />
              <div className="form-actions"><button className="btn" type="submit">Save schedule</button></div>
            </form>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

export function Attendance({ id }) {
  const q = useApi(`/teach/classes/${id}/attendance`);
  return (
    <Load q={q}>{({ class: c, rows }) => (
      <Page crumb="Attendance list" title={c.topic} sub={`${c.title} · ${nice(c.starts_at)}`}
        actions={<Link className="btn ghost" to="/teach/classes">Back to classes</Link>}>
        <div className="panel">
          <table>
            <thead><tr><th>Student</th><th>Email</th><th>Status</th><th>Joined at</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.email}><td>{r.name}</td><td>{r.email}</td>
                  <td>{r.joined_at ? <Tag kind="ok">Present</Tag> : <Tag kind="bad">Absent</Tag>}</td>
                  <td>{r.joined_at ? nice(r.joined_at) : ''}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Page>
    )}</Load>
  );
}

const blankQ = () => ({ text: '', a: '', b: '', c: '', d: '', ans: 'a', marks: 2, topic: '', sol: '' });

export function TeachTests() {
  const q = useApi('/teach/tests');
  const act = useAction(q.reload);
  const [head, setHead] = useState({ course_id: '', title: '', duration_min: 10 });
  const [qs, setQs] = useState([blankQ(), blankQ(), blankQ()]);
  const setQ = (i, k) => (e) => setQs(qs.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)));

  const save = async (e, mine) => {
    e.preventDefault();
    const body = { ...head, course_id: head.course_id || mine[0]?.id, questions: qs };
    if (await act(() => api('/teach/tests', { method: 'POST', body }))) {
      setHead({ ...head, title: '' });
      setQs([blankQ(), blankQ(), blankQ()]);
    }
  };
  const toggle = (t) => api(`/teach/tests/${t.id}/toggle`, { method: 'POST' }).then(q.reload);

  return (
    <Load q={q}>{({ mine, tests }) => (
      <Page title="Tests">
        <div className="panel">
          <h2>My tests</h2>
          <table>
            <thead><tr><th>Test</th><th>Course</th><th className="num">Questions</th><th className="num">Attempts</th><th className="num">Average</th><th>Status</th></tr></thead>
            <tbody>
              {tests.length ? tests.map((t) => (
                <tr key={t.id}><td>{t.title}</td><td>{t.course}</td><td className="num">{t.n_q}</td><td className="num">{t.n_att}</td>
                  <td className="num">{t.avg_pct !== null ? `${Math.trunc(t.avg_pct)}%` : '-'}</td>
                  <td><button type="button" className={`btn small${t.is_open ? '' : ' ghost'}`} onClick={() => toggle(t)}>{t.is_open ? 'Open' : 'Closed'}</button></td></tr>
              )) : <tr><td colSpan={6} className="muted">No tests yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="panel">
          <h2>Create a test</h2>
          <form onSubmit={(e) => save(e, mine)}>
            <div className="row">
              <div><label htmlFor="tc" style={{ marginTop: 0 }}>Course</label>
                <select id="tc" name="course_id" value={head.course_id} onChange={(e) => setHead({ ...head, course_id: e.target.value })}>
                  {mine.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select></div>
              <div><label htmlFor="tt" style={{ marginTop: 0 }}>Title</label><input id="tt" name="title" value={head.title} onChange={(e) => setHead({ ...head, title: e.target.value })} /></div>
              <div><label htmlFor="td" style={{ marginTop: 0 }}>Duration (minutes)</label><input id="td" type="number" name="duration_min" min={1} value={head.duration_min} onChange={(e) => setHead({ ...head, duration_min: e.target.value })} /></div>
            </div>
            {qs.map((x, i) => (
              <div className="qblock" style={{ paddingTop: 16 }} key={i}>
                <label style={{ marginTop: 0 }} htmlFor={`q${i}`}>Question {i + 1}</label><input id={`q${i}`} name={`q${i + 1}_text`} value={x.text} onChange={setQ(i, 'text')} />
                <div className="row">{['a', 'b', 'c', 'd'].map((k) => (
                  <div key={k}><label htmlFor={`q${i}${k}`}>Option {k.toUpperCase()}</label><input id={`q${i}${k}`} name={`q${i + 1}_${k}`} value={x[k]} onChange={setQ(i, k)} /></div>
                ))}</div>
                <div className="row">
                  <div><label htmlFor={`q${i}ans`}>Correct option</label><select id={`q${i}ans`} name={`q${i + 1}_ans`} value={x.ans} onChange={setQ(i, 'ans')}>{['a', 'b', 'c', 'd'].map((k) => <option key={k} value={k}>{k.toUpperCase()}</option>)}</select></div>
                  <div><label htmlFor={`q${i}m`}>Marks</label><input id={`q${i}m`} type="number" min={1} name={`q${i + 1}_marks`} value={x.marks} onChange={setQ(i, 'marks')} /></div>
                  <div><label htmlFor={`q${i}t`}>Topic</label><input id={`q${i}t`} name={`q${i + 1}_topic`} value={x.topic} onChange={setQ(i, 'topic')} /></div>
                  <div><label htmlFor={`q${i}s`}>Solution</label><input id={`q${i}s`} name={`q${i + 1}_sol`} value={x.sol} onChange={setQ(i, 'sol')} /></div>
                </div>
              </div>
            ))}
            <div className="form-actions"><button className="btn" type="submit">Save test</button></div>
          </form>
        </div>
      </Page>
    )}</Load>
  );
}

export function TeachDoubts() {
  const q = useApi('/teach/doubts');
  const act = useAction(q.reload);
  const answer = (e, id) => {
    e.preventDefault();
    const form = e.currentTarget;
    act(() => api(`/teach/doubts/${id}/answer`, { method: 'POST', body: { answer: form.answer.value } }), form);
  };
  return (
    <Load q={q}>{({ doubts }) => (
      <Page title="Doubt desk">
        <div className="panel" style={{ maxWidth: 860 }}>
          <h2>Doubts assigned to me</h2>
          {doubts.length ? doubts.map((d) => (
            <div className="qblock" key={d.id}>
              <Tag kind={d.status === 'Answered' ? 'ok' : 'wait'}>{d.status}</Tag>{' '}
              <small>{d.student} &middot; {d.course} &middot; {d.topic} &middot; {nice(d.asked_at)}</small>
              <p style={{ margin: '8px 0 4px' }}><b>{d.text}</b></p>
              {d.image_file && <p><a href={`/files/${d.image_file}`}>Attached image</a></p>}
              {d.answer ? <p className="answer">{d.answer}</p> : (
                <form style={{ marginTop: 8 }} onSubmit={(e) => answer(e, d.id)}>
                  <textarea name="answer" placeholder="Write the answer" aria-label="Answer" />
                  <div className="form-actions" style={{ marginTop: 8 }}><button className="btn small" type="submit">Send answer</button></div>
                </form>
              )}
            </div>
          )) : <p className="muted">No doubts assigned to you.</p>}
        </div>
      </Page>
    )}</Load>
  );
}

export function BatchReport() {
  const [params, setParams] = useSearchParams();
  const q = useApi(`/teach/report${params.get('course_id') ? `?course_id=${params.get('course_id')}` : ''}`);
  return (
    <Load q={q}>{({ mine, course, rows }) => (
      <Page title="Batch report" sub={course?.title}>
        <form className="panel filters" style={{ gridTemplateColumns: 'minmax(0, 360px) auto' }}
          onSubmit={(e) => { e.preventDefault(); setParams({ course_id: e.currentTarget.course_id.value }); }}>
          <div><label htmlFor="bc">Course</label>
            <select id="bc" name="course_id" defaultValue={course?.id}>{mine.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.batch})</option>)}</select></div>
          <div><button className="btn" type="submit">Show</button></div>
        </form>
        {course && (
          <div className="panel">
            <table>
              <thead><tr><th>Student</th><th className="num">Lessons</th><th className="num">Attendance</th><th className="num">Test avg</th><th>Weak topics</th><th /></tr></thead>
              <tbody>
                {rows.length ? rows.map((r) => (
                  <tr key={r.student.id}>
                    <td>{r.student.name}</td><td className="num">{r.lesson_pct}%</td>
                    <td className="num">{r.att_pct !== null ? `${r.att_pct}%` : '-'}</td>
                    <td className="num">{r.test_pct !== null ? `${r.test_pct}%` : '-'}</td>
                    <td>{r.weak.length ? r.weak.map((w) => <span key={w}><Tag kind="bad">{w}</Tag> </span>) : <small className="muted">none</small>}</td>
                    <td className="num"><Link to={`/progress/${r.student.id}`}>Details</Link></td>
                  </tr>
                )) : <tr><td colSpan={6} className="muted">No progress data available.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Page>
    )}</Load>
  );
}
