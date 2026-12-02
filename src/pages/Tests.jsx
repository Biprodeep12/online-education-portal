// FR-5 Online tests: list, timed paper with auto-submit, result with solutions.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, nice, pct, useApi, useSaved } from '../api.js';
import { useSession } from '../session.jsx';
import { Card, Empty, ErrorView, Flash, Load, Loading, Meter, Page } from '../components/Layout.jsx';
import Icon from '../components/Icon.jsx';

export function TestList() {
  const q = useApi('/tests');
  return (
    <Load q={q}>{({ tests }) => {
      const todo = tests.filter((t) => !t.submitted_at && t.is_open);
      const done = tests.filter((t) => t.submitted_at);
      return (
        <Page title="Tests" sub="Each test can be written once. The timer keeps running if you leave the page.">
          <div className="section-head"><h2>To write</h2></div>
          {todo.length ? (
            <div className="test-grid">
              {todo.map((t) => (
                <article className="test-card" key={t.id}>
                  <small>{t.course}</small>
                  <h3>{t.title}</h3>
                  <p className="muted"><Icon name="clock" /> {t.duration_min} minutes &middot; {t.n_q} questions</p>
                  <Link className="btn" to={`/test/${t.id}`}>{t.attempt_id ? 'Resume test' : 'Start test'}</Link>
                </article>
              ))}
            </div>
          ) : <Card><Empty icon="check" title="No test waiting.">New tests from your teachers will show up here.</Empty></Card>}
          <div className="section-head"><h2>Results</h2></div>
          <Card flush>
            {done.length ? (
              <ul className="list results">
                {done.map((t) => {
                  const p = pct(t.score, t.total);
                  return (
                    <li key={t.id}>
                      <div><b>{t.title}</b><small>{t.course} &middot; {nice(t.submitted_at)}</small></div>
                      <Meter pct={p} tone={p < 50 ? 'bad' : ''} value={`${t.score} / ${t.total}`} />
                      <Link to={`/result/${t.attempt_id}`}>Solutions</Link>
                    </li>
                  );
                })}
              </ul>
            ) : <Empty icon="pencil" title="No result yet.">Write a test to see your score and the solutions.</Empty>}
          </Card>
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
      flash(`${ex.message} Your answers are still on this page; try again.`, 'error');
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
        ? <p><b>{blank} question{blank === 1 ? ' is' : 's are'} not answered.</b> You cannot change answers after submitting.</p>
        : <p>All {questions.length} questions are answered. You cannot change answers after submitting.</p>,
      ok: 'Submit test',
    });
    if (ok) submit();
  };

  return (
    <div className="narrow">
      <Flash />
      <div className="page-head exam-bar" aria-label="Test status">
        <div>
          <h1>{t.title}</h1>
          <small>{t.course} &middot; {answered} of {questions.length} answered</small>
        </div>
        <div className={`timer${left <= 60 ? ' low' : ''}`} role="timer" aria-label="Time left">
          <Icon name="clock" size={18} /><span id="timer">{mmss(Math.max(0, left))}</span>
        </div>
      </div>
      <form id="test-form" onSubmit={handIn}>
        {questions.map((x, i) => (
          <fieldset className="qblock" key={x.id} id={`q-${i + 1}`}>
            <legend><span className="qnum">Question {i + 1}</span>{x.text}</legend>
            <div className="opts">
              {['a', 'b', 'c', 'd'].map((k) => (
                <label className={`opt${answers[x.id] === k ? ' picked' : ''}`} key={k}>
                  <input type="radio" name={`q${x.id}`} value={k} checked={answers[x.id] === k}
                    onChange={() => setAnswers({ ...answersRef.current, [x.id]: k })} />
                  <span className="key">{k.toUpperCase()}</span>
                  <span>{x[`opt_${k}`]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="submit-row">
          <span className="muted">{answered} of {questions.length} answered</span>
          <button className={`btn big${sending ? ' busy' : ''}`} type="submit" disabled={sending}>Submit test</button>
        </div>
      </form>
    </div>
  );
}

export function Result({ aid }) {
  const q = useApi(`/results/${aid}`);
  return (
    <Load q={q}>{({ attempt: a, questions, answers }) => {
      const state = (x) => (!answers[String(x.id)] ? 'blank' : answers[String(x.id)] === x.answer ? 'right' : 'wrong');
      const right = questions.filter((x) => state(x) === 'right').length;
      const p = pct(a.score, a.total);
      return (
        <Page narrow back={['Tests', '/tests']} title={a.title} sub={`Submitted ${nice(a.submitted_at)}`}>
          <section className={`card score ${p < 50 ? 'low' : ''}`}>
            <div className="score-big">{a.score}<small>/{a.total}</small></div>
            <div>
              <b>{p >= 75 ? 'Well done.' : p >= 50 ? 'Good effort.' : 'Worth another look.'}</b>
              <p className="muted">{right} of {questions.length} answers right ({p}%). Read the solutions below.</p>
            </div>
          </section>
          {questions.map((x, i) => {
            const mine = answers[String(x.id)];
            const s = state(x);
            return (
              <div className={`qblock solved ${s}`} key={x.id}>
                <p className="qnum">Question {i + 1} &middot; {x.topic}<span>{s === 'right' ? `${x.marks}/${x.marks}` : `0/${x.marks}`}</span></p>
                <p className="qtext">{x.text}</p>
                <p>Your answer: {mine ? <b className={s === 'right' ? 'right-t' : 'wrong-t'}>{x[`opt_${mine}`]}</b> : <b className="wrong-t">not answered</b>}</p>
                {s !== 'right' && <p>Correct answer: <b className="right-t">{x[`opt_${x.answer}`]}</b></p>}
                {x.solution && <p className="solution">{x.solution}</p>}
              </div>
            );
          })}
        </Page>
      );
    }}</Load>
  );
}
