// FR-2 Browse and enrol in courses, and the student's home page.
import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, clock, dayName, inr, pct, useApi, useNow, until } from '../api.js';
import { useSession } from '../session.jsx';
import { Card, Empty, Load, Meter, Page, Tag } from '../components/Layout.jsx';
import { Cover, CourseCard } from '../components/Course.jsx';
import Icon from '../components/Icon.jsx';

export function CourseList() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get('q') || '');
  const q = useApi(`/courses?${params.toString()}`);
  const apply = (patch) => {
    const next = { q: params.get('q') || '', class: params.get('class') || '', subject: params.get('subject') || '', ...patch };
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)));
  };
  const clear = () => { setText(''); setParams({}); };
  const filtered = ['q', 'class', 'subject'].some((k) => params.get(k));
  return (
    <Load q={q}>{(d) => (
      <Page title="Find a course" sub="Lessons, live classes and tests for Classes 9 to 12.">
        <form className="filters" role="search" onSubmit={(e) => { e.preventDefault(); apply({ q: text.trim() }); }}>
          <div className="searchbox">
            <Icon name="search" size={18} />
            <input name="q" type="search" value={text} placeholder="Search a topic or subject" aria-label="Search courses" onChange={(e) => setText(e.target.value)} />
          </div>
          <select name="class" aria-label="Class" value={params.get('class') || ''} onChange={(e) => apply({ class: e.target.value })}>
            <option value="">All classes</option>{['9', '10', '11', '12'].map((c) => <option key={c} value={c}>Class {c}</option>)}
          </select>
          <select name="subject" aria-label="Subject" value={params.get('subject') || ''} onChange={(e) => apply({ subject: e.target.value })}>
            <option value="">All subjects</option>{d.subjects.map((s) => <option key={s}>{s}</option>)}
          </select>
          <button className="btn" type="submit">Search</button>
        </form>
        {filtered && <p className="result-line" aria-live="polite">{d.courses.length} course{d.courses.length === 1 ? '' : 's'} found <button type="button" className="link" onClick={clear}>Clear search</button></p>}
        {d.courses.length ? <div className="course-grid">{d.courses.map((c) => <CourseCard key={c.id} c={c} />)}</div>
          : <Card><Empty icon="search" title="No course matches your search.">Try another word or <button type="button" className="link" onClick={clear}>see all courses</button>.</Empty></Card>}
      </Page>
    )}</Load>
  );
}

// lessons grouped by chapter, in course order
export function byChapter(lessons) {
  const out = [];
  for (const l of lessons) {
    if (!out.length || out[out.length - 1][0] !== l.chapter) out.push([l.chapter, []]);
    out[out.length - 1][1].push(l);
  }
  return out;
}

export function CourseDetail({ id }) {
  const { me, flash } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const q = useApi(`/courses/${id}`);
  const [busy, setBusy] = useState(false);
  const enrol = async () => {
    setBusy(true);
    try {
      const d = await api(`/courses/${id}/enrol`, { method: 'POST' });
      if (d.checkout) return navigate(`/checkout/${id}`);
      flash(d.message, 'ok', `/learn/${id}`);
      navigate(`/learn/${id}`);
    } catch (ex) {
      flash(ex.message, ex.status === 409 ? 'warn' : 'error');
      setBusy(false);
    }
  };
  return (
    <Load q={q}>{({ course: c, lessons, enrolled }) => (
      <Page back={['All courses', '/courses']} title={c.title} sub={c.description}>
        <div className="cols main-side">
          <Card title="What you will study" tools={<small>{lessons.length} lesson{lessons.length === 1 ? '' : 's'}</small>}>
            {lessons.length ? (
              <ol className="chapters">
                {byChapter(lessons).map(([chap, ls]) => (
                  <li key={chap}><b>{chap}</b><span>{ls.map((l) => l.topic).join(', ')}</span></li>
                ))}
              </ol>
            ) : <Empty title="Lessons are coming soon.">The teacher has not published a lesson yet.</Empty>}
          </Card>
          <div className="side">
            <section className="card buy">
              <Cover c={c} big />
              <div className="buy-body">
                <p className={`price big${c.fee ? '' : ' free'}`}>{inr(c.fee)}</p>
                <p className="muted">{c.fee ? 'One payment plus 18% GST, for the whole session.' : 'No fee for this course.'}</p>
                {!c.active ? <Tag kind="bad">Not available</Tag>
                  : enrolled ? <Link className="btn big full" to={`/learn/${c.id}`}>Go to lessons</Link>
                    : me?.role === 'student' ? (
                      <button className={`btn big full${busy ? ' busy' : ''}`} type="button" onClick={enrol} disabled={busy}>{c.fee ? 'Buy and enrol' : 'Enrol for free'}</button>
                    ) : !me ? <Link className="btn big full" to={`/login?next=${encodeURIComponent(pathname)}`}>Log in to enrol</Link> : null}
                <dl className="facts">
                  <dt>Teacher</dt><dd>{c.teacher || 'To be assigned'}</dd>
                  <dt>Class</dt><dd>{c.class_level}, {c.board}</dd>
                </dl>
              </div>
            </section>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

function greeting(now) {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function StudentHome() {
  const { me } = useSession();
  const q = useApi('/student/home');
  const now = useNow();
  return (
    <Load q={q}>{(d) => {
      const live = d.classes.filter((c) => c.state === 'live');
      const later = d.classes.filter((c) => c.state === 'upcoming').slice(0, 2);
      return (
        <Page title={`${greeting(now)}, ${me.name.split(' ')[0]}`} sub={`Class ${me.class_level} · ${me.board}`}>
          {live.map((c) => (
            <div className="live-banner" key={c.id}>
              <span className="live-pill"><span className="livedot" aria-hidden="true" />Live now</span>
              <div><b>{c.topic}</b><small>{c.title} &middot; started {clock(c.starts_at)}</small></div>
              <Link className="btn accent" to={`/classes/${c.id}/join`}>Join class</Link>
            </div>
          ))}

          <div className="section-head"><h2>My courses</h2><Link to="/courses">Find more</Link></div>
          {d.courses.length ? (
            <div className="course-grid">
              {d.courses.map((c) => (
                <CourseCard key={c.id} c={c} to={`/learn/${c.id}`} foot={
                  <Meter pct={pct(c.n_done, c.n_lessons)} value={`${c.n_done} of ${c.n_lessons} lessons`} />
                } />
              ))}
            </div>
          ) : <Card><Empty title="You have not joined a course yet."><Link className="btn" to="/courses">Browse courses</Link></Empty></Card>}

          <div className="cols two">
            <Card title="Tests to write">
              {d.tests.length ? (
                <ul className="list">
                  {d.tests.map((t) => (
                    <li key={t.id}>
                      <span className="list-ic"><Icon name="pencil" /></span>
                      <div><b>{t.title}</b><small>{t.course} &middot; {t.duration_min} minutes</small></div>
                      <Link className="btn small" to={`/test/${t.id}`}>Start</Link>
                    </li>
                  ))}
                </ul>
              ) : <Empty icon="check" title="No test waiting.">You are all caught up.</Empty>}
            </Card>
            <Card title="Coming up">
              {later.length ? (
                <ul className="list">
                  {later.map((c) => (
                    <li key={c.id}>
                      <span className="list-ic"><Icon name="calendar" /></span>
                      <div><b>{c.topic}</b><small>{dayName(c.starts_at, now)}, {clock(c.starts_at)} &middot; starts {until(c.starts_at, now)}</small></div>
                    </li>
                  ))}
                </ul>
              ) : <Empty icon="calendar" title="No class scheduled.">New classes from your teachers appear here.</Empty>}
            </Card>
          </div>
        </Page>
      );
    }}</Load>
  );
}
