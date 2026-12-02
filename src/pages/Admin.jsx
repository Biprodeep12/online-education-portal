// FR-9 Administer portal: reports, users, courses and batches.
import { Link, useSearchParams } from 'react-router-dom';
import { api, cap, inr, rupees, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Load, Page, Stats, Tag } from '../components/Layout.jsx';
import { payTone } from './Payments.jsx';

export function AdminReports() {
  const q = useApi('/admin/reports');
  return (
    <Load q={q}>{(d) => (
      <Page crumb="Management reports" title="Portal at a glance">
        <Stats items={[
          ['Registered users', d.totals.users],
          ['Enrolments', d.totals.enrolments],
          ['Revenue', rupees(d.totals.revenue)],
          ['Open doubts', d.totals.open_doubts],
        ]} />
        <div className="grid g2">
          <div className="panel">
            <h3>Registrations by role</h3>
            <table>
              <thead><tr><th>Role</th><th className="num">Users</th></tr></thead>
              <tbody>{d.by_role.map((r) => <tr key={r.role}><td>{cap(r.role)}</td><td className="num">{r.n}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="panel">
            <h3>Revenue by month</h3>
            <table>
              <thead><tr><th>Month</th><th className="num">Payments</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {d.by_month.length ? d.by_month.map((m) => <tr key={m.month}><td>{m.month}</td><td className="num">{m.n}</td><td className="num">{rupees(m.total)}</td></tr>)
                  : <tr><td colSpan={3} className="muted">No data for the report.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div className="panel">
          <h3>Enrolments and revenue by course</h3>
          <table>
            <thead><tr><th>Course</th><th className="num">Fee</th><th className="num">Enrolled</th><th className="num">Revenue</th></tr></thead>
            <tbody>{d.by_course.map((c) => <tr key={c.id}><td>{c.title}</td><td className="num">{inr(c.fee)}</td><td className="num">{c.enrolled}</td><td className="num">{rupees(c.revenue)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="panel">
          <h3>Recent payments</h3>
          <table>
            <thead><tr><th>Order</th><th>Payer</th><th>Course</th><th className="num">Amount</th><th>Status</th><th /></tr></thead>
            <tbody>
              {d.recent.map((p) => (
                <tr key={p.id}><td>{p.order_no}</td><td>{p.payer}</td><td>{p.title}</td><td className="num">{rupees(p.amount)}</td>
                  <td><Tag kind={payTone(p.status)}>{p.status}</Tag></td>
                  <td className="num">{p.status === 'Success' && <Link to={`/invoice/${p.id}`}>Invoice</Link>}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Page>
    )}</Load>
  );
}

export function AdminUsers() {
  const { flash } = useSession();
  const [params, setParams] = useSearchParams();
  const role = params.get('role') || '';
  const q = useApi(`/admin/users${role ? `?role=${role}` : ''}`);
  const run = async (fn, form) => {
    try {
      const d = await fn();
      flash(d.message, 'ok');
      form?.reset();
      q.reload();
    } catch (ex) {
      flash(ex.message, 'error');
    }
  };
  const add = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    run(() => api('/admin/users', { method: 'POST', body: Object.fromEntries(new FormData(form)) }), form);
  };
  return (
    <Load q={q}>{({ users }) => (
      <Page title="Users">
        <div className="grid g-side">
          <div className="panel">
            <div className="chips">
              {['', 'student', 'parent', 'teacher', 'admin'].map((r) => (
                <button key={r || 'all'} type="button" className={`btn small${role === r ? '' : ' ghost'}`} onClick={() => setParams(r ? { role: r } : {})}>
                  {r ? `${cap(r)}s` : 'All'}
                </button>
              ))}
            </div>
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th /></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}{u.subject && <> <small>({u.subject})</small></>}</td><td>{u.email}</td><td>{u.role}</td>
                    <td>{u.active ? <Tag kind="ok">Active</Tag> : <Tag kind="bad">Inactive</Tag>}</td>
                    <td className="num">
                      <button type="button" className="btn small ghost" onClick={() => run(() => api(`/admin/users/${u.id}/status`, { method: 'POST', body: { active: !u.active } }))}>
                        {u.active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="panel">
            <h3>Add a user</h3>
            <form onSubmit={add}>
              <label htmlFor="un">Name</label><input id="un" name="name" />
              <label htmlFor="ue">Email</label><input id="ue" name="email" type="email" />
              <label htmlFor="um">Mobile</label><input id="um" name="mobile" />
              <label htmlFor="ur">Role</label><select id="ur" name="role">{['teacher', 'student', 'parent', 'admin'].map((r) => <option key={r}>{r}</option>)}</select>
              <label htmlFor="us">Subject (teachers)</label><input id="us" name="subject" />
              <label htmlFor="up">Temporary password</label><input id="up" name="password" placeholder="welcome123" />
              <div className="form-actions"><button className="btn" type="submit">Add user</button></div>
            </form>
          </div>
        </div>
      </Page>
    )}</Load>
  );
}

export function AdminCourses() {
  const { flash } = useSession();
  const [params, setParams] = useSearchParams();
  const editId = Number(params.get('edit')) || null;
  const q = useApi('/admin/courses');
  const save = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    body.active = form.active ? form.active.checked : true;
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
    }
  };
  return (
    <Load q={q}>{({ courses, teachers }) => {
      const edit = courses.find((c) => c.id === editId);
      return (
        <Page title="Courses and batches">
          <div className="grid g-side">
            <div className="panel">
              <table>
                <thead><tr><th>Course</th><th>Board</th><th>Teacher</th><th>Batch</th><th className="num">Fee</th><th className="num">Enrolled</th><th /></tr></thead>
                <tbody>
                  {courses.map((c) => (
                    <tr key={c.id}>
                      <td>{c.title}{!c.active && <> <Tag kind="bad">Off</Tag></>}</td><td>{c.board}</td><td>{c.teacher || '-'}</td><td>{c.batch || '-'}</td>
                      <td className="num">{inr(c.fee)}</td><td className="num">{c.n}</td>
                      <td className="num"><Link to={`/admin/courses?edit=${c.id}`}>Edit</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="panel">
              <h3>{edit ? 'Edit course' : 'Add a course'}</h3>
              <form onSubmit={save} key={edit?.id || 'new'}>
                <label htmlFor="ct">Title</label><input id="ct" name="title" defaultValue={edit?.title} />
                <div className="row">
                  <div><label htmlFor="cs">Subject</label><input id="cs" name="subject" defaultValue={edit?.subject} /></div>
                  <div><label htmlFor="cl">Class</label><input id="cl" name="class_level" defaultValue={edit?.class_level} /></div>
                </div>
                <div className="row">
                  <div><label htmlFor="cb">Board</label><input id="cb" name="board" defaultValue={edit?.board} /></div>
                  <div><label htmlFor="cf">Fee (Rs.)</label><input id="cf" type="number" name="fee" defaultValue={edit ? edit.fee : 0} /></div>
                </div>
                <label htmlFor="cte">Teacher</label>
                <select id="cte" name="teacher_id" defaultValue={edit?.teacher_id || ''}>
                  <option value="">None</option>
                  {teachers.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.subject})</option>)}
                </select>
                <label htmlFor="cba">Batch code</label><input id="cba" name="batch" defaultValue={edit?.batch || ''} />
                <label htmlFor="cde">Description</label><textarea id="cde" name="description" defaultValue={edit?.description || ''} />
                {edit && <label className="check"><input type="checkbox" name="active" defaultChecked={!!edit.active} /> Active</label>}
                <div className="form-actions">
                  <button className="btn" type="submit">Save</button>
                  {edit && <Link to="/admin/courses">Cancel</Link>}
                </div>
              </form>
            </div>
          </div>
        </Page>
      );
    }}</Load>
  );
}
