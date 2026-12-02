// FR-5 Online tests: list, timed paper with auto-submit, result with solutions.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, nice, pct, useApi, useSaved } from '../api.js';
import { useSession } from '../session.jsx';
import { Block, Empty, ErrorView, Flash, Load, Loading, Meter, Page, Seg, Tag } from '../components/Layout.jsx';
import Icon from '../components/Icon.jsx';

export function TestList() {
  const q = useApi('/tests');
  return (
    <Load q={q}>{({ tests }) => {
      const todo = tests.filter((t) => !t.submitted_at && t.is_open);
      const done = tests.filter((t) => t.submitted_at);
      const closed = tests.filter((t) => !t.submitted_at && !t.is_open);
      return (
        <Page title="Tests" sub="Each test can be written once. The timer keeps running if you close the page, and the paper is handed in when it reaches zero.">
          <Block title="To write" flush tools={<small>{todo.length} open</small>}>
            {todo.length ? (
              <ul className="rows">
                {todo.map((t) => (
                  <li key={t.id}>
                    <div className="when"><b>{t.duration_min} min</b>{t.n_q} questions</div>
                    <div className="what"><b>{t.title}</b><small>{t.course}{t.attempt_id ? ' · started, time is running' : ''}</small></div>
                    <Link className={`btn small${t.attempt_id ? '' : ' ghost'}`} to={`/test/${t.id}`}>{t.attempt_id ? 'Resume' : 'Start'}</Link>
                  </li>
                ))}
              </ul>
            ) : <Empty title="No test waiting.">New tests from your teachers will show up here.</Empty>}
          </Block>
          <Block title="Results" flush>
            {done.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Test</th><th>Course</th><th style={{ width: '34%' }}>Score</th><th /></tr></thead>
                  <tbody>
                    {done.map((t) => {
                      const p = pct(t.score, t.total);
                      return (
                        <tr key={t.id}>
                          <td>{t.title}<span className="sub-line">{nice(t.submitted_at)}</span></td>
                          <td>{t.course}</td>
                          <td><Meter pct={p} tone={`bare ${p < 50 ? 'bad' : ''}`} value={`${t.score} / ${t.total} (${p}%)`} /></td>
                          <td className="num"><Link to={`/result/${t.attempt_id}`}>Solutions</Link></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : <Empty title="No result yet.">Write a test to see your score and the solutions.</Empty>}
          </Block>
          {closed.length > 0 && (
            <Block title="Closed by the teacher" flush>
              <ul className="rows">{closed.map((t) => <li key={t.id}><div className="when"><b>{t.duration_min} min</b></div><div className="what"><b>{t.title}</b><small>{t.course}</small></div><Tag>Closed</Tag></li>)}</ul>
            </Block>
          )}
        </Page>
      );
    }}</Load>
  );
}

const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function TakeTest({ id }) {
  const { flash, confirm } = useSession();
  const navigate = useNavigate();
  const [paper, setPaper] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [left, setLeft] = useState(null);
  // answers are kept on this device as well, so a refresh does not lose them
  const [answers, setAnswers] = useSaved(`test-${id}`, {});
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const sent = useRef(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    api(`/tests/${id}/start`, { method: 'POST' })
      .then((d) => { setPaper(d); setLeft(d.remaining); })
      .catch((ex) => {
        if (ex.status === 401) return navigate(`/login?next=/test/${id}`, { replace: true });
        if (ex.status === 404) return setNotFound(true);
        if (ex.body.attempt_id) {
          flash(ex.message, 'warn', `/result/${ex.body.attempt_id}`);
          return navigate(`/result/${ex.body.attempt_id}`, { replace: true });
        }
        flash(ex.message, 'error', '/tests');
        navigate('/tests', { replace: true });
      });
  }, [id, flash, navigate]);

  const submit = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    setSending(true);
    try {
      const d = await api(`/tests/${id}/submit`, { method: 'POST', body: { answers: answersRef.current } });
      try { localStorage.removeItem(`oep:test-${id}`); } catch { /* ignore */ }
      if (d.message) flash(d.message, 'warn', `/result/${d.attempt_id}`);
      navigate(`/result/${d.attempt_id}`);
    } catch (ex) {
      sent.current = false;
      setSending(false);
      flash(`${ex.message} Your answers are still saved on this page; try again.`, 'error');
    }
  }, [id, flash, navigate]);

  // count down once a second and hand the paper in at 00:00
  useEffect(() => {
    if (left === null) return undefined;
    if (left <= 0) { submit(); return undefined; }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left, submit]);

  // warn before closing the tab in the middle of a paper
  useEffect(() => {
    if (!paper) return undefined;
    const warn = (e) => { if (!sent.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [paper]);

  if (notFound) return <ErrorView />;
  if (!paper) return <Loading label="Opening the paper" />;
  const { test: t, questions } = paper;
  const answered = questions.filter((x) => answers[x.id]).length;
  const blank = questions.length - answered;

  const handIn = async (e) => {
    e.preventDefault();
    const ok = await confirm({
      title: 'Submit the test?',
      body: blank
        ? <p><b>{blank} question{blank === 1 ? ' is' : 's are'} not answered.</b> Unanswered questions get no marks. You cannot change answers after submitting.</p>
        : <p>All {questions.length} questions are answered. You cannot change answers after submitting.</p>,
      ok: 'Submit test',
    });
    if (ok) submit();
  };

  return (
    <>
      <Flash />
      <div className="page-head exam-bar" aria-label="Test status">
        <div className="exam-title">
          <h1>{t.title}</h1>
          <small>{t.course} &middot; {questions.length} questions &middot; {t.duration_min} minutes</small>
        </div>
        <div className={`timer${left <= 60 ? ' low' : ''}`} role="timer" aria-label="Time left">
          <Icon name="clock" /><span id="timer">{mmss(Math.max(0, left))}</span>
        </div>
      </div>
      <div className="exam">
        <form id="test-form" onSubmit={handIn}>
          {questions.map((x, i) => (
            <fieldset className="qblock" key={x.id} id={`q-${i + 1}`} style={{ margin: '0 0 16px', minWidth: 0 }}>
              <div className="qhead"><span>Question {i + 1} of {questions.length}</span><span>{x.marks} marks</span></div>
              <legend className="qtext" style={{ padding: 0, float: 'left', width: '100%' }}>{x.text}</legend>
              <div style={{ clear: 'both' }}>
                {['a', 'b', 'c', 'd'].map((k) => (
                  <label className="opt" key={k}>
                    <input type="radio" name={`q${x.id}`} value={k} checked={answers[x.id] === k}
                      onChange={() => setAnswers({ ...answersRef.current, [x.id]: k })} />
                    <span className="key">{k.toUpperCase()}</span>
                    <span>{x[`opt_${k}`]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="form-actions" style={{ marginTop: 8 }}>
            <button className={`btn${sending ? ' busy' : ''}`} type="submit" disabled={sending}>Submit test</button>
            <span className="muted">{answered} of {questions.length} answered</span>
          </div>
        </form>
        <aside className="navigator" aria-label="Question navigator">
          <h2>Questions</h2>
          <div className="legend"><span><i className="done" />Answered</span><span><i />Not yet</span></div>
          <div className="qgrid">
            {questions.map((x, i) => (
              <a key={x.id} href={`#q-${i + 1}`} className={answers[x.id] ? 'done' : ''} aria-label={`Question ${i + 1}${answers[x.id] ? ', answered' : ''}`}>{i + 1}</a>
            ))}
          </div>
          <p className="saved" style={{ margin: 0 }}>{answered} of {questions.length} answered. Answers are saved on this device as you go.</p>
        </aside>
      </div>
    </>
  );
}

export function Result({ aid }) {
  const { me } = useSession();
  const q = useApi(`/results/${aid}`);
  const [show, setShow] = useState('all');
  return (
    <Load q={q}>{({ attempt: a, questions, answers }) => {
      const state = (x) => (!answers[String(x.id)] ? 'blank' : answers[String(x.id)] === x.answer ? 'right' : 'wrong');
      const count = (s) => questions.filter((x) => state(x) === s).length;
      const p = pct(a.score, a.total);
      const list = show === 'all' ? questions : questions.filter((x) => state(x) !== 'right');
      const back = me.role === 'student' ? ['Tests', '/tests'] : me.role === 'parent' ? ["Child's report", `/progress/${me.child_id}`] : ['Batch report', '/teach/report'];
      return (
        <Page crumb={[back, 'Result']} title={a.title} sub={`Submitted ${nice(a.submitted_at)}`}
          actions={<Link className="btn ghost" to={back[1]}>Back to {back[0].toLowerCase()}</Link>}>
          <div className="block score">
            <div className="score-big">{a.score}<small> / {a.total}</small></div>
            <div>
              <Meter label="Score" pct={p} tone={p < 50 ? 'bad' : ''} value={`${p}%`} />
              <p className="muted" style={{ margin: '6px 0 0' }}>{count('right')} right &middot; {count('wrong')} wrong &middot; {count('blank')} not answered</p>
            </div>
          </div>
          <div className="block-head" style={{ marginTop: 24 }}>
            <h2>Solutions</h2>
            <Seg label="Show" value={show} onChange={setShow} options={[['all', 'All', questions.length], ['miss', 'Wrong or blank', count('wrong') + count('blank')]]} />
          </div>
          {list.length ? list.map((x) => {
            const mine = answers[String(x.id)];
            const s = state(x);
            return (
              <div className={`qblock ${s === 'right' ? 'right' : 'wrong'}`} key={x.id}>
                <div className="qhead"><span>Question {questions.indexOf(x) + 1} &middot; {x.topic}</span><span>{s === 'right' ? `${x.marks} / ${x.marks}` : `0 / ${x.marks}`}</span></div>
                <div className="qtext">{x.text}</div>
                <dl className="answer-key">
                  <dt>Your answer</dt><dd>{mine ? <span className={mine === x.answer ? 'right-t' : 'wrong-t'}>{x[`opt_${mine}`]}</span> : <span className="wrong-t">Not answered</span>}</dd>
                  {s !== 'right' && (<><dt>Correct answer</dt><dd className="right-t">{x[`opt_${x.answer}`]}</dd></>)}
                </dl>
                {x.solution && <div className="solution">{x.solution}</div>}
              </div>
            );
          }) : <Block><Empty title="Every answer is right.">Nothing to revise in this test.</Empty></Block>}
        </Page>
      );
    }}</Load>
  );
}
