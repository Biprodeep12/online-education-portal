// FR-2 Browse and enrol in courses, plus the student's own desk
import { Router } from 'express';
import { now } from '../db.js';
import { classState, fail, isEnrolled, login, str, toInt } from '../lib.js';

const r = Router();

const COURSE_SELECT = 'SELECT c.*, u.name AS teacher FROM courses c LEFT JOIN users u ON u.id=c.teacher_id';

r.get('/courses', (req, res) => {
  const kw = str(req.query.q);
  const { class: cls = '', board = '', subject = '' } = req.query;
  let sql = `${COURSE_SELECT} WHERE c.active=1`;
  const args = [];
  if (kw) {
    sql += ' AND (c.title LIKE ? OR c.description LIKE ? OR c.subject LIKE ?)';
    args.push(`%${kw}%`, `%${kw}%`, `%${kw}%`);
  }
  if (cls) { sql += ' AND c.class_level=?'; args.push(String(cls)); }
  if (board) { sql += ' AND c.board=?'; args.push(String(board)); }
  if (subject) { sql += ' AND c.subject=?'; args.push(String(subject)); }
  const limit = toInt(req.query.limit);
  sql += req.query.featured ? ' ORDER BY c.class_level DESC, c.title' : ' ORDER BY c.class_level, c.title';
  if (limit) sql += ` LIMIT ${Math.min(limit, 50)}`;
  const courses = req.db.all(sql, ...args);
  const subjects = req.db.all('SELECT DISTINCT subject FROM courses WHERE active=1 ORDER BY subject').map((x) => x.subject);
  res.json({ courses, subjects });
});

r.get('/courses/:id', (req, res) => {
  const c = req.db.get(`${COURSE_SELECT} WHERE c.id=?`, toInt(req.params.id));
  if (!c) throw fail(404, 'That page or record does not exist.');
  const lessons = req.db.all('SELECT id, chapter, topic FROM lessons WHERE course_id=? ORDER BY position', c.id);
  const enrolled = !!(req.me && req.me.role === 'student' && isEnrolled(req.db, req.me.id, c.id));
  res.json({ course: c, lessons, enrolled });
});

// free course: enrol now. Paid course: send the user to checkout (FR-8)
r.post('/courses/:id/enrol', login('student'), (req, res) => {
  const studentId = req.me.id;
  const c = req.db.get('SELECT * FROM courses WHERE id=?', toInt(req.params.id));
  if (!c || !c.active) throw fail(404, 'Course not available.');
  if (isEnrolled(req.db, studentId, c.id)) throw fail(409, 'Already enrolled in this course.');
  if (c.fee > 0) return res.json({ checkout: true, course_id: c.id });
  req.db.run('INSERT INTO enrolments (student_id,course_id,enrolled_on) VALUES (?,?,?)', studentId, c.id, now());
  res.status(201).json({ enrolled: true, message: `Enrolled in ${c.title}.` });
});

// the student's desk: courses with progress, next classes, tests not yet written, latest doubts
r.get('/student/home', login('student'), (req, res) => {
  const id = req.me.id;
  const courses = req.db.all(`SELECT c.*, (SELECT name FROM users u WHERE u.id=c.teacher_id) AS teacher,
      (SELECT COUNT(*) FROM lessons l WHERE l.course_id=c.id) AS n_lessons,
      (SELECT COUNT(*) FROM lesson_progress p JOIN lessons l ON l.id=p.lesson_id WHERE l.course_id=c.id AND p.student_id=?) AS n_done
    FROM courses c JOIN enrolments e ON e.course_id=c.id WHERE e.student_id=? ORDER BY c.id`, id, id)
    .map((c) => ({
      ...c,
      // first lesson of the course not yet marked done, for the "continue" link
      next: req.db.get(`SELECT l.id, l.chapter, l.topic FROM lessons l WHERE l.course_id=? AND NOT EXISTS
        (SELECT 1 FROM lesson_progress p WHERE p.lesson_id=l.id AND p.student_id=?) ORDER BY l.position LIMIT 1`, c.id, id) || null,
    }));
  const classes = req.db.all(`SELECT lc.*, c.title FROM live_classes lc JOIN enrolments e ON e.course_id=lc.course_id
    JOIN courses c ON c.id=lc.course_id WHERE e.student_id=? ORDER BY lc.starts_at`, id)
    .map((c) => ({ ...c, state: classState(c) }))
    .filter((c) => c.state !== 'over')
    .slice(0, 3);
  const tests = req.db.all(`SELECT t.*, c.title AS course FROM tests t JOIN enrolments e ON e.course_id=t.course_id
    JOIN courses c ON c.id=t.course_id WHERE e.student_id=? AND t.is_open=1 AND NOT EXISTS
    (SELECT 1 FROM attempts a WHERE a.test_id=t.id AND a.student_id=? AND a.submitted_at IS NOT NULL) ORDER BY t.id`, id, id);
  const doubts = req.db.all(`SELECT d.id, d.topic, d.text, d.status, d.asked_at, c.title AS course FROM doubts d
    JOIN courses c ON c.id=d.course_id WHERE d.student_id=? ORDER BY d.id DESC LIMIT 3`, id);
  res.json({ courses, classes, tests, doubts });
});

export default r;
