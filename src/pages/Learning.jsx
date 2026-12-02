// FR-3 Lessons and notes, FR-4 timetable and joining a live class (student side).
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, clock, dayName, nice, pct, sameDay, toDate, until, useApi, useNow } from '../api.js';
import { useSession } from '../session.jsx';
import { Block, Empty, ErrorView, Load, Loading, Meter, Page, Tag } from '../components/Layout.jsx';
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

const material = (l) => [l.video_file && 'Video', (l.notes_file || l.notes_text) && 'Notes'].filter(Boolean).join(' + ');

export function Learn({ cid }) {
  const q = useApi(`/learn/${cid}`);
  useNotEnrolledRedirect(q, cid);
  if (q.error?.status === 403) return null;
  return (
    <Load q={q}>{({ course, lessons }) => {
      const done = lessons.filter((l) => l.completed_on).length;
      const next = lessons.find((l) => !l.completed_on);
      let n = 0;
      return (
        <Page crumb={[['Courses', '/courses'], [course.title, `/course/${course.id}`], 'Lessons']} title={course.title}
          actions={next && <Link className="btn" to={`/lesson/${next.id}`}><Icon name="play" size={12} /> {done ? 'Continue' : 'Start'}: {next.topic}</Link>}>
          <div className="block" style={{ paddingTop: 14, paddingBottom: 14 }}>
            <Meter label="Your progress" pct={pct(done, lessons.length)} value={`${done} of ${lessons.length} done`} />
          </div>
          <Block title="Lessons">
            {lessons.length ? (
              <ul className="syllabus">
                {byChapter(lessons).map(([chap, ls]) => (
                  <li key={chap}>
                    <div className="chap">{chap}</div>
                    <ol>
                      {ls.map((l) => (
                        <li key={l.id} className={l.completed_on ? 'done' : ''}>
                          <span className="n">{l.completed_on ? <Icon name="check" /> : String(++n).padStart(2, '0')}</span>
                          <Link to={`/lesson/${l.id}`}>{l.topic}</Link>
                          <span className="mat">{material(l)}{l.completed_on ? ' · Done' : ''}</span>
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ul>
            ) : <Empty title="Content not available yet.">Lessons appear here as soon as the teacher publishes them.</Empty>}
          </Block>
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
      const nDone = siblings.filter((s) => s.done || (s.id === l.id && done)).length;
      return (
        <Page crumb={[['Courses', '/courses'], [l.course, `/learn/${l.course_id}`], l.chapter]} title={l.topic}
          sub={`Lesson ${i + 1} of ${siblings.length}`}
          actions={done
            ? (<><span className="tick"><Icon name="check" /> Completed</span>{next && <Link className="btn" to={`/lesson/${next.id}`}>Next lesson <Icon name="right" /></Link>}</>)
            : <button className={`btn${busy ? ' busy' : ''}`} type="button" onClick={complete} disabled={busy}>Mark as completed</button>}>
          <div className="lesson-layout">
            <nav className="rail" aria-label="Lessons in this course">
              <div className="rail-head">
                <b>{l.course}</b>
                <Meter pct={pct(nDone, siblings.length)} value={`${nDone}/${siblings.length}`} tone="bare" />
              </div>
              {byChapter(siblings).map(([chap, ls]) => (
                <div key={chap}>
                  <div className="chap">{chap}</div>
                  {ls.map((s) => {
                    const isDone = s.done || (s.id === l.id && done);
                    return (
                      <Link key={s.id} to={`/lesson/${s.id}`} className={`${s.id === l.id ? 'on' : ''}${isDone ? ' done' : ''}`} aria-current={s.id === l.id ? 'page' : undefined}>
                        <span className="mark">{isDone && <Icon name="check" />}</span>
                        <span>{s.topic}<span className="sr-only">{isDone ? ' (done)' : ''}</span></span>
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div>
              {l.video_file
                ? <div className="player"><video controls src={`/files/${l.video_file}`} /></div>
                : <div className="player empty"><Icon name="file" /> No video for this lesson. Read the notes below.</div>}
              <Block title="Notes" tools={l.notes_file && <a className="btn ghost small" href={`/files/${l.notes_file}`}><Icon name="download" /> PDF notes</a>}>
                {l.notes_text ? <div className="notes">{l.notes_text}</div> : <p className="muted">No typed notes for this lesson.</p>}
              </Block>
              <div className="lesson-nav">
                {prev && <Link to={`/lesson/${prev.id}`}><small>Previous</small>{prev.topic}</Link>}
                {next && <Link className="next" to={`/lesson/${next.id}`}><small>Next</small>{next.topic}</Link>}
              </div>
            </div>
          </div>
        </Page>
      );
    }}</Load>
  );
}

function ClassRow({ c, now }) {
  const live = c.state === 'live';
  return (
    <li>
      <div className={`when${live ? ' live' : ''}`}>
        <b>{clock(c.starts_at)}</b>{c.duration_min} min
      </div>
      <div className="what">
        <b>{live && <span className="livedot" aria-hidden="true" />}{c.topic}</b>
        <small>{c.title}{c.state === 'upcoming' && ` · starts ${until(c.starts_at, now)}`}</small>
      </div>
      <div>
        {live ? <Link className="btn live small" to={`/classes/${c.id}/join`}>Join</Link>
          : c.state === 'over' ? (c.attended ? <Tag kind="ok">Attended</Tag> : <Tag kind="bad">Missed</Tag>)
            : <Tag kind="wait">Upcoming</Tag>}
      </div>
    </li>
  );
}

// classes grouped by day; past days fold away at the bottom
export function Timetable() {
  const q = useApi('/classes');
  const now = useNow();
  return (
    <Load q={q}>{({ classes }) => {
      const ahead = classes.filter((c) => c.state !== 'over' || sameDay(c.starts_at, nowText(now)));
      const past = classes.filter((c) => !ahead.includes(c)).reverse();
      const days = [];
      for (const c of ahead) {
        const k = dayName(c.starts_at, now);
        if (!days.length || days[days.length - 1][0] !== k) days.push([k, c.starts_at, []]);
        days[days.length - 1][2].push(c);
      }
      return (
        <Page title="Timetable" sub="The Join button opens 10 minutes before the class starts. Joining marks your attendance.">
          {days.length ? days.map(([k, at, list]) => (
            <section className="day" key={k}>
              <div className="day-head"><h2>{k}</h2><small>{toDate(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</small></div>
              <div className="block flush"><ul className="rows">{list.map((c) => <ClassRow key={c.id} c={c} now={now} />)}</ul></div>
            </section>
          )) : <Block><Empty title="No classes ahead.">New classes appear here as soon as your teacher schedules them.</Empty></Block>}
          {past.length > 0 && (
            <details className="earlier">
              <summary>Earlier classes ({past.length})</summary>
              <div className="block flush">
                <ul className="rows">
                  {past.map((c) => (
                    <li key={c.id}>
                      <div className="when"><b>{dayName(c.starts_at, now)}</b>{clock(c.starts_at)}</div>
                      <div className="what"><b>{c.topic}</b><small>{c.title}</small></div>
                      <div>{c.attended ? <Tag kind="ok">Attended</Tag> : <Tag kind="bad">Missed</Tag>}</div>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          )}
        </Page>
      );
    }}</Load>
  );
}

const nowText = (d) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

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
    <Page narrow crumb={[['Timetable', '/classes'], 'Live class']} title={c.topic} sub={`${c.title} · started ${nice(c.starts_at)} · ${c.duration_min} minutes`}
      actions={<a className="btn live" href={c.room} target="_blank" rel="noopener noreferrer">Open the class room</a>}>
      <div className="note ok" role="status"><b>Attendance marked.</b> {state.message}</div>
      <Block title="Before you go in" className="" id="join-tips">
        <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ink-2)' }}>
          <li>The room opens in a new tab. Keep this page open to come back.</li>
          <li>Write your doubts down during the class and post them on the doubt desk later.</li>
        </ul>
        <p className="muted" style={{ margin: '12px 0 0' }}>Room link: {c.room}</p>
      </Block>
    </Page>
  );
}
