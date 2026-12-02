// FR-6 Doubt desk (student) and FR-7 progress report (student, parent, teacher).
import { useState } from 'react';
import { api, nice, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Bar, Load, Page, Tag } from '../components/Layout.jsx';

export function Doubts() {
  const { flash } = useSession();
  const q = useApi('/doubts');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    try {
      const d = await api('/doubts', { method: 'POST', form: new FormData(form) });
      flash(d.message, 'ok');
      form.reset();
      q.reload();
    } catch (ex) {
      flash(ex.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Load q={q}>{({ doubts, courses }) => (
      <Page title="Doubt desk">
        <div className="grid g-side">
          <div className="panel">
            <h2>My doubts</h2>
            {doubts.length ? doubts.map((d) => (
              <div className="qblock" key={d.id}>
                <Tag kind={d.status === 'Answered' ? 'ok' : 'wait'}>{d.status}</Tag>{' '}
                <small>{d.course} &middot; {d.topic} &middot; {nice(d.asked_at)}</small>
                <p style={{ margin: '8px 0 4px' }}><b>{d.text}</b></p>
                {d.image_file && <p><a href={`/files/${d.image_file}`}>Attached image</a></p>}
                {d.answer ? <p className="answer">{d.answer}<br /><small>{d.teacher}</small></p> : <small>Assigned to {d.teacher}</small>}
              </div>
            )) : <p className="muted">No doubts asked yet.</p>}
          </div>
          <div className="panel">
            <h3>Ask a doubt</h3>
            <form onSubmit={submit}>
              <label htmlFor="dc">Course</label>
              <select id="dc" name="course_id" defaultValue=""><option value="">Choose</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
              <label htmlFor="dt">Topic</label><input id="dt" name="topic" placeholder="e.g. Ohm's law" />
              <label htmlFor="dx">Your doubt</label><textarea id="dx" name="text" />
              <label htmlFor="di">Photo of the question (optional)</label><input id="di" type="file" name="image" accept=".png,.jpg,.jpeg" />
              <div className="form-actions"><button className="btn" type="submit" disabled={busy}>Send to teacher</button></div>
            </form>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

function Metric({ label, pct, text, tone }) {
  return (
    <div className="metric">
      <small>{label}</small>
      <Bar pct={pct} tone={tone} />
      {text}
    </div>
  );
}

export function Progress({ sid }) {
  const { me } = useSession();
  const q = useApi(sid ? `/progress/${sid}` : '/progress');
  return (
    <Load q={q}>{({ student, data }) => (
      <Page crumb={me.role === 'parent' ? "Child's report" : 'Progress report'} title={student.name} sub={`Class ${student.class_level} · ${student.board}`}>
        {data.length ? data.map((d) => (
          <div className="panel" key={d.course.id}>
            <h2>{d.course.title}</h2>
            <div className="grid g3" style={{ marginBottom: 0 }}>
              <Metric label="Lessons completed" pct={d.lesson_pct} text={<><b>{d.lessons[0]} / {d.lessons[1]}</b> ({d.lesson_pct}%)</>} />
              {d.att_pct === null
                ? <Metric label="Live class attendance" pct={0} text={<b>No class held yet</b>} />
                : <Metric label="Live class attendance" pct={d.att_pct} tone={d.att_pct < 75 ? 'red' : ''} text={<><b>{d.attendance[0]} / {d.attendance[1]}</b> ({d.att_pct}%)</>} />}
              {d.test_pct === null
                ? <Metric label="Test average" pct={0} text={<b>No test written</b>} />
                : <Metric label="Test average" pct={d.test_pct} tone={d.test_pct < 50 ? 'red' : d.test_pct < 75 ? 'amber' : ''} text={<b>{d.test_pct}%</b>} />}
            </div>
            {Object.keys(d.topics).length > 0 && (
              <>
                <div className="label" style={{ margin: '24px 0 8px' }}>Topic-wise marks</div>
                <table>
                  <thead><tr><th>Topic</th><th className="num">Marks</th><th>Remark</th></tr></thead>
                  <tbody>
                    {Object.entries(d.topics).map(([t, [got, tot]]) => (
                      <tr key={t}>
                        <td>{t}</td><td className="num">{got} / {tot}</td>
                        <td>{d.weak.includes(t) ? <Tag kind="bad">Weak topic: revise</Tag> : <Tag kind="ok">Fine</Tag>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        )) : <div className="panel"><b>No progress data available.</b> The student has not joined a course yet.</div>}
      </Page>
    )}</Load>
  );
}
