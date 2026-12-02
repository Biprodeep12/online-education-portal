// FR-3 Deliver learning content and FR-4 live classes (student side)
import { Router } from 'express';
import { now } from '../db.js';
import { classState, fail, isEnrolled, login, toInt } from '../lib.js';

const r = Router();

r.get('/learn/:cid', login('student'), (req, res) => {
  const cid = toInt(req.params.cid);
  const c = req.db.get('SELECT * FROM courses WHERE id=?', cid);
  if (!c) throw fail(404, 'That page or record does not exist.');
  if (!isEnrolled(req.db, req.me.id, cid)) throw fail(403, 'You are not enrolled in this course.', { course_id: cid });
  const lessons = req.db.all(`SELECT l.*, p.completed_on FROM lessons l LEFT JOIN lesson_progress p
    ON p.lesson_id=l.id AND p.student_id=? WHERE l.course_id=? ORDER BY l.position`, req.me.id, cid);
  res.json({ course: c, lessons });
});

r.get('/lessons/:id', login('student'), (req, res) => {
  const l = req.db.get('SELECT l.*, c.title AS course FROM lessons l JOIN courses c ON c.id=l.course_id WHERE l.id=?', toInt(req.params.id));
  if (!l) throw fail(404, 'That page or record does not exist.');
  if (!isEnrolled(req.db, req.me.id, l.course_id)) throw fail(403, 'You are not enrolled in this course.', { course_id: l.course_id });
  const done = !!req.db.get('SELECT 1 AS x FROM lesson_progress WHERE student_id=? AND lesson_id=?', req.me.id, l.id);
  const siblings = req.db.all(`SELECT l.id, l.chapter, l.topic, (p.lesson_id IS NOT NULL) AS done FROM lessons l
    LEFT JOIN lesson_progress p ON p.lesson_id=l.id AND p.student_id=? WHERE l.course_id=? ORDER BY l.position`, req.me.id, l.course_id);
  res.json({ lesson: l, done, siblings });
});

r.post('/lessons/:id/complete', login('student'), (req, res) => {
  const l = req.db.get('SELECT * FROM lessons WHERE id=?', toInt(req.params.id));
  if (!l) throw fail(404, 'That page or record does not exist.');
  if (!isEnrolled(req.db, req.me.id, l.course_id)) throw fail(403, 'You are not enrolled in this course.');
  req.db.run('INSERT OR IGNORE INTO lesson_progress VALUES (?,?,?)', req.me.id, l.id, now());
  res.json({ message: 'Lesson marked as completed.', course_id: l.course_id });
});

// ---------------------------------------------------------------- FR-4 timetable and joining
r.get('/classes', login('student'), (req, res) => {
  const rows = req.db.all(`SELECT lc.*, c.title,
      (SELECT 1 FROM attendance a WHERE a.class_id=lc.id AND a.student_id=?) AS attended
    FROM live_classes lc JOIN enrolments e ON e.course_id=lc.course_id JOIN courses c ON c.id=lc.course_id
    WHERE e.student_id=? ORDER BY lc.starts_at`, req.me.id, req.me.id);
  res.json({ classes: rows.map((c) => ({ ...c, state: classState(c) })) });
});

r.post('/classes/:id/join', login('student'), (req, res) => {
  const c = req.db.get('SELECT lc.*, co.title FROM live_classes lc JOIN courses co ON co.id=lc.course_id WHERE lc.id=?', toInt(req.params.id));
  if (!c) throw fail(404, 'That page or record does not exist.');
  if (!isEnrolled(req.db, req.me.id, c.course_id)) throw fail(403, 'You are not enrolled in this batch.');
  if (classState(c) !== 'live') throw fail(409, 'This class is not in session.');
  req.db.run('INSERT OR IGNORE INTO attendance VALUES (?,?,?)', c.id, req.me.id, now());
  res.json({ class: c, message: 'Your attendance has been marked.' });
});

export default r;
