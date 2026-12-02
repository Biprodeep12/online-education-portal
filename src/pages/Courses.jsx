// FR-2 Browse and enrol in courses, and the student's own desk.
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, clock, dayName, inr, pct, useApi, useNow, useSaved, until } from '../api.js';
import { useSession } from '../session.jsx';
import { Block, Empty, Load, Meter, Page, SearchBox, Tag } from '../components/Layout.jsx';
import Icon from '../components/Icon.jsx';
import { CourseRow } from './Auth.jsx';

const SORTS = {
  class: ['Class', (a, b) => a.class_level.localeCompare(b.class_level, undefined, { numeric: true }) || a.title.localeCompare(b.title)],
  fee: ['Fee, low to high', (a, b) => a.fee - b.fee || a.title.localeCompare(b.title)],
  title: ['Title', (a, b) => a.title.localeCompare(b.title)],
};
const KEYS = ['q', 'class', 'board', 'subject'];

export function CourseList() {
  const [params, setParams] = useSearchParams();
  const [saved, setSaved] = useSaved('course-filters', {});
  const [sort, setSort] = useSaved('course-sort', 'class');
  const [text, setText] = useState(params.get('q') || '');
  const q = useApi(`/courses?${params.toString()}`);

  // coming back to the page with no filters in the address brings the last ones back
  useEffect(() => {
    if (![...params.keys()].length && Object.keys(saved).length) setParams(saved, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // a filtered link (for example from the home page) counts as the last filter too
  const qs = params.toString();
  useEffect(() => {
    if (qs) setSaved(Object.fromEntries(new URLSearchParams(qs)));
  }, [qs, setSaved]);

  const apply = (patch) => {
    const next = Object.fromEntries(KEYS.map((k) => [k, k in patch ? patch[k] : params.get(k) || '']).filter(([, v]) => v));
    setSaved(next);
    setParams(next);
  };
  const clear = () => { setText(''); apply({ q: '', class: '', board: '', subject: '' }); };
  const active = KEYS.filter((k) => params.get(k)).length;
  const sel = (k) => ({ value: params.get(k) || '', onChange: (e) => apply({ [k]: e.target.value }) });

  return (
    <Load q={q}>{(d) => {
      const list = [...d.courses].sort(SORTS[sort]?.[1] || SORTS.class[1]);
      return (
        <Page title="Courses" sub="Recorded lessons, live classes and tests for Classes 9 to 12.">
          <form className="toolbar" role="search" onSubmit={(e) => { e.preventDefault(); apply({ q: text.trim() }); }}>
            <SearchBox value={text} onChange={setText} placeholder="Search by topic or subject, then press Enter" label="Search courses" />
            <select name="class" aria-label="Class" {...sel('class')}><option value="">Any class</option>{['9', '10', '11', '12'].map((c) => <option key={c} value={c}>Class {c}</option>)}</select>
            <select name="board" aria-label="Board" {...sel('board')}><option value="">Any board</option>{['CBSE', 'ICSE', 'WBCHSE'].map((b) => <option key={b}>{b}</option>)}</select>
            <select name="subject" aria-label="Subject" {...sel('subject')}><option value="">Any subject</option>{d.subjects.map((s) => <option key={s}>{s}</option>)}</select>
            <button className="btn" type="submit">Search</button>
          </form>
          <div className="block-head">
            <h2 aria-live="polite">{list.length} course{list.length === 1 ? '' : 's'}{active ? ' match' : ''}</h2>
            <div className="block-tools">
              {active > 0 && <button type="button" className="btn quiet small" onClick={clear}>Clear filters</button>}
              <label htmlFor="sort" className="sr-only">Sort by</label>
              <select id="sort" value={sort} onChange={(e) => setSort(e.target.value)} style={{ width: 'auto' }}>
                {Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>Sort: {l}</option>)}
              </select>
            </div>
          </div>
          <div className="block">
            {list.length ? list.map((c) => <CourseRow key={c.id} c={c} />)
              : <Empty title="No course matches these filters.">Try another word, or <button type="button" className="btn quiet small" onClick={clear}>clear the filters</button></Empty>}
          </div>
        </Page>
      );
    }}</Load>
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
      const to = me.role === 'student' ? `/learn/${id}` : pathname;
      flash(d.message, 'ok', to);
      if (to === pathname) q.reload();
      else navigate(to);
    } catch (ex) {
      flash(ex.message, ex.status === 409 ? 'warn' : 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Load q={q}>{({ course: c, lessons, enrolled }) => {
      let n = 0;
      return (
        <Page crumb={[['Courses', '/courses'], `Class ${c.class_level} ${c.subject}`]} title={c.title} sub={c.description}>
          <div className="cols c-main">
            <Block title="Syllabus" tools={<small>{lessons.length} lesson{lessons.length === 1 ? '' : 's'}</small>}>
              {lessons.length ? (
                <ul className="syllabus">
                  {byChapter(lessons).map(([chap, ls]) => (
                    <li key={chap}>
                      <div className="chap">{chap}</div>
                      <ol>{ls.map((l) => <li key={l.id}><span className="n">{String(++n).padStart(2, '0')}</span><span>{l.topic}</span></li>)}</ol>
                    </li>
                  ))}
                </ul>
              ) : <Empty title="Lessons will be added soon.">The teacher has not published any lesson yet.</Empty>}
            </Block>
            <div className="sticky">
              <Block>
                <div className={`price big${c.fee ? '' : ' free'}`}>{inr(c.fee)}</div>
                <p className="muted">{c.fee ? 'One payment, plus 18% GST. Access for the full session.' : 'No fee for this course.'}</p>
                <dl className="facts">
                  <dt>Teacher</dt><dd>{c.teacher || 'To be assigned'}</dd>
                  <dt>Batch</dt><dd>{c.batch || '-'}</dd>
                  <dt>Class</dt><dd>{c.class_level}, {c.board}</dd>
                  <dt>Subject</dt><dd>{c.subject}</dd>
                </dl>
                <div className="form-actions">
                  {!c.active ? <Tag kind="bad">Not available</Tag>
                    : enrolled ? (<><span className="tick"><Icon name="check" /> Enrolled</span><Link className="btn" to={`/learn/${c.id}`}>Go to lessons</Link></>)
                      : me && ['student', 'parent'].includes(me.role) ? (
                        <button className={`btn${busy ? ' busy' : ''}`} type="button" onClick={enrol} disabled={busy}>{c.fee ? 'Buy and enrol' : 'Enrol free'}</button>
                      ) : !me ? <Link className="btn" to={`/login?next=${encodeURIComponent(pathname)}`}>Log in to enrol</Link> : null}
                </div>
                {me?.role === 'parent' && c.active && !enrolled && <p className="muted" style={{ marginTop: 12, marginBottom: 0 }}>The course is added to your child's account.</p>}
              </Block>
            </div>
          </div>
        </Page>
      );
    }}</Load>
  );
}

// one agenda list: live class first, then tests to write, lessons to continue and later classes
function agenda(d, now) {
  const items = [];
  for (const c of d.classes.filter((x) => x.state === 'live')) {
    items.push({
      key: `c${c.id}`, live: true, when: ['Live now', `${clock(c.starts_at)}, ${c.duration_min} min`],
      title: c.topic, sub: c.title,
      action: <Link className="btn live small" to={`/classes/${c.id}/join`}>Join class</Link>,
    });
  }
  for (const t of d.tests) {
    items.push({
      key: `t${t.id}`, when: ['Test', `${t.duration_min} min, timed`], title: t.title, sub: t.course,
      action: <Link className="btn small ghost" to={`/test/${t.id}`}>Start test</Link>,
    });
  }
  for (const c of d.courses.filter((x) => x.next)) {
    items.push({
      key: `l${c.id}`, when: ['Next lesson', c.next.chapter], title: c.next.topic, sub: c.title, to: `/lesson/${c.next.id}`,
      action: <Link className="btn small ghost" to={`/lesson/${c.next.id}`}>Continue</Link>,
    });
  }
  for (const c of d.classes.filter((x) => x.state === 'upcoming')) {
    items.push({
      key: `c${c.id}`, when: [`${dayName(c.starts_at, now)}, ${clock(c.starts_at)}`, `Starts ${until(c.starts_at, now)}`],
      title: c.topic, sub: `${c.title} · live class`,
      action: <span className="muted">Opens 10 min before</span>,
    });
  }
  return items;
}

export function StudentHome() {
  const { me } = useSession();
  const q = useApi('/student/home');
  const now = useNow();
  const today = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const meta = useMemo(() => [me.name, me.class_level && `Class ${me.class_level}`, me.board].filter(Boolean).join(' · '), [me]);
  return (
    <Load q={q}>{(d) => {
      const items = agenda(d, now);
      return (
        <Page crumb={meta} title={today} actions={<Link className="btn ghost" to="/courses">Browse courses</Link>}>
          <div className="cols c-main">
            <Block title="Up next" flush id="agenda">
              {items.length ? (
                <ul className="rows">
                  {items.map((it) => (
                    <li key={it.key}>
                      <div className={`when${it.live ? ' live' : ''}`}>{it.live && <span className="livedot" aria-hidden="true" />}<b style={{ display: 'inline' }}>{it.when[0]}</b><br />{it.when[1]}</div>
                      <div className="what">{it.to ? <Link className="title" to={it.to}>{it.title}</Link> : <b>{it.title}</b>}<small>{it.sub}</small></div>
                      <div>{it.action}</div>
                    </li>
                  ))}
                </ul>
              ) : <Empty title="Nothing waiting for you.">Join a course to see its lessons, classes and tests here. <Link to="/courses">Browse courses</Link></Empty>}
            </Block>
            <div>
              <Block title="My courses">
                {d.courses.length ? d.courses.map((c) => (
                  <div key={c.id} style={{ marginBottom: 14 }}>
                    <Link to={`/learn/${c.id}`} style={{ fontWeight: 600, color: 'var(--ink)' }}>{c.title}</Link>
                    <Meter pct={pct(c.n_done, c.n_lessons)} value={`${c.n_done} of ${c.n_lessons} lessons`} tone="bare" />
                  </div>
                )) : <Empty title="No course yet."><Link to="/courses">Find a course</Link></Empty>}
              </Block>
              <Block title="My doubts" tools={<Link to="/doubts">Ask a doubt</Link>}>
                {d.doubts.length ? (
                  <ul className="rows two">
                    {d.doubts.map((x) => (
                      <li key={x.id}>
                        <div className="what"><Link className="title" to="/doubts">{x.topic}</Link><small>{x.course}</small></div>
                        <Tag kind={x.status === 'Answered' ? 'ok' : 'wait'}>{x.status === 'Answered' ? 'Answered' : 'Waiting'}</Tag>
                      </li>
                    ))}
                  </ul>
                ) : <Empty title="No doubts asked yet.">Stuck on a question? Send it to your teacher.</Empty>}
              </Block>
            </div>
          </div>
        </Page>
      );
    }}</Load>
  );
}
