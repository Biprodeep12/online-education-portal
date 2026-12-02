// FR-6 Doubt desk (student) and FR-7 the student's progress report.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, nice, pct, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Card, Empty, Field, Load, Meter, Page, Tag, focusFirstError, validate } from '../components/Layout.jsx';

export function Doubts() {
  const { flash } = useSession();
  const q = useApi('/doubts');
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState({});
  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const v = validate(Object.fromEntries(fd), {
      course_id: (x) => (x ? '' : 'Choose the course.'),
      topic: (x) => (x ? '' : 'Write the topic, for example the chapter name.'),
      text: (x) => (x.length >= 5 ? '' : 'Write your doubt in a sentence or two.'),
    });
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    setBusy(true);
    try {
      const d = await api('/doubts', { method: 'POST', form: fd });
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
      <Page title="Doubts" sub="Your question goes straight to the teacher of that course.">
        <div className="cols main-side">
          <div>
            {doubts.length ? doubts.map((d) => (
              <article className="card thread" key={d.id}>
                <div className="thread-meta">
                  <Tag kind={d.status === 'Answered' ? 'ok' : 'wait'}>{d.status === 'Answered' ? 'Answered' : 'Waiting'}</Tag>
                  <span>{d.course} &middot; {d.topic}</span>
                </div>
                <p className="question">{d.text}</p>
                {d.answer ? <div className="answer"><b>{d.teacher}</b>{d.answer}</div>
                  : <p className="muted small">Sent to {d.teacher} on {nice(d.asked_at)}.</p>}
              </article>
            )) : <Card><Empty icon="chat" title="No doubts asked yet.">Stuck on a question? Use the form to ask your teacher.</Empty></Card>}
          </div>
          <div className="side">
            <Card title="Ask a doubt" className="sticky">
              <form onSubmit={submit} noValidate>
                <Field id="dc" label="Course" error={errs.course_id}>
                  <select name="course_id" defaultValue=""><option value="">Choose a course</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
                </Field>
                <Field id="dt" label="Topic" error={errs.topic}><input name="topic" placeholder="e.g. Ohm's law" /></Field>
                <Field id="dx" label="Your question" error={errs.text}><textarea name="text" placeholder="What exactly is unclear?" /></Field>
                <button className={`btn full${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Send to teacher</button>
              </form>
            </Card>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

const tone = (p, low) => (p === null ? '' : p < low ? 'bad' : '');

export function Progress() {
  const q = useApi('/progress');
  return (
    <Load q={q}>{({ student, data }) => {
      const weak = data.flatMap((d) => d.weak.map((w) => [w, d.course.title]));
      return (
        <Page title="My progress" sub={`${student.name} · Class ${student.class_level} · ${student.board}`}>
          {data.length > 0 && (
            <div className={`note ${weak.length ? 'warn' : 'ok'}`}>
              {weak.length
                ? <><b>Revise {weak.length === 1 ? 'this topic' : `these ${weak.length} topics`}:</b> {weak.map(([w, c]) => `${w} (${c})`).join(', ')}. You scored below half the marks in {weak.length === 1 ? 'it' : 'them'}.</>
                : <><b>No weak topic.</b> You scored at least half the marks in every topic tested so far.</>}
            </div>
          )}
          {data.length ? data.map((d) => (
            <Card key={d.course.id} title={d.course.title}>
              <div className="stats">
                <Meter label="Lessons done" pct={d.lesson_pct} value={`${d.lessons[0]} of ${d.lessons[1]}`} />
                <Meter label="Attendance" pct={d.att_pct ?? 0} tone={tone(d.att_pct, 75)} value={d.att_pct === null ? 'No class yet' : `${d.att_pct}%`} />
                <Meter label="Test average" pct={d.test_pct ?? 0} tone={tone(d.test_pct, 50)} value={d.test_pct === null ? 'No test yet' : `${d.test_pct}%`} />
              </div>
              {Object.keys(d.topics).length > 0 && (
                <>
                  <h3>Marks by topic</h3>
                  <div className="topics">
                    {Object.entries(d.topics).map(([t, [got, tot]]) => (
                      <Meter key={t} label={t} pct={pct(got, tot)} tone={d.weak.includes(t) ? 'bad' : ''} value={`${got} of ${tot}`} />
                    ))}
                  </div>
                </>
              )}
              {d.tests.length > 0 && <p className="muted small">Tests written: {d.tests.map((t) => <Link key={t.id} to={`/result/${t.id}`}>{t.title} ({t.score}/{t.total})</Link>).reduce((a, b) => [a, ', ', b])}</p>}
            </Card>
          )) : <Card><Empty icon="chart" title="Nothing to show yet.">Join a course and your progress appears here. <Link to="/courses">Browse courses</Link></Empty></Card>}
        </Page>
      );
    }}</Load>
  );
}
