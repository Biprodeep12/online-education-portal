// FR-9 Administer portal: users (add teachers, deactivate accounts) and courses.
import { useState } from 'react';
import { api, cap, inr, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Card, Empty, Field, Load, Page, Tag, focusFirstError, validate } from '../components/Layout.jsx';
import { Cover } from '../components/Course.jsx';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// sends a request, shows the message, reloads the list
function useRun(reload) {
  const { flash } = useSession();
  const [busy, setBusy] = useState(false);
  const run = async (fn, form) => {
    setBusy(true);
    try {
      const d = await fn();
      flash(d.message, 'ok');
      form?.reset();
      reload();
    } catch (ex) {
      flash(ex.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return [run, busy];
}

export function AdminUsers() {
  const { me, confirm } = useSession();
  const q = useApi('/admin/users');
  const [run, busy] = useRun(q.reload);
  const [errs, setErrs] = useState({});
  const add = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = { ...Object.fromEntries(new FormData(form)), role: 'teacher' };
    const v = validate(body, {
      name: (x) => (x.length >= 3 ? '' : 'Write the full name.'),
      email: (x) => (EMAIL.test(x) ? '' : 'Enter a valid email address.'),
      mobile: (x) => (/^\d{10}$/.test(x) ? '' : 'Mobile number must be 10 digits.'),
      subject: (x) => (x ? '' : 'Write the subject this teacher takes.'),
    });
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    run(() => api('/admin/users', { method: 'POST', body }), form);
  };
  const status = async (u) => {
    if (u.active && !(await confirm({
      title: `Deactivate ${u.name}?`,
      body: <p>{u.name} will not be able to log in until you activate the account again. Nothing is deleted.</p>,
      ok: 'Deactivate', danger: true,
    }))) return;
    run(() => api(`/admin/users/${u.id}/status`, { method: 'POST', body: { active: !u.active } }));
  };
  return (
    <Load q={q}>{({ users }) => (
      <Page title="Users" sub="Students sign up themselves. Teachers are added here.">
        <div className="cols main-side">
          <Card title={`${users.length} accounts`} flush>
            <ul className="list users">
              {users.map((u) => (
                <li key={u.id} className={u.active ? '' : 'off'}>
                  <span className="avatar" aria-hidden="true">{u.name[0]}</span>
                  <div><b>{u.name}</b><small>{cap(u.role)}{u.subject ? `, ${u.subject}` : ''} &middot; {u.email}</small></div>
                  {!u.active && <Tag kind="bad">Inactive</Tag>}
                  {u.id !== me.id && (
                    <button type="button" className="btn ghost small" disabled={busy} onClick={() => status(u)}>{u.active ? 'Deactivate' : 'Activate'}</button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          <div className="side">
            <Card title="Add a teacher" className="sticky">
              <form onSubmit={add} noValidate>
                <Field id="un" label="Name" error={errs.name}><input name="name" /></Field>
                <Field id="ue" label="Email" error={errs.email}><input name="email" type="email" /></Field>
                <Field id="um" label="Mobile" hint="10 digits" error={errs.mobile}><input name="mobile" inputMode="numeric" maxLength={10} /></Field>
                <Field id="us" label="Subject" error={errs.subject}><input name="subject" placeholder="e.g. Chemistry" /></Field>
                <p className="muted small">The first password is welcome123. The teacher can log in straight away.</p>
                <button className={`btn full${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Add teacher</button>
              </form>
            </Card>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

export function AdminCourses() {
  const q = useApi('/admin/courses');
  const [run, busy] = useRun(q.reload);
  const [errs, setErrs] = useState({});
  const save = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const v = validate(body, {
      title: (x) => (x ? '' : 'Write the course title.'),
      subject: (x) => (x ? '' : 'Write the subject.'),
      fee: (x) => (x !== '' && Number(x) >= 0 ? '' : 'Write 0 for a free course.'),
    });
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    run(() => api('/admin/courses', { method: 'POST', body }), form);
  };
  return (
    <Load q={q}>{({ courses, teachers }) => (
      <Page title="Courses" sub="A new course shows up in the course list straight away.">
        <div className="cols main-side">
          <Card title={`${courses.length} courses`} flush>
            {courses.length ? (
              <ul className="list">
                {courses.map((c) => (
                  <li key={c.id}>
                    <Cover c={c} />
                    <div><b>{c.title}</b><small>{c.board} &middot; {c.teacher || 'No teacher yet'} &middot; {c.n} enrolled</small></div>
                    <span className={`price${c.fee ? '' : ' free'}`}>{inr(c.fee)}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty title="No course yet." />}
          </Card>
          <div className="side">
            <Card title="Add a course" className="sticky">
              <form onSubmit={save} noValidate>
                <Field id="ct" label="Title" error={errs.title}><input name="title" placeholder="e.g. Class 11 Chemistry" /></Field>
                <div className="row">
                  <Field id="cs" label="Subject" error={errs.subject}><input name="subject" /></Field>
                  <Field id="cl" label="Class"><select name="class_level" defaultValue="10">{['9', '10', '11', '12'].map((x) => <option key={x}>{x}</option>)}</select></Field>
                </div>
                <div className="row">
                  <Field id="cb" label="Board"><select name="board" defaultValue="CBSE">{['CBSE', 'ICSE', 'WBCHSE'].map((x) => <option key={x}>{x}</option>)}</select></Field>
                  <Field id="cf" label="Fee (Rs.)" error={errs.fee}><input type="number" min={0} name="fee" defaultValue={0} /></Field>
                </div>
                <Field id="cte" label="Teacher">
                  <select name="teacher_id" defaultValue="">
                    <option value="">Choose later</option>
                    {teachers.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.subject})</option>)}
                  </select>
                </Field>
                <button className={`btn full${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Add course</button>
              </form>
            </Card>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}
