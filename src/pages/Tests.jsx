// FR-5 Online tests: list, timed paper with auto-submit, result with solutions.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, nice, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { ErrorView, Load, Page, Stats, Tag } from '../components/Layout.jsx';

export function TestList() {
  const q = useApi('/tests');
  return (
    <Load q={q}>{({ tests }) => (
      <Page title="Tests">
        <div className="panel">
          <table>
            <thead><tr><th>Test</th><th>Course</th><th className="num">Questions</th><th className="num">Time</th><th>Result</th></tr></thead>
            <tbody>
              {tests.length ? tests.map((t) => (
                <tr key={t.id}>
                  <td>{t.title}</td><td>{t.course}</td><td className="num">{t.n_q}</td><td className="num">{t.duration_min} min</td>
                  <td>
                    {t.submitted_at ? <Link to={`/result/${t.attempt_id}`}>{t.score} / {t.total}</Link>
                      : !t.is_open ? <Tag>Closed</Tag>
                        : <Link className="btn small" to={`/test/${t.id}`}>{t.attempt_id ? 'Resume' : 'Start'}</Link>}
                  </td>
                </tr>
              )) : <tr><td colSpan={5} className="muted">No tests yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Page>
    )}</Load>
  );
}

const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function TakeTest({ id }) {
  const { flash } = useSession();
  const navigate = useNavigate();
  const [paper, setPaper] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [left, setLeft] = useState(null);
  const answers = useRef({});
  const sent = useRef(false);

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
    const d = await api(`/tests/${id}/submit`, { method: 'POST', body: { answers: answers.current } });
    if (d.message) flash(d.message, 'warn', `/result/${d.attempt_id}`);
    navigate(`/result/${d.attempt_id}`);
  }, [id, flash, navigate]);

  // count down once a second and hand the paper in at 00:00
  useEffect(() => {
    if (left === null) return undefined;
    if (left <= 0) { submit(); return undefined; }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left, submit]);

  if (notFound) return <ErrorView />;
  if (!paper) return <div className="loading">Opening the paper...</div>;
  const { test: t, questions } = paper;
  return (
    <Page crumb={t.course} title={t.title}
      sub={`${questions.length} questions · ${t.duration_min} minutes. The paper is submitted automatically when the time ends.`}
      actions={<div className={`timer${left <= 60 ? ' low' : ''}`} id="timer">{mmss(Math.max(0, left))}</div>}>
      <form id="test-form" className="panel" style={{ maxWidth: 820 }} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {questions.map((x, i) => (
          <div className="qblock" key={x.id}>
            <b>Q{i + 1}.</b> {x.text} <small>({x.marks} marks)</small>
            {['a', 'b', 'c', 'd'].map((k) => (
              <label className="opt" key={k}>
                <input type="radio" name={`q${x.id}`} value={k} onChange={() => { answers.current[x.id] = k; }} /> {x[`opt_${k}`]}
              </label>
            ))}
          </div>
        ))}
        <div className="form-actions"><button className="btn" type="submit">Submit test</button></div>
      </form>
    </Page>
  );
}

export function Result({ aid }) {
  const q = useApi(`/results/${aid}`);
  return (
    <Load q={q}>{({ attempt: a, questions, answers }) => (
      <Page crumb="Result" title={a.title} actions={<Link className="btn ghost" to="/tests">All tests</Link>}>
        <Stats items={[
          ['Score', `${a.score} / ${a.total}`],
          ['Percentage', `${a.total ? Math.round((100 * a.score) / a.total) : 0}%`],
          ['Submitted', nice(a.submitted_at)],
        ]} />
        <div className="panel">
          <h2>Solutions</h2>
          {questions.map((x, i) => {
            const mine = answers[String(x.id)];
            return (
              <div className="qblock" key={x.id}>
                <b>Q{i + 1}.</b> {x.text} <small>[{x.topic}]</small><br />
                Your answer: {mine ? <span className={mine === x.answer ? 'right' : 'wrong'}>{x[`opt_${mine}`]}</span> : <span className="wrong">not answered</span>}
                &nbsp; Correct: <span className="right">{x[`opt_${x.answer}`]}</span><br />
                {x.solution && <small>{x.solution}</small>}
              </div>
            );
          })}
        </div>
      </Page>
    )}</Load>
  );
}
