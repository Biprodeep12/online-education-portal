// Teacher side: lessons (FR-3), live classes (FR-4), tests (FR-5) and doubts (FR-6).
import { useState } from 'react';
import { api, clock, dayName, nice, toDate, useApi, useNow } from '../api.js';
import { useSession } from '../session.jsx';
import { Card, Empty, Field, Load, Page, Tag, focusFirstError, validate } from '../components/Layout.jsx';
import Icon from '../components/Icon.jsx';

// posts a form, shows the message and reloads the page data
function useAction(reload) {
  const { flash } = useSession();
  const [busy, setBusy] = useState(false);
  const run = async (fn, form) => {
    setBusy(true);
    try {
      const d = await fn();
      flash(d.message || 'Saved.', 'ok');
      form?.reset();
      reload();
      return true;
    } catch (ex) {
      flash(ex.message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return [run, busy];
}

const VIDEO = /\.(mp4|webm)$/i;

export function TeachContent() {
  const q = useApi('/teach/content');
  const [run, busy] = useAction(q.reload);
  const [errs, setErrs] = useState({});
  const submit = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const v = validate(Object.fromEntries(fd), {
      chapter: (x) => (x ? '' : 'Write the chapter name.'),
      topic: (x) => (x ? '' : 'Write the topic of this lesson.'),
    });
    // one file box: a video goes in as the lesson video, a PDF as the notes
    const file = fd.get('file');
    fd.delete('file');
    if (file?.size) {
      if (VIDEO.test(file.name)) fd.append('video', file);
      else if (/\.pdf$/i.test(file.name)) fd.append('notes', file);
      else v.file = 'Only an MP4 / WebM video or a PDF.';
    }
    if (!file?.size && !String(fd.get('notes_text') || '').trim()) v.notes_text = 'Add a file or type some notes.';
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    run(() => api('/teach/content', { method: 'POST', form: fd }), form);
  };
  return (
    <Load q={q}>{({ mine, lessons }) => (
      <Page title="Lessons" sub="A lesson you publish opens at once for every student in the course.">
        <div className="cols main-side">
          <div>
            {mine.map((c) => {
              const ls = lessons.filter((l) => l.course_id === c.id);
              return (
                <Card key={c.id} title={c.title} tools={<small>{ls.length} lesson{ls.length === 1 ? '' : 's'}</small>} flush>
                  {ls.length ? (
                    <ul className="lessons">
                      {ls.map((l) => (
                        <li key={l.id}>
                          <span className="mark"><Icon name={l.video_file ? 'play' : 'file'} size={12} /></span>
                          <span>{l.topic}</span>
                          <small>{l.chapter}</small>
                        </li>
                      ))}
                    </ul>
                  ) : <Empty title="No lessons yet.">Use the form to publish the first one.</Empty>}
                </Card>
              );
            })}
          </div>
          <div className="side">
            <Card title="Publish a lesson" className="sticky">
              <form onSubmit={submit} noValidate>
                <Field id="lc" label="Course"><select name="course_id">{mine.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
                <Field id="lch" label="Chapter" error={errs.chapter}><input name="chapter" placeholder="e.g. Trigonometry" /></Field>
                <Field id="lt" label="Topic" error={errs.topic}><input name="topic" placeholder="e.g. Heights and distances" /></Field>
                <Field id="lf" label="Video or PDF" hint="MP4, WebM or PDF" error={errs.file}><input type="file" name="file" accept=".mp4,.webm,.pdf" /></Field>
                <Field id="lx" label="Notes" hint="Optional if you add a file" error={errs.notes_text}><textarea name="notes_text" /></Field>
                <button className={`btn full${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Publish lesson</button>
              </form>
            </Card>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

export function TeachClasses() {
  const q = useApi('/teach/classes');
  const [run, busy] = useAction(q.reload);
  const [errs, setErrs] = useState({});
  const now = useNow();
  const submit = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const v = validate(body, {
      topic: (x) => (x ? '' : 'Write what the class is about.'),
      starts_at: (x) => (!x ? 'Pick the date and time.' : toDate(x) < new Date() ? 'Class time cannot be in the past.' : ''),
    });
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    run(() => api('/teach/classes', { method: 'POST', body }), form);
  };
  return (
    <Load q={q}>{({ mine, classes }) => {
      const ahead = classes.filter((c) => new Date(toDate(c.starts_at).getTime() + c.duration_min * 60000) >= now).reverse();
      return (
        <Page title="Live classes" sub="Students can join from 10 minutes before the start. Joining marks them present.">
          <div className="cols main-side">
            <Card title="Coming up" flush>
              {ahead.length ? (
                <ul className="list">
                  {ahead.map((c) => (
                    <li key={c.id}>
                      <span className="time">{dayName(c.starts_at, now)}<br />{clock(c.starts_at)}</span>
                      <div><b>{c.topic}</b><small>{c.title} &middot; {c.duration_min} min</small></div>
                      <span className="muted small">{c.present} of {c.strength} joined</span>
                    </li>
                  ))}
                </ul>
              ) : <Empty icon="calendar" title="No class coming up.">Use the form to plan one.</Empty>}
            </Card>
            <div className="side">
              <Card title="Plan a class" className="sticky">
                <form onSubmit={submit} noValidate>
                  <Field id="cc" label="Course"><select name="course_id">{mine.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
                  <Field id="ct" label="Topic" error={errs.topic}><input name="topic" placeholder="e.g. Statistics: mean and median" /></Field>
                  <div className="row">
                    <Field id="cs" label="Date and time" error={errs.starts_at}><input type="datetime-local" name="starts_at" /></Field>
                    <Field id="cd" label="Length"><select name="duration_min" defaultValue="60">{[30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} min</option>)}</select></Field>
                  </div>
                  <button className={`btn full${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Save class</button>
                </form>
              </Card>
            </div>
          </div>
        </Page>
      );
    }}</Load>
  );
}

const blankQ = () => ({ text: '', a: '', b: '', c: '', d: '', ans: 'a', topic: '' });

export function TeachTests() {
  const q = useApi('/teach/tests');
  const [run, busy] = useAction(q.reload);
  const [head, setHead] = useState({ course_id: '', title: '', duration_min: 10 });
  const [qs, setQs] = useState([blankQ()]);
  const [errs, setErrs] = useState({});
  const setQ = (i, k) => (e) => setQs(qs.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)));

  const save = async (e, mine) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = validate(head, {
      title: (x) => (x ? '' : 'Give the test a title.'),
      duration_min: (x) => (Number(x) >= 1 ? '' : 'At least 1 minute.'),
    });
    qs.forEach((x, i) => {
      const filled = ['text', 'a', 'b', 'c', 'd'].filter((k) => x[k].trim()).length;
      if (filled < 5) v[`q${i + 1}_text`] = 'Write the question and all four options.';
    });
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    // every question carries 2 marks in the prototype
    const body = { ...head, course_id: head.course_id || mine[0]?.id, questions: qs.map((x) => ({ ...x, marks: 2 })) };
    if (await run(() => api('/teach/tests', { method: 'POST', body }))) {
      setHead({ ...head, title: '' });
      setQs([blankQ()]);
    }
  };

  return (
    <Load q={q}>{({ mine, tests }) => (
      <Page title="Tests" sub="Multiple-choice tests with a timer. Students see their marks and the right answers after submitting.">
        <Card title="My tests" flush>
          {tests.length ? (
            <ul className="list">
              {tests.map((t) => (
                <li key={t.id}>
                  <span className="list-ic"><Icon name="pencil" /></span>
                  <div><b>{t.title}</b><small>{t.course} &middot; {t.n_q} questions &middot; {t.duration_min} min</small></div>
                  <span className="muted small">{t.n_att} written{t.avg_pct !== null ? `, average ${Math.trunc(t.avg_pct)}%` : ''}</span>
                </li>
              ))}
            </ul>
          ) : <Empty icon="pencil" title="No tests yet.">Create the first one below.</Empty>}
        </Card>
        <Card title="Create a test">
          <form onSubmit={(e) => save(e, mine)} noValidate>
            <div className="row three">
              <Field id="tc" label="Course">
                <select name="course_id" value={head.course_id} onChange={(e) => setHead({ ...head, course_id: e.target.value })}>
                  {mine.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </Field>
              <Field id="tt" label="Title" error={errs.title}><input name="title" value={head.title} onChange={(e) => setHead({ ...head, title: e.target.value })} /></Field>
              <Field id="td" label="Minutes" error={errs.duration_min}><input type="number" name="duration_min" min={1} value={head.duration_min} onChange={(e) => setHead({ ...head, duration_min: e.target.value })} /></Field>
            </div>
            {qs.map((x, i) => (
              <fieldset className="qedit" key={i}>
                <legend>Question {i + 1}{qs.length > 1 && <button type="button" className="link" onClick={() => setQs(qs.filter((_, j) => j !== i))}>Remove</button>}</legend>
                <Field id={`q${i}`} label="Question" error={errs[`q${i + 1}_text`]}><input name={`q${i + 1}_text`} value={x.text} onChange={setQ(i, 'text')} /></Field>
                <div className="row">{['a', 'b', 'c', 'd'].map((k) => (
                  <Field key={k} id={`q${i}${k}`} label={`Option ${k.toUpperCase()}`}><input name={`q${i + 1}_${k}`} value={x[k]} onChange={setQ(i, k)} /></Field>
                ))}</div>
                <div className="row">
                  <Field id={`q${i}ans`} label="Right option"><select name={`q${i + 1}_ans`} value={x.ans} onChange={setQ(i, 'ans')}>{['a', 'b', 'c', 'd'].map((k) => <option key={k} value={k}>{k.toUpperCase()}</option>)}</select></Field>
                  <Field id={`q${i}t`} label="Topic" hint="Used for the weak-topic report"><input name={`q${i + 1}_topic`} value={x.topic} onChange={setQ(i, 'topic')} /></Field>
                </div>
              </fieldset>
            ))}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setQs([...qs, blankQ()])}>Add another question</button>
              <button className={`btn${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Save test</button>
            </div>
          </form>
        </Card>
      </Page>
    )}</Load>
  );
}

export function TeachDoubts() {
  const q = useApi('/teach/doubts');
  const [run, busy] = useAction(q.reload);
  const [errs, setErrs] = useState({});
  const answer = (e, id) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.answer.value.trim()) {
      setErrs({ [id]: 'Write the answer before sending.' });
      return form.answer.focus();
    }
    setErrs({});
    run(() => api(`/teach/doubts/${id}/answer`, { method: 'POST', body: { answer: form.answer.value } }), form);
  };
  return (
    <Load q={q}>{({ doubts }) => {
      const waiting = doubts.filter((d) => d.status !== 'Answered');
      const answered = doubts.filter((d) => d.status === 'Answered');
      return (
        <Page narrow title="Doubts" sub={waiting.length ? `${waiting.length} waiting for your answer.` : 'Every doubt has an answer.'}>
          {waiting.length ? waiting.map((d) => (
            <article className="card thread" key={d.id}>
              <div className="thread-meta"><Tag kind="wait">Waiting</Tag><b>{d.student}</b><span>{d.course} &middot; {d.topic} &middot; {nice(d.asked_at)}</span></div>
              <p className="question">{d.text}</p>
              <form onSubmit={(e) => answer(e, d.id)} noValidate>
                <div className={`field${errs[d.id] ? ' has-err' : ''}`}>
                  <textarea name="answer" placeholder="Write your answer" aria-label={`Answer to ${d.student}`} aria-invalid={errs[d.id] ? 'true' : undefined} />
                  {errs[d.id] && <small className="err">{errs[d.id]}</small>}
                </div>
                <button className="btn" type="submit" disabled={busy}>Send answer</button>
              </form>
            </article>
          )) : <Card><Empty icon="check" title="No doubt waiting.">New questions from your students appear here.</Empty></Card>}
          {answered.length > 0 && (
            <>
              <div className="section-head"><h2>Answered</h2></div>
              {answered.map((d) => (
                <article className="card thread quiet" key={d.id}>
                  <div className="thread-meta"><Tag kind="ok">Answered</Tag><b>{d.student}</b><span>{d.course} &middot; {d.topic}</span></div>
                  <p className="question">{d.text}</p>
                  <div className="answer">{d.answer}</div>
                </article>
              ))}
            </>
          )}
        </Page>
      );
    }}</Load>
  );
}
