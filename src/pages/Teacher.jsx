// Teacher desk: lessons (FR-3), live classes (FR-4), tests (FR-5), doubts (FR-6), batch report (FR-7).
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, clock, dayName, nice, pct, toDate, useApi, useNow, useSaved, until } from '../api.js';
import { useSession } from '../session.jsx';
import { Block, Empty, Field, Load, Meter, Page, SearchBox, Seg, Tag, focusFirstError, usePages, useSort, validate } from '../components/Layout.jsx';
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

export function TeacherHome() {
  const { me } = useSession();
  const q = useApi('/teach/home');
  const now = useNow();
  return (
    <Load q={q}>{({ mine, pending, upcoming }) => {
      const next = upcoming[0];
      return (
        <Page crumb={`Teacher · ${me.subject || ''}`} title={me.name}
          sub={`${pending.length ? `${pending.length} doubt${pending.length === 1 ? '' : 's'} waiting for you` : 'No doubt waiting'}${next ? `. Next class: ${next.topic}, ${dayName(next.starts_at, now).toLowerCase()} at ${clock(next.starts_at)}.` : '.'}`}
          actions={<Link className="btn" to="/teach/classes">Schedule a class</Link>}>
          <div className="cols c-2">
            <Block title="Doubts waiting" flush tools={<Link to="/teach/doubts">Open doubt desk</Link>}>
              {pending.length ? (
                <ul className="rows two">
                  {pending.slice(0, 5).map((d) => (
                    <li key={d.id}>
                      <div className="what"><b>{d.text}</b><small>{d.student} &middot; {d.course} &middot; {d.topic} &middot; {nice(d.asked_at)}</small></div>
                      <Link className="btn small ghost" to="/teach/doubts">Answer</Link>
                    </li>
                  ))}
                </ul>
              ) : <Empty title="All doubts answered.">New doubts from your students land here.</Empty>}
            </Block>
            <Block title="Classes ahead" flush tools={<Link to="/teach/classes">All classes</Link>}>
              {upcoming.length ? (
                <ul className="rows">
                  {upcoming.slice(0, 5).map((c) => (
                    <li key={c.id}>
                      <div className={`when${c.state === 'live' ? ' live' : ''}`}><b>{c.state === 'live' ? 'Live now' : dayName(c.starts_at, now)}</b>{clock(c.starts_at)}</div>
                      <div className="what"><b>{c.topic}</b><small>{c.title}{c.state !== 'live' && ` · ${until(c.starts_at, now)}`}</small></div>
                      <Link to={`/teach/classes/${c.id}/attendance`}>Attendance</Link>
                    </li>
                  ))}
                </ul>
              ) : <Empty title="Nothing scheduled."><Link to="/teach/classes">Schedule a class</Link></Empty>}
            </Block>
          </div>
          <Block title="My courses" flush>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Course</th><th>Batch</th><th className="num">Students</th><th /></tr></thead>
                <tbody>
                  {mine.map((c) => (
                    <tr key={c.id}><td>{c.title}<span className="sub-line">Class {c.class_level} &middot; {c.board}</span></td><td>{c.batch || '-'}</td>
                      <td className="num">{c.n_students}</td><td className="num"><Link to={`/teach/report?course_id=${c.id}`}>Batch report</Link></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Block>
        </Page>
      );
    }}</Load>
  );
}

const VIDEO = /\.(mp4|webm)$/i;

export function TeachContent() {
  const q = useApi('/teach/content');
  const [run, busy] = useAction(q.reload);
  const [course, setCourse] = useSaved('teach-content-course', '');
  const [errs, setErrs] = useState({});
  const submit = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const v = validate(Object.fromEntries(fd), {
      chapter: (x) => (x ? '' : 'Write the chapter name.'),
      topic: (x) => (x ? '' : 'Write the topic of this lesson.'),
    });
    const video = fd.get('video');
    const notes = fd.get('notes');
    if (video?.size && !VIDEO.test(video.name)) v.video = 'Only MP4 or WebM videos.';
    if (notes?.size && !/\.pdf$/i.test(notes.name)) v.notes = 'Only PDF files.';
    if (!video?.size && !notes?.size && !String(fd.get('notes_text') || '').trim()) v.notes_text = 'Add a video, a PDF or some notes text.';
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    run(() => api('/teach/content', { method: 'POST', form: fd }), form);
  };
  return (
    <Load q={q}>{({ mine, lessons }) => {
      const list = lessons.filter((l) => !course || String(l.course_id) === String(course));
      return (
        <Page title="Lessons and notes" sub="Published lessons open for every student enrolled in the course.">
          <div className="cols c-main">
            <Block title="Published lessons" flush tools={
              <select aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value)} style={{ width: 'auto' }}>
                <option value="">All my courses</option>{mine.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            }>
              {list.length ? (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Topic</th><th>Chapter</th><th>Material</th></tr></thead>
                    <tbody>
                      {list.map((l) => (
                        <tr key={l.id}><td>{l.topic}<span className="sub-line">{l.title}</span></td><td>{l.chapter}</td>
                          <td>{[l.video_file && 'Video', l.notes_file && 'PDF', l.notes_text && 'Text'].filter(Boolean).join(', ')}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <Empty title="No lessons yet.">Use the form to publish the first one.</Empty>}
            </Block>
            <div className="sticky">
              <Block title="Publish a lesson">
                <form onSubmit={submit} noValidate>
                  <Field id="lc" label="Course"><select name="course_id" defaultValue={course || undefined}>{mine.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
                  <Field id="lch" label="Chapter" error={errs.chapter}><input name="chapter" placeholder="e.g. Trigonometry" /></Field>
                  <Field id="lt" label="Topic" error={errs.topic}><input name="topic" placeholder="e.g. Heights and distances" /></Field>
                  <Field id="lv" label="Video" hint="MP4 or WebM" error={errs.video}><input type="file" name="video" accept=".mp4,.webm" /></Field>
                  <Field id="ln" label="Notes" hint="PDF" error={errs.notes}><input type="file" name="notes" accept=".pdf" /></Field>
                  <Field id="lx" label="Or type short notes" error={errs.notes_text}><textarea name="notes_text" /></Field>
                  <div className="form-actions"><button className={`btn${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Publish lesson</button></div>
                </form>
              </Block>
            </div>
          </div>
        </Page>
      );
    }}</Load>
  );
}

export function TeachClasses() {
  const q = useApi('/teach/classes');
  const [run, busy] = useAction(q.reload);
  const [show, setShow] = useSaved('teach-class-filter', 'ahead');
  const [errs, setErrs] = useState({});
  const now = useNow();
  const submit = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const v = validate(body, {
      topic: (x) => (x ? '' : 'Write what the class is about.'),
      starts_at: (x) => (!x ? 'Pick the date and time.' : toDate(x) < new Date() ? 'Class time cannot be in the past.' : ''),
      duration_min: (x) => (Number(x) >= 15 && Number(x) <= 180 ? '' : 'Between 15 and 180 minutes.'),
    });
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    run(() => api('/teach/classes', { method: 'POST', body }), form);
  };
  return (
    <Load q={q}>{({ mine, classes }) => {
      const isPast = (c) => new Date(toDate(c.starts_at).getTime() + c.duration_min * 60000) < now;
      const ahead = classes.filter((c) => !isPast(c)).reverse();
      const past = classes.filter(isPast);
      const list = show === 'ahead' ? ahead : past;
      return (
        <Page title="Live classes" sub="Students can join from 10 minutes before the start. Joining marks them present.">
          <div className="cols c-main">
            <Block title="Classes" flush tools={<Seg label="Show" value={show} onChange={setShow} options={[['ahead', 'Coming up', ahead.length], ['past', 'Held', past.length]]} />}>
              {list.length ? (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>When</th><th>Topic</th><th className="num">Present</th><th /></tr></thead>
                    <tbody>
                      {list.map((c) => (
                        <tr key={c.id}>
                          <td className="tab">{dayName(c.starts_at, now)}, {clock(c.starts_at)}<span className="sub-line">{c.duration_min} min</span></td>
                          <td>{c.topic}<span className="sub-line">{c.title}</span></td>
                          <td className="num">{c.present} / {c.strength}</td>
                          <td className="num"><Link to={`/teach/classes/${c.id}/attendance`}>Attendance</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <Empty title={show === 'ahead' ? 'No class coming up.' : 'No class held yet.'}>{show === 'ahead' ? 'Use the form to schedule one.' : ''}</Empty>}
            </Block>
            <div className="sticky">
              <Block title="Schedule a class">
                <form onSubmit={submit} noValidate>
                  <Field id="cc" label="Course and batch"><select name="course_id">{mine.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.batch})</option>)}</select></Field>
                  <Field id="ct" label="Topic" error={errs.topic}><input name="topic" placeholder="e.g. Statistics: mean and median" /></Field>
                  <Field id="cs" label="Date and time" error={errs.starts_at}><input type="datetime-local" name="starts_at" /></Field>
                  <Field id="cd" label="Duration (minutes)" error={errs.duration_min}><input type="number" name="duration_min" defaultValue={60} min={15} max={180} step={5} /></Field>
                  <div className="form-actions"><button className={`btn${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Save schedule</button></div>
                </form>
              </Block>
            </div>
          </div>
        </Page>
      );
    }}</Load>
  );
}

const ATT_COLS = { name: (r) => r.name, status: (r) => (r.joined_at ? 0 : 1), joined: (r) => r.joined_at || '' };

export function Attendance({ id }) {
  const q = useApi(`/teach/classes/${id}/attendance`);
  const rows = q.data?.rows || [];
  const [sorted, th] = useSort(rows, ATT_COLS);
  return (
    <Load q={q}>{({ class: c }) => {
      const present = rows.filter((r) => r.joined_at).length;
      return (
        <Page crumb={[['Live classes', '/teach/classes'], 'Attendance']} title={c.topic} sub={`${c.title} · ${nice(c.starts_at)} · ${c.duration_min} min`}
          actions={<Link className="btn ghost" to="/teach/classes">Back to classes</Link>}>
          <div className="block" style={{ paddingTop: 14, paddingBottom: 14 }}>
            <Meter label="Present" pct={pct(present, rows.length)} value={`${present} of ${rows.length} students`} />
          </div>
          <Block flush>
            {rows.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr>{th('name', 'Student')}<th>Email</th>{th('status', 'Status')}{th('joined', 'Joined at')}</tr></thead>
                  <tbody>
                    {sorted.map((r) => (
                      <tr key={r.email}><td>{r.name}</td><td>{r.email}</td>
                        <td>{r.joined_at ? <Tag kind="ok">Present</Tag> : <Tag kind="bad">Absent</Tag>}</td>
                        <td className="tab">{r.joined_at ? nice(r.joined_at) : ''}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <Empty title="No student in this batch yet." />}
          </Block>
        </Page>
      );
    }}</Load>
  );
}

const blankQ = () => ({ text: '', a: '', b: '', c: '', d: '', ans: 'a', marks: 2, topic: '', sol: '' });

export function TeachTests() {
  const { confirm, flash } = useSession();
  const q = useApi('/teach/tests');
  const [run, busy] = useAction(q.reload);
  const [head, setHead] = useState({ course_id: '', title: '', duration_min: 10 });
  const [qs, setQs] = useState([blankQ(), blankQ(), blankQ()]);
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
      if (filled && filled < 5) v[`q${i + 1}_text`] = 'Fill the question and all four options, or leave the whole question empty.';
    });
    if (!qs.some((x) => x.text.trim())) v.q1_text = 'Add at least one question.';
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    const body = { ...head, course_id: head.course_id || mine[0]?.id, questions: qs };
    if (await run(() => api('/teach/tests', { method: 'POST', body }))) {
      setHead({ ...head, title: '' });
      setQs([blankQ(), blankQ(), blankQ()]);
    }
  };
  const toggle = async (t) => {
    if (t.is_open && !(await confirm({ title: `Close "${t.title}"?`, body: <p>Students who have not started it will not be able to write it until you open it again.</p>, ok: 'Close test' }))) return;
    try {
      await api(`/teach/tests/${t.id}/toggle`, { method: 'POST' });
      flash(t.is_open ? 'Test closed.' : 'Test opened for students.', 'ok');
      q.reload();
    } catch (ex) {
      flash(ex.message, 'error');
    }
  };

  return (
    <Load q={q}>{({ mine, tests }) => (
      <Page title="Tests" sub="Multiple-choice tests with a timer. Marks and solutions are shown to the student after submitting.">
        <Block title="My tests" flush>
          {tests.length ? (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Test</th><th className="num">Questions</th><th className="num">Attempts</th><th style={{ width: '24%' }}>Class average</th><th>Status</th></tr></thead>
                <tbody>
                  {tests.map((t) => (
                    <tr key={t.id}>
                      <td>{t.title}<span className="sub-line">{t.course} &middot; {t.duration_min} min</span></td>
                      <td className="num">{t.n_q}</td><td className="num">{t.n_att}</td>
                      <td>{t.avg_pct !== null ? <Meter pct={t.avg_pct} tone={`bare ${t.avg_pct < 50 ? 'bad' : ''}`} value={`${Math.trunc(t.avg_pct)}%`} /> : <span className="muted">No attempt yet</span>}</td>
                      <td>
                        <Tag kind={t.is_open ? 'ok' : ''}>{t.is_open ? 'Open' : 'Closed'}</Tag>{' '}
                        <button type="button" className="btn quiet small" onClick={() => toggle(t)}>{t.is_open ? 'Close' : 'Open'}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty title="No tests yet.">Create the first one below.</Empty>}
        </Block>
        <Block title="Create a test">
          <form onSubmit={(e) => save(e, mine)} noValidate>
            <div className="row">
              <Field id="tc" label="Course">
                <select name="course_id" value={head.course_id} onChange={(e) => setHead({ ...head, course_id: e.target.value })}>
                  {mine.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </Field>
              <Field id="tt" label="Title" error={errs.title}><input name="title" value={head.title} onChange={(e) => setHead({ ...head, title: e.target.value })} /></Field>
              <Field id="td" label="Duration (minutes)" error={errs.duration_min}><input type="number" name="duration_min" min={1} value={head.duration_min} onChange={(e) => setHead({ ...head, duration_min: e.target.value })} /></Field>
            </div>
            {qs.map((x, i) => (
              <fieldset className="qblock" key={i} style={{ padding: '16px 20px', background: 'var(--sunk)' }}>
                <div className="qhead">
                  <span>Question {i + 1}</span>
                  {qs.length > 1 && <button type="button" className="btn quiet small" onClick={() => setQs(qs.filter((_, j) => j !== i))}><Icon name="x" size={14} /> Remove</button>}
                </div>
                <Field id={`q${i}`} label="Question" error={errs[`q${i + 1}_text`]}><input name={`q${i + 1}_text`} value={x.text} onChange={setQ(i, 'text')} /></Field>
                <div className="row">{['a', 'b', 'c', 'd'].map((k) => (
                  <Field key={k} id={`q${i}${k}`} label={`Option ${k.toUpperCase()}`}><input name={`q${i + 1}_${k}`} value={x[k]} onChange={setQ(i, k)} /></Field>
                ))}</div>
                <div className="row">
                  <Field id={`q${i}ans`} label="Correct option"><select name={`q${i + 1}_ans`} value={x.ans} onChange={setQ(i, 'ans')}>{['a', 'b', 'c', 'd'].map((k) => <option key={k} value={k}>{k.toUpperCase()}</option>)}</select></Field>
                  <Field id={`q${i}m`} label="Marks"><input type="number" min={1} name={`q${i + 1}_marks`} value={x.marks} onChange={setQ(i, 'marks')} /></Field>
                  <Field id={`q${i}t`} label="Topic"><input name={`q${i + 1}_topic`} value={x.topic} onChange={setQ(i, 'topic')} /></Field>
                  <Field id={`q${i}s`} label="Solution"><input name={`q${i + 1}_sol`} value={x.sol} onChange={setQ(i, 'sol')} /></Field>
                </div>
              </fieldset>
            ))}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setQs([...qs, blankQ()])}>Add question</button>
              <button className={`btn${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Save test</button>
            </div>
          </form>
        </Block>
      </Page>
    )}</Load>
  );
}

export function TeachDoubts() {
  const q = useApi('/teach/doubts');
  const [run, busy] = useAction(q.reload);
  const [show, setShow] = useSaved('teach-doubt-filter', 'Assigned');
  const [course, setCourse] = useSaved('teach-doubt-course', '');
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
      const courses = [...new Set(doubts.map((d) => d.course))];
      const inCourse = doubts.filter((d) => !course || d.course === course);
      const waiting = inCourse.filter((d) => d.status !== 'Answered').length;
      const list = inCourse.filter((d) => !show || (show === 'Answered' ? d.status === 'Answered' : d.status !== 'Answered'));
      return (
        <Page title="Doubt desk" sub="Doubts from students of your courses. Oldest waiting doubts are worth answering first.">
          <div className="toolbar">
            <Seg label="Filter doubts" value={show} onChange={setShow} options={[['Assigned', 'Waiting', waiting], ['Answered', 'Answered', inCourse.length - waiting], ['', 'All', inCourse.length]]} />
            <select aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value)}>
              <option value="">All courses</option>{courses.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="block narrow">
            {list.length ? list.map((d) => (
              <article className="thread" key={d.id}>
                <div className="thread-meta">
                  <Tag kind={d.status === 'Answered' ? 'ok' : 'wait'}>{d.status === 'Answered' ? 'Answered' : 'Waiting'}</Tag>
                  <b style={{ color: 'var(--ink)' }}>{d.student}</b><span>{d.course} &middot; {d.topic}</span><span>{nice(d.asked_at)}</span>
                </div>
                <q>{d.text}</q>
                {d.image_file && <p style={{ margin: '6px 0 0' }}><a href={`/files/${d.image_file}`}>Attached photo</a></p>}
                {d.answer ? <div className="answer">{d.answer}</div> : (
                  <form onSubmit={(e) => answer(e, d.id)} noValidate>
                    <div className={`field${errs[d.id] ? ' has-err' : ''}`}>
                      <textarea name="answer" placeholder="Write the answer" aria-label={`Answer to ${d.student}`} aria-invalid={errs[d.id] ? 'true' : undefined} />
                      {errs[d.id] && <small className="err">{errs[d.id]}</small>}
                    </div>
                    <div className="form-actions" style={{ marginTop: 8 }}><button className="btn small" type="submit" disabled={busy}>Send answer</button></div>
                  </form>
                )}
              </article>
            )) : <Empty title={show === 'Assigned' ? 'No doubt waiting.' : 'Nothing in this list.'}>{show === 'Assigned' ? 'Every doubt has an answer.' : 'Try another filter.'}</Empty>}
          </div>
        </Page>
      );
    }}</Load>
  );
}

const REPORT_COLS = {
  name: (r) => r.student.name,
  lessons: (r) => r.lesson_pct,
  att: (r) => r.att_pct,
  test: (r) => r.test_pct,
  weak: (r) => r.weak.length,
};

export function BatchReport() {
  const [params, setParams] = useSearchParams();
  const q = useApi(`/teach/report${params.get('course_id') ? `?course_id=${params.get('course_id')}` : ''}`);
  const [find, setFind] = useState('');
  const rows = useMemo(() => (q.data?.rows || []).filter((r) => r.student.name.toLowerCase().includes(find.trim().toLowerCase())), [q.data, find]);
  const [sorted, th] = useSort(rows, REPORT_COLS);
  const [page, pager] = usePages(sorted, 10);
  const val = (p) => (p === null ? '-' : `${p}%`);
  return (
    <Load q={q}>{({ mine, course }) => (
      <Page title="Batch report" sub={course ? `${course.title} · batch ${course.batch || '-'}` : 'You have no course yet.'}>
        <form className="toolbar" onSubmit={(e) => e.preventDefault()}>
          <select name="course_id" aria-label="Course" value={course?.id || ''} onChange={(e) => setParams({ course_id: e.target.value })}>
            {mine.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.batch})</option>)}
          </select>
          <SearchBox value={find} onChange={setFind} placeholder="Find a student" label="Find a student" id="find" name="find" />
        </form>
        {course && (
          <Block flush>
            {rows.length ? (
              <>
                <div className="table-wrap">
                  <table>
                    <thead><tr>{th('name', 'Student')}{th('lessons', 'Lessons', 'num')}{th('att', 'Attendance', 'num')}{th('test', 'Test avg', 'num')}{th('weak', 'Weak topics')}<th /></tr></thead>
                    <tbody>
                      {page.map((r) => (
                        <tr key={r.student.id}>
                          <td>{r.student.name}</td>
                          <td className="num">{val(r.lesson_pct)}</td>
                          <td className="num" style={r.att_pct !== null && r.att_pct < 75 ? { color: 'var(--bad)' } : undefined}>{val(r.att_pct)}</td>
                          <td className="num" style={r.test_pct !== null && r.test_pct < 50 ? { color: 'var(--bad)' } : undefined}>{val(r.test_pct)}</td>
                          <td>{r.weak.length ? r.weak.map((w) => <span key={w}><Tag kind="bad">{w}</Tag> </span>) : <span className="muted">None</span>}</td>
                          <td className="num"><Link to={`/progress/${r.student.id}`}>Details</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {pager}
              </>
            ) : <Empty title={find ? 'No student with that name.' : 'No progress data available.'}>{find ? 'Check the spelling.' : 'No student has joined this course yet.'}</Empty>}
          </Block>
        )}
      </Page>
    )}</Load>
  );
}
