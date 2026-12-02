// FR-3 Lessons and notes, FR-4 timetable and joining a live class (student side).
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, nice, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { ErrorView, Load, Page, Tag } from '../components/Layout.jsx';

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
    <Load q={q}>{({ course, lessons }) => (
      <Page crumb="Lessons" title={course.title}>
        <div className="panel">
          <table>
            <thead><tr><th>#</th><th>Chapter</th><th>Topic</th><th>Material</th><th>Status</th></tr></thead>
            <tbody>
              {lessons.length ? lessons.map((l, i) => (
                <tr key={l.id}>
                  <td>{i + 1}</td><td>{l.chapter}</td><td><Link to={`/lesson/${l.id}`}>{l.topic}</Link></td>
                  <td><small>{[l.video_file && 'Video', (l.notes_file || l.notes_text) && 'Notes'].filter(Boolean).join(' + ')}</small></td>
                  <td>{l.completed_on ? <Tag kind="ok">Done</Tag> : <Tag>To do</Tag>}</td>
                </tr>
              )) : <tr><td colSpan={5} className="muted">Content not available yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Page>
    )}</Load>
  );
}

export function Lesson({ id }) {
  const { flash } = useSession();
  const navigate = useNavigate();
  const q = useApi(`/lessons/${id}`);
  useNotEnrolledRedirect(q);
  if (q.error?.status === 403) return null;
  const complete = async () => {
    const d = await api(`/lessons/${id}/complete`, { method: 'POST' });
    flash(d.message, 'ok', `/learn/${d.course_id}`);
    navigate(`/learn/${d.course_id}`);
  };
  return (
    <Load q={q}>{({ lesson: l, done, siblings }) => (
      <Page crumb={`${l.course} · ${l.chapter}`} title={l.topic}
        actions={done ? <Tag kind="ok">Completed</Tag> : <button className="btn" type="button" onClick={complete}>Mark as completed</button>}>
        <div className="lesson-layout">
          <div className="panel toc">
            <div className="label">{l.course}</div>
            {siblings.map((s, i) => <Link key={s.id} to={`/lesson/${s.id}`} className={s.id === l.id ? 'on' : ''}>{i + 1}. {s.topic}</Link>)}
          </div>
          <div>
            <div className={`player${l.video_file ? '' : ' empty'}`}>
              {l.video_file && <video controls src={`/files/${l.video_file}`} />}
            </div>
            <div className="panel">
              <h3>Notes</h3>
              {l.notes_text && <div className="notes">{l.notes_text}</div>}
              {l.notes_file && <p style={{ marginTop: 16 }}><a className="btn ghost small" href={`/files/${l.notes_file}`}>Download PDF notes</a></p>}
            </div>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

export function Timetable() {
  const q = useApi('/classes');
  return (
    <Load q={q}>{({ classes }) => (
      <Page title="Timetable" sub="The Join button opens 10 minutes before the class starts. Joining marks your attendance.">
        <div className="panel">
          <table>
            <thead><tr><th>When</th><th>Course</th><th>Topic</th><th className="num">Length</th><th /></tr></thead>
            <tbody>
              {classes.length ? classes.map((c) => (
                <tr key={c.id}>
                  <td>{nice(c.starts_at)}</td><td>{c.title}</td><td>{c.topic}</td><td className="num">{c.duration_min} min</td>
                  <td className="num">
                    {c.state === 'live' ? <Link className="btn small" to={`/classes/${c.id}/join`}>Join</Link>
                      : c.state === 'over' ? (c.attended ? <Tag kind="ok">Attended</Tag> : <Tag kind="bad">Missed</Tag>)
                        : <Tag kind="wait">Upcoming</Tag>}
                  </td>
                </tr>
              )) : <tr><td colSpan={5} className="muted">No classes yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Page>
    )}</Load>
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
  if (!state) return <div className="loading">Joining...</div>;
  if (state.error) return <ErrorView status={404} />;
  const c = state.class;
  return (
    <Page crumb={<Tag kind="live">LIVE</Tag>} title={c.topic} sub={`${c.title} · started ${nice(c.starts_at)} · ${c.duration_min} minutes`}
      actions={<a className="btn" href={c.room} target="_blank" rel="noopener noreferrer">Open the class room</a>}>
      <div className="panel" style={{ maxWidth: 640 }}>
        <h2>Attendance</h2>
        <p>{state.message}</p>
        <p style={{ margin: 0 }}><small>Room link: {c.room}</small></p>
      </div>
    </Page>
  );
}
