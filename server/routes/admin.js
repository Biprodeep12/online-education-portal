// FR-9 Administer portal: users, courses and batches, management reports
import { Router } from 'express';
import { hashPassword, now } from '../db.js';
import { fail, login, str, toInt } from '../lib.js';

const r = Router();
r.use('/admin', login('admin'));

const ROLES = ['student', 'parent', 'teacher', 'admin'];

r.get('/admin/users', (req, res) => {
  const role = ROLES.includes(req.query.role) ? req.query.role : '';
  const cols = 'id, name, email, mobile, role, subject, active';
  const users = role
    ? req.db.all(`SELECT ${cols} FROM users WHERE role=? ORDER BY role, name`, role)
    : req.db.all(`SELECT ${cols} FROM users ORDER BY role, name`);
  res.json({ users, role });
});

r.post('/admin/users', (req, res) => {
  const f = req.body || {};
  const name = str(f.name);
  const email = str(f.email).toLowerCase();
  const mobile = str(f.mobile);
  if (!name || !email || !/^\d{10}$/.test(mobile) || !ROLES.includes(f.role)) {
    throw fail(400, 'Invalid record: fill name, email, a 10 digit mobile and role.');
  }
  if (req.db.get('SELECT 1 AS x FROM users WHERE email=? OR mobile=?', email, mobile)) throw fail(409, 'Duplicate record: email or mobile already exists.');
  const id = req.db.run('INSERT INTO users (name,email,mobile,password_hash,role,subject,created_at) VALUES (?,?,?,?,?,?,?)',
    name, email, mobile, hashPassword(str(f.password) || 'welcome123'), f.role, str(f.subject) || null, now());
  res.status(201).json({ id, message: `User ${name} added.` });
});

r.post('/admin/users/:id/status', (req, res) => {
  const uid = toInt(req.params.id);
  if (uid === req.me.id) throw fail(400, 'You cannot deactivate your own account.');
  if (!req.db.get('SELECT 1 AS x FROM users WHERE id=?', uid)) throw fail(404, 'That page or record does not exist.');
  req.db.run('UPDATE users SET active=? WHERE id=?', req.body?.active ? 1 : 0, uid);
  res.json({ message: 'User status updated.' });
});

r.get('/admin/courses', (req, res) => {
  const courses = req.db.all(`SELECT c.*, u.name AS teacher, (SELECT COUNT(*) FROM enrolments e WHERE e.course_id=c.id) AS n
    FROM courses c LEFT JOIN users u ON u.id=c.teacher_id ORDER BY c.id`);
  const teachers = req.db.all("SELECT id, name, subject FROM users WHERE role='teacher' AND active=1 ORDER BY name");
  res.json({ courses, teachers });
});

function courseFields(f) {
  const v = {
    title: str(f.title), subject: str(f.subject), class_level: str(f.class_level), board: str(f.board),
    fee: f.fee === '' || f.fee == null ? null : toInt(f.fee), teacher_id: toInt(f.teacher_id),
    batch: str(f.batch) || null, description: str(f.description) || null,
  };
  if (!v.title || !v.subject || !v.class_level || !v.board || v.fee == null || v.fee < 0) {
    throw fail(400, 'Invalid record: title, subject, class, board and a fee of 0 or more are required.');
  }
  return v;
}

r.post('/admin/courses', (req, res) => {
  const v = courseFields(req.body || {});
  if (req.db.get('SELECT 1 AS x FROM courses WHERE title=? AND board=?', v.title, v.board)) {
    throw fail(409, 'Duplicate record: this course already exists for the board.');
  }
  const id = req.db.run('INSERT INTO courses (title,subject,class_level,board,fee,teacher_id,batch,description) VALUES (?,?,?,?,?,?,?,?)',
    v.title, v.subject, v.class_level, v.board, v.fee, v.teacher_id, v.batch, v.description);
  res.status(201).json({ id, message: 'Course added.' });
});

r.put('/admin/courses/:id', (req, res) => {
  const id = toInt(req.params.id);
  if (!req.db.get('SELECT 1 AS x FROM courses WHERE id=?', id)) throw fail(404, 'That page or record does not exist.');
  const v = courseFields(req.body || {});
  req.db.run('UPDATE courses SET title=?,subject=?,class_level=?,board=?,fee=?,teacher_id=?,batch=?,description=?,active=? WHERE id=?',
    v.title, v.subject, v.class_level, v.board, v.fee, v.teacher_id, v.batch, v.description, req.body?.active ? 1 : 0, id);
  res.json({ message: 'Course updated.' });
});

r.get('/admin/reports', (req, res) => {
  const byRole = req.db.all('SELECT role, COUNT(*) AS n FROM users GROUP BY role ORDER BY role');
  const byCourse = req.db.all(`SELECT c.id, c.title, c.fee, (SELECT COUNT(*) FROM enrolments e WHERE e.course_id=c.id) AS enrolled,
      (SELECT COALESCE(SUM(amount),0) FROM payments p WHERE p.course_id=c.id AND p.status='Success') AS revenue
    FROM courses c ORDER BY revenue DESC, enrolled DESC`);
  const byMonth = req.db.all(`SELECT substr(paid_at,1,7) AS month, COUNT(*) AS n, SUM(amount) AS total FROM payments
    WHERE status='Success' GROUP BY month ORDER BY month`);
  const recent = req.db.all(`SELECT p.*, c.title, u.name AS payer FROM payments p JOIN courses c ON c.id=p.course_id
    JOIN users u ON u.id=p.payer_id ORDER BY p.id DESC LIMIT 8`);
  const totals = {
    users: byRole.reduce((s, x) => s + x.n, 0),
    enrolments: req.db.get('SELECT COUNT(*) AS n FROM enrolments').n,
    revenue: req.db.get("SELECT COALESCE(SUM(amount),0) AS n FROM payments WHERE status='Success'").n,
    open_doubts: req.db.get("SELECT COUNT(*) AS n FROM doubts WHERE status='Assigned'").n,
  };
  res.json({ by_role: byRole, by_course: byCourse, by_month: byMonth, recent, totals });
});

export default r;
