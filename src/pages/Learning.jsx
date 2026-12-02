// FR-3 Lessons and notes, FR-4 timetable and joining a live class (student side).
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, clock, dayName, pct, toDate, until, useApi, useNow } from '../api.js';
import { useSession } from '../session.jsx';
import { Card, Empty, ErrorView, Load, Loading, Meter, Page } from '../components/Layout.jsx';
import Icon from '../components/Icon.jsx';
import { byChapter } from './Courses.jsx';

function useNotEnrolledRedirect(q, courseId) {
  const { flash } = useSession();
  const navigate = useNavigate();
  useEffect(() => {
    if (q.error?.status === 403) {
      const to = `/course/${q.error.body.course_id || courseId || ''}`;
      flash(q.error.message, 'error', to);
      navigate(to, { replace: true });
    }
  }, [q.error, courseId, flash, navigate]);
}

export function Learn({ cid }) {
  const q = useApi(`/learn/${cid}`);
  useNotEnrolledRedirect(q, cid);
  if (q.error?.status === 403) return null;
  return (
    <Load q={q}>{({ course, lessons }) => {
      const done = lessons.filter((l) => l.completed_on).length;
      const next = lessons.find((l) => !l.completed_on);
      return (
        <Page back={['My courses', '/dashboard']} title={course.title}
          actions={next && <Link className="btn big" to={`/lesson/${next.id}`}><Icon name="play" size={14} /> {done ? 'Continue' : 'Start'}</Link>}>
          <Card className="progress-card"><Meter label="Your progress" pct={pct(done, lessons.length)} value={`${done} of ${lessons.length} lessons done`} /></Card>
          {lessons.length ? byChapter(lessons).map(([chap, ls]) => (
            <Card key={chap} title={chap} flush>
              <ul className="lessons">
                {ls.map((l) => (
                  <li key={l.id} className={l.completed_on ? 'done' : ''}>
                    <span className="mark">{l.completed_on ? <Icon name="check" size={14} /> : <Icon name="play" size={12} />}</span>
                    <Link to={`/lesson/${l.id}`}>{l.topic}</Link>
                    <small>{l.completed_on ? 'Done' : l.video_file ? 'Video' : 'Notes'}</small>
                  </li>
                ))}
              </ul>
            </Card>
          )) : <Card><Empty title="No lessons yet.">Lessons appear here as soon as the teacher publishes them.</Empty></Card>}
        </Page>
      );
    }}</Load>
  );
}

export function Lesson({ id }) {
  const { flash } = useSession();
  const q = useApi(`/lessons/${id}`);
  const [busy, setBusy] = useState(false);
  useNotEnrolledRedirect(q);
  if (q.error?.status === 403) return null;
  const complete = async () => {
    setBusy(true);
    try {
      const d = await api(`/lessons/${id}/complete`, { method: 'POST' });
      flash(d.message, 'ok');
      q.reload();
    } catch (ex) {
      flash(ex.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Load q={q}>{({ lesson: l, done, siblings }) => {
      const i = siblings.findIndex((s) => s.id === l.id);
      const prev = siblings[i - 1];
      const next = siblings[i + 1];
      return (
        <Page narrow back={[l.course, `/learn/${l.course_id}`]} title={l.topic} sub={`${l.chapter} · lesson ${i + 1} of ${siblings.length}`}>
          {l.video_file
            ? <div className="player"><video controls src={`/files/${l.video_file}`} /></div>
            : null}
          <Card title="Notes" tools={l.notes_file && <a className="btn ghost small" href={`/files/${l.notes_file}`}><Icon name="download" /> PDF notes</a>}>
            {l.notes_text ? <div className="notes">{l.notes_text}</div> : <p className="muted">Open the PDF notes for this lesson.</p>}
          </Card>
          <div className="lesson-foot">
            {done
              ? <span className="tick"><Icon name="check" /> Completed</span>
              : <button className={`btn big${busy ? ' busy' : ''}`} type="button" onClick={complete} disabled={busy}>Mark as completed</button>}
            <div className="pager">
              {prev && <Link className="btn ghost" to={`/lesson/${prev.id}`}><Icon name="left" /> Previous</Link>}
              {next && <Link className="btn ghost" to={`/lesson/${next.id}`}>Next <Icon name="right" /></Link>}
            </div>
          </div>
        </Page>
      );
    }}</Load>
  );
}

// live classes first, then the coming ones grouped by day
export function Timetable() {
  const q = useApi('/classes');
  const now = useNow();
  return (
    <Load q={q}>{({ classes }) => {
      const live = classes.filter((c) => c.state === 'live');
      const days = [];
      for (const c of classes.filter((x) => x.state === 'upcoming')) {
        const k = dayName(c.starts_at, now);
        if (!days.length || days[days.length - 1][0] !== k) days.push([k, c.starts_at, []]);
        days[days.length - 1][2].push(c);
      }
      return (
        <Page title="Live classes" sub="The Join button appears 10 minutes before a class starts. Joining marks you present.">
          {live.map((c) => (
            <div className="live-banner" key={c.id}>
              <span className="live-pill"><span className="livedot" aria-hidden="true" />Live now</span>
              <div><b>{c.topic}</b><small>{c.title} &middot; {clock(c.starts_at)}, {c.duration_min} min</small></div>
              <Link className="btn accent" to={`/classes/${c.id}/join`}>Join class</Link>
            </div>
          ))}
          {days.length ? days.map(([k, at, list]) => (
            <Card key={k} title={k} tools={<small>{toDate(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</small>} flush>
              <ul className="list">
                {list.map((c) => (
                  <li key={c.id}>
                    <span className="time">{clock(c.starts_at)}</span>
                    <div><b>{c.topic}</b><small>{c.title} &middot; {c.duration_min} min &middot; starts {until(c.starts_at, now)}</small></div>
                  </li>
                ))}
              </ul>
            </Card>
          )) : !live.length && <Card><Empty icon="calendar" title="No class scheduled.">New classes appear here as soon as your teacher plans them.</Empty></Card>}
        </Page>
      );
    }}</Load>
  );
}

// joining is a POST so that attendance is only marked on purpose
export function JoinClass({ id }) {
  const { flash } = useSession();
  const navigate = useNavigate();
  const [state, setState] = useState(null);
  useEffect(() => {
    let off = false;
    api(`/classes/${id}/join`, { method: 'POST' })
      .then((d) => !off && setState(d))
      .catch((ex) => {
        if (off) return;
        if (ex.status === 401) return navigate(`/login?next=/classes/${id}/join`, { replace: true });
        if (ex.status === 404) return setState({ error: ex });
        flash(ex.message, 'error', '/classes');
        navigate('/classes', { replace: true });
      });
    return () => { off = true; };
  }, [id, flash, navigate]);
  if (!state) return <Loading label="Joining the class" />;
  if (state.error) return <ErrorView status={404} />;
  const c = state.class;
  return (
    <Page narrow back={['Live classes', '/classes']} title={c.topic} sub={`${c.title} · ${c.duration_min} minutes`}>
      <Card className="join">
        <span className="join-ic"><Icon name="check" size={28} /></span>
        <h2>You are marked present</h2>
        <p className="muted">{state.message} The class room opens in a new tab, so you can come back here afterwards.</p>
        <a className="btn big accent" href={c.room} target="_blank" rel="noopener noreferrer">Open the class room</a>
      </Card>
    </Page>
  );
}
