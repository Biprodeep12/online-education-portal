// FR-9 Administer portal: reports, users, courses and batches.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, cap, inr, pct, rupees, useApi, useSaved } from '../api.js';
import { useSession } from '../session.jsx';
import { Block, Empty, Field, Load, Meter, Page, SearchBox, Seg, Tag, focusFirstError, usePages, useSort, validate } from '../components/Layout.jsx';
import { payTone } from './Payments.jsx';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (m) => `${MON[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

export function AdminReports() {
  const q = useApi('/admin/reports');
  return (
    <Load q={q}>{(d) => {
      const maxRole = Math.max(1, ...d.by_role.map((r) => r.n));
      const maxMonth = Math.max(1, ...d.by_month.map((m) => m.total));
      return (
        <Page crumb="Management reports" title="Portal report" sub="Figures from the live database, all time.">
          <div className="figures">
            <div><b>{d.totals.users}</b><span>Registered users</span></div>
            <div><b>{d.totals.enrolments}</b><span>Enrolments</span></div>
            <div><b>{rupees(d.totals.revenue)}</b><span>Revenue received</span></div>
            <div><b>{d.totals.open_doubts}</b><span>Doubts not answered</span></div>
          </div>
          <div className="cols c-2">
            <Block title="Users by role">
              {d.by_role.map((r) => <Meter key={r.role} label={`${cap(r.role)}s`} pct={pct(r.n, maxRole)} value={r.n} />)}
            </Block>
            <Block title="Revenue by month">
              {d.by_month.length ? d.by_month.map((m) => (
                <Meter key={m.month} label={monthName(m.month)} pct={pct(m.total, maxMonth)} value={`${rupees(m.total)} (${m.n})`} title={`${m.n} payment(s)`} />
              )) : <Empty title="No data for the report.">No successful payment yet.</Empty>}
            </Block>
          </div>
          <Block title="Enrolments and revenue by course" flush>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Course</th><th className="num">Fee</th><th className="num">Enrolled</th><th className="num">Revenue</th></tr></thead>
                <tbody>{d.by_course.map((c) => <tr key={c.id}><td>{c.title}</td><td className="num">{inr(c.fee)}</td><td className="num">{c.enrolled}</td><td className="num">{rupees(c.revenue)}</td></tr>)}</tbody>
              </table>
            </div>
          </Block>
          <Block title="Recent payments" flush>
            {d.recent.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Order</th><th>Payer</th><th>Course</th><th className="num">Amount</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {d.recent.map((p) => (
                      <tr key={p.id}><td className="tab">{p.order_no}</td><td>{p.payer}</td><td>{p.title}</td><td className="num">{rupees(p.amount)}</td>
                        <td><Tag kind={payTone(p.status)}>{p.status}</Tag></td>
                        <td className="num">{p.status === 'Success' && <Link to={`/invoice/${p.id}`}>Invoice</Link>}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <Empty title="No payment yet." />}
          </Block>
        </Page>
      );
    }}</Load>
  );
}

const USER_COLS = { name: (u) => u.name, email: (u) => u.email, role: (u) => u.role, active: (u) => (u.active ? 0 : 1) };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AdminUsers() {
  const { me, flash, confirm } = useSession();
  const [role, setRole] = useSaved('admin-user-role', '');
  const [find, setFind] = useState('');
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const q = useApi('/admin/users');
  const all = q.data?.users || [];
  const rows = useMemo(() => {
    const k = find.trim().toLowerCase();
    return all.filter((u) => (!role || u.role === role) && (!k || `${u.name} ${u.email} ${u.mobile}`.toLowerCase().includes(k)));
  }, [all, role, find]);
  const [sorted, th] = useSort(rows, USER_COLS);
  const [page, pager, setPage] = usePages(sorted, 10);

  const run = async (fn, form) => {
    setBusy(true);
    try {
      const d = await fn();
      flash(d.message, 'ok');
      form?.reset();
      q.reload();
    } catch (ex) {
      flash(ex.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const add = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const v = validate(body, {
      name: (x) => (x.length >= 3 ? '' : 'Write the full name.'),
      email: (x) => (EMAIL.test(x) ? '' : 'Enter a valid email address.'),
      mobile: (x) => (/^\d{10}$/.test(x) ? '' : 'Mobile number must be 10 digits.'),
      subject: (x, a) => (a.role === 'teacher' && !x ? 'Teachers need a subject.' : ''),
      password: (x) => (!x || x.length >= 6 ? '' : 'Use at least 6 characters, or leave it empty for welcome123.'),
    });
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    run(() => api('/admin/users', { method: 'POST', body }), form);
  };
  const status = async (u) => {
    if (u.active && !(await confirm({
      title: `Deactivate ${u.name}?`,
      body: <p>{u.name} will not be able to log in until the account is activated again. Nothing is deleted.</p>,
      ok: 'Deactivate', danger: true,
    }))) return;
    run(() => api(`/admin/users/${u.id}/status`, { method: 'POST', body: { active: !u.active } }));
  };
  const count = (r) => all.filter((u) => !r || u.role === r).length;
  return (
    <Load q={q}>{() => (
      <Page title="Users" sub="Students and parents register themselves. Teachers and administrators are added here.">
        <div className="cols c-main">
          <Block flush title={`${rows.length} user${rows.length === 1 ? '' : 's'}`} tools={<SearchBox value={find} onChange={(v) => { setFind(v); setPage(0); }} placeholder="Name, email or mobile" label="Search users" />}>
            <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--line)' }}>
              <Seg label="Role" value={role} onChange={(r) => { setRole(r); setPage(0); }}
                options={['', 'student', 'parent', 'teacher', 'admin'].map((r) => [r, r ? `${cap(r)}s` : 'All', count(r)])} />
            </div>
            {rows.length ? (
              <>
                <div className="table-wrap">
                  <table>
                    <thead><tr>{th('name', 'Name')}{th('email', 'Email')}{th('role', 'Role')}{th('active', 'Status')}<th /></tr></thead>
                    <tbody>
                      {page.map((u) => (
                        <tr key={u.id}>
                          <td>{u.name}{u.subject && <span className="sub-line">{u.subject}</span>}</td>
                          <td>{u.email}<span className="sub-line">{u.mobile}</span></td>
                          <td>{cap(u.role)}</td>
                          <td>{u.active ? <Tag kind="ok">Active</Tag> : <Tag kind="bad">Inactive</Tag>}</td>
                          <td className="num">
                            {u.id !== me.id && (
                              <button type="button" className={`btn small ${u.active ? 'quiet' : 'ghost'}`} disabled={busy} onClick={() => status(u)}>
                                {u.active ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {pager}
              </>
            ) : <Empty title="No user matches.">Clear the search or pick another role.</Empty>}
          </Block>
          <div className="sticky">
            <Block title="Add a user">
              <form onSubmit={add} noValidate>
                <Field id="un" label="Name" error={errs.name}><input name="name" /></Field>
                <Field id="ue" label="Email" error={errs.email}><input name="email" type="email" /></Field>
                <Field id="um" label="Mobile" hint="10 digits" error={errs.mobile}><input name="mobile" inputMode="numeric" maxLength={10} /></Field>
                <div className="row">
                  <Field id="ur" label="Role"><select name="role">{['teacher', 'student', 'parent', 'admin'].map((r) => <option key={r} value={r}>{cap(r)}</option>)}</select></Field>
                  <Field id="us" label="Subject" hint="Teachers only" error={errs.subject}><input name="subject" /></Field>
                </div>
                <Field id="up" label="Temporary password" hint="Empty means welcome123" error={errs.password}><input name="password" placeholder="welcome123" /></Field>
                <div className="form-actions"><button className={`btn${busy ? ' busy' : ''}`} type="submit" disabled={busy}>Add user</button></div>
              </form>
            </Block>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

const COURSE_COLS = { title: (c) => c.title, board: (c) => c.board, teacher: (c) => c.teacher || '', fee: (c) => c.fee, n: (c) => c.n };

export function AdminCourses() {
  const { flash } = useSession();
  const [params, setParams] = useSearchParams();
  const editId = Number(params.get('edit')) || null;
  const q = useApi('/admin/courses');
  const [find, setFind] = useState('');
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => (q.data?.courses || []).filter((c) => `${c.title} ${c.subject} ${c.board} ${c.batch || ''}`.toLowerCase().includes(find.trim().toLowerCase())), [q.data, find]);
  const [sorted, th] = useSort(rows, COURSE_COLS);
  const save = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    body.active = form.active ? form.active.checked : true;
    const v = validate(body, {
      title: (x) => (x ? '' : 'Write the course title.'),
      subject: (x) => (x ? '' : 'Required.'),
      class_level: (x) => (['9', '10', '11', '12'].includes(x) ? '' : 'Class 9 to 12.'),
      board: (x) => (x ? '' : 'Required.'),
      fee: (x) => (x !== '' && Number(x) >= 0 ? '' : '0 or more.'),
    });
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(form, v);
    setBusy(true);
    try {
      const d = editId
        ? await api(`/admin/courses/${editId}`, { method: 'PUT', body })
        : await api('/admin/courses', { method: 'POST', body });
      flash(d.message, 'ok', '/admin/courses');
      setParams({});
      form.reset();
      q.reload();
    } catch (ex) {
      flash(ex.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Load q={q}>{({ courses, teachers }) => {
      const edit = courses.find((c) => c.id === editId);
      return (
        <Page title="Courses and batches" sub="Inactive courses stay in reports but are hidden from the course list.">
          <div className="cols c-main">
            <Block flush title={`${rows.length} course${rows.length === 1 ? '' : 's'}`} tools={<SearchBox value={find} onChange={setFind} placeholder="Title, subject, board or batch" label="Search courses" />}>
              {rows.length ? (
                <div className="table-wrap">
                  <table>
                    <thead><tr>{th('title', 'Course')}{th('teacher', 'Teacher')}{th('fee', 'Fee', 'num')}{th('n', 'Enrolled', 'num')}<th /></tr></thead>
                    <tbody>
                      {sorted.map((c) => (
                        <tr key={c.id} style={c.id === editId ? { background: 'var(--accent-soft)' } : undefined}>
                          <td>{c.title}{!c.active && <> <Tag kind="bad">Inactive</Tag></>}<span className="sub-line">{c.board} &middot; batch {c.batch || '-'}</span></td>
                          <td>{c.teacher || <span className="muted">Not assigned</span>}</td>
                          <td className="num">{inr(c.fee)}</td><td className="num">{c.n}</td>
                          <td className="num"><Link to={`/admin/courses?edit=${c.id}`}>Edit</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <Empty title="No course matches." />}
            </Block>
            <div className="sticky">
              <Block title={edit ? `Edit: ${edit.title}` : 'Add a course'}>
                <form onSubmit={save} key={edit?.id || 'new'} noValidate>
                  <Field id="ct" label="Title" error={errs.title}><input name="title" defaultValue={edit?.title} /></Field>
                  <div className="row">
                    <Field id="cs" label="Subject" error={errs.subject}><input name="subject" defaultValue={edit?.subject} /></Field>
                    <Field id="cl" label="Class" error={errs.class_level}><select name="class_level" defaultValue={edit?.class_level || '10'}>{['9', '10', '11', '12'].map((x) => <option key={x}>{x}</option>)}</select></Field>
                  </div>
                  <div className="row">
                    <Field id="cb" label="Board" error={errs.board}><select name="board" defaultValue={edit?.board || 'CBSE'}>{['CBSE', 'ICSE', 'WBCHSE'].map((x) => <option key={x}>{x}</option>)}</select></Field>
                    <Field id="cf" label="Fee (Rs.)" error={errs.fee}><input type="number" min={0} name="fee" defaultValue={edit ? edit.fee : 0} /></Field>
                  </div>
                  <Field id="cte" label="Teacher">
                    <select name="teacher_id" defaultValue={edit?.teacher_id || ''}>
                      <option value="">None</option>
                      {teachers.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.subject})</option>)}
                    </select>
                  </Field>
                  <Field id="cba" label="Batch code"><input name="batch" defaultValue={edit?.batch || ''} /></Field>
                  <Field id="cde" label="Description"><textarea name="description" defaultValue={edit?.description || ''} /></Field>
                  {edit && <label className="check"><input type="checkbox" name="active" defaultChecked={!!edit.active} /> Active (shown in the course list)</label>}
                  <div className="form-actions">
                    <button className={`btn${busy ? ' busy' : ''}`} type="submit" disabled={busy}>{edit ? 'Save changes' : 'Add course'}</button>
                    {edit && <Link to="/admin/courses">Cancel</Link>}
                  </div>
                </form>
              </Block>
            </div>
          </div>
        </Page>
      );
    }}</Load>
  );
}
