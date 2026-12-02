// FR-6 Doubt desk (student) and FR-7 progress report (student, parent, teacher).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, nice, pct, useApi, useSaved } from '../api.js';
import { useSession } from '../session.jsx';
import { Block, Empty, Field, Load, Meter, Page, Seg, Tag, focusFirstError, validate } from '../components/Layout.jsx';

export function Doubts() {
  const { flash } = useSession();
  const q = useApi('/doubts');
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState({});
  const [show, setShow] = useSaved('doubt-filter', '');
  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const v = validate(Object.fromEntries(fd), {
      course_id: (x) => (x ? '' : 'Choose the course.'),
      topic: (x) => (x ? '' : 'Write the topic, for example the chapter name.'),
      text: (x) => (x.length >= 5 ? '' : 'Write your doubt in a sentence or two.'),
    });
    const img = fd.get('image');
    if (img && img.size && !/\.(png|jpe?g)$/i.test(img.name)) v.image = 'Only PNG or JPG photos can be attached.';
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
    <Load q={q}>{({ doubts, courses }) => {
      const waiting = doubts.filter((d) => d.status !== 'Answered').length;
      const list = doubts.filter((d) => !show || (show === 'Answered' ? d.status === 'Answered' : d.status !== 'Answered'));
      return (
        <Page title="Doubt desk" sub="Your doubt goes straight to the teacher of that course. Answers appear here.">
          <div className="cols c-main">
            <Block title="My doubts" tools={
              <Seg label="Filter doubts" value={show} onChange={setShow}
                options={[['', 'All', doubts.length], ['Waiting', 'Waiting', waiting], ['Answered', 'Answered', doubts.length - waiting]]} />
            }>
              {list.length ? list.map((d) => (
                <article className="thread" key={d.id}>
                  <div className="thread-meta">
                    <Tag kind={d.status === 'Answered' ? 'ok' : 'wait'}>{d.status === 'Answered' ? 'Answered' : 'Waiting for teacher'}</Tag>
                    <span>{d.course} &middot; {d.topic}</span><span>{nice(d.asked_at)}</span>
                  </div>
                  <q>{d.text}</q>
                  {d.image_file && <p style={{ margin: '6px 0 0' }}><a href={`/files/${d.image_file}`}>Attached photo</a></p>}
                  {d.answer ? <div className="answer">{d.answer}<small>{d.teacher}</small></div>
                    : <p className="muted" style={{ margin: '6px 0 0' }}>Assigned to {d.teacher}.</p>}
                </article>
              )) : <Empty title={doubts.length ? 'Nothing in this list.' : 'No doubts asked yet.'}>{doubts.length ? 'Try another filter.' : 'Use the form to send your first doubt.'}</Empty>}
            </Block>
            <div className="sticky">
              <Block title="Ask a doubt">
                <form onSubmit={submit} noValidate>
                  <Field id="dc" label="Course" error={errs.course_id}>
                    <select name="course_id" defaultValue=""><option value="">Choose a course</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
                  </Field>
                  <Field id="dt" label="Topic" error={errs.topic}><input name="topic" placeholder="e.g. Ohm's law" /></Field>
                  <Field id="dx" label="Your doubt" error={errs.text}><textarea name="text" placeholder="What exactly is unclear?" /></Field>
                  <Field id="di" label="Photo of the question" hint="Optional. PNG or JPG." error={errs.image}><input type="file" name="image" accept=".png,.jpg,.jpeg" /></Field>
                  <div className="form-actions"><button className={`btn${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Send to teacher</button></div>
                </form>
              </Block>
            </div>
          </div>
        </Page>
      );
    }}</Load>
  );
}

const tone = (p, low, mid) => (p === null ? '' : p < low ? 'bad' : p < mid ? 'warn' : '');

export function Progress({ sid }) {
  const { me } = useSession();
  const q = useApi(sid ? `/progress/${sid}` : '/progress');
  return (
    <Load q={q}>{({ student, data }) => {
      const weak = data.flatMap((d) => d.weak.map((w) => [w, d.course.title]));
      const crumb = me.role === 'parent' ? "Child's report" : me.role === 'teacher' ? [['Batch report', '/teach/report'], 'Student'] : 'Progress report';
      return (
        <Page crumb={crumb} title={student.name} sub={`Class ${student.class_level} · ${student.board}`}>
          {data.length > 0 && (
            <div className={`note ${weak.length ? 'warn' : 'ok'}`} style={{ marginBottom: 20 }}>
              {weak.length
                ? <><b>Revise {weak.length === 1 ? 'this topic' : `these ${weak.length} topics`}:</b> {weak.map(([w, c]) => `${w} (${c})`).join(', ')}. Below 50% of the marks in tests.</>
                : <><b>No weak topic.</b> Every topic tested so far is at 50% or above.</>}
            </div>
          )}
          {data.length ? data.map((d) => (
            <Block key={d.course.id} title={d.course.title} tools={<small>{d.course.board} &middot; Batch {d.course.batch || '-'}</small>}>
              <div className="cols c-2" style={{ gap: 32 }}>
                <div>
                  <h3>Overall</h3>
                  <Meter label="Lessons done" pct={d.lesson_pct} value={`${d.lessons[0]} / ${d.lessons[1]}`} />
                  <Meter label="Attendance" pct={d.att_pct ?? 0} tone={tone(d.att_pct, 75, 75)}
                    value={d.att_pct === null ? 'No class yet' : `${d.attendance[0]} / ${d.attendance[1]}`} />
                  <Meter label="Test average" pct={d.test_pct ?? 0} tone={tone(d.test_pct, 50, 75)}
                    value={d.test_pct === null ? 'No test yet' : `${d.test_pct}%`} />
                  {d.tests.length > 0 && (
                    <>
                      <h3 style={{ marginTop: 20 }}>Tests written</h3>
                      <ul className="rows two">
                        {d.tests.map((t) => (
                          <li key={t.id}>
                            <div className="what"><Link className="title" to={`/result/${t.id}`}>{t.title}</Link></div>
                            <span className="num">{t.score} / {t.total}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
                <div>
                  <h3>Marks by topic</h3>
                  {Object.keys(d.topics).length ? Object.entries(d.topics).map(([t, [got, tot]]) => {
                    const p = pct(got, tot);
                    const isWeak = d.weak.includes(t);
                    return (
                      <Meter key={t} label={t} pct={p} tone={isWeak ? 'bad' : ''} title={`${t}: ${got} of ${tot} marks`}
                        value={<>{got} / {tot}{isWeak && <Tag kind="bad">Revise</Tag>}</>} />
                    );
                  }) : <Empty title="No test written yet.">Topic marks appear after the first test.</Empty>}
                </div>
              </div>
            </Block>
          )) : <Block><Empty title="No progress data available.">The student has not joined a course yet.</Empty></Block>}
        </Page>
      );
    }}</Load>
  );
}
