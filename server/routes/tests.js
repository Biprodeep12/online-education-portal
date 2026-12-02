// FR-5 Conduct tests (student side). The teacher side is in teacher.js.
import { Router } from 'express';
import { now, parseDt } from '../db.js';
import { GRACE_SEC, fail, isEnrolled, login, toInt } from '../lib.js';

const r = Router();

r.get('/tests', login('student'), (req, res) => {
  const rows = req.db.all(`SELECT t.*, c.title AS course, (SELECT COUNT(*) FROM questions x WHERE x.test_id=t.id) AS n_q,
      a.id AS attempt_id, a.score, a.total, a.submitted_at
    FROM tests t JOIN enrolments e ON e.course_id=t.course_id JOIN courses c ON c.id=t.course_id
    LEFT JOIN attempts a ON a.test_id=t.id AND a.student_id=e.student_id
    WHERE e.student_id=? ORDER BY t.id`, req.me.id);
  res.json({ tests: rows });
});

function loadTest(req) {
  const t = req.db.get('SELECT t.*, c.title AS course FROM tests t JOIN courses c ON c.id=t.course_id WHERE t.id=?', toInt(req.params.id));
  if (!t) throw fail(404, 'That page or record does not exist.');
  if (!isEnrolled(req.db, req.me.id, t.course_id)) throw fail(403, 'You are not enrolled in this course.');
  const attempt = req.db.get('SELECT * FROM attempts WHERE test_id=? AND student_id=?', t.id, req.me.id);
  if (attempt?.submitted_at) throw fail(409, 'Test already attempted.', { attempt_id: attempt.id });
  return { t, attempt };
}

// opens the paper; the timer starts from the first open, so a refresh does not reset it
r.post('/tests/:id/start', login('student'), (req, res) => {
  let { t, attempt } = loadTest(req);
  if (!t.is_open) throw fail(409, 'This test is not open.');
  if (!attempt) {
    req.db.run('INSERT INTO attempts (test_id,student_id,started_at) VALUES (?,?,?)', t.id, req.me.id, now());
    attempt = req.db.get('SELECT * FROM attempts WHERE test_id=? AND student_id=?', t.id, req.me.id);
  }
  const questions = req.db.all('SELECT id, text, opt_a, opt_b, opt_c, opt_d, marks FROM questions WHERE test_id=? ORDER BY id', t.id);
  const deadline = parseDt(attempt.started_at).getTime() + t.duration_min * 60000;
  const remaining = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
  res.json({ test: t, questions, remaining });
});

// answers are checked on the server; a paper sent after time + 30 s grace is still saved but flagged
r.post('/tests/:id/submit', login('student'), (req, res) => {
  const { t, attempt } = loadTest(req);
  if (!attempt) throw fail(400, 'Open the test before submitting it.');
  const given = req.body?.answers || {};
  const questions = req.db.all('SELECT * FROM questions WHERE test_id=? ORDER BY id', t.id);
  const answers = {};
  for (const q of questions) {
    const a = given[String(q.id)];
    if (['a', 'b', 'c', 'd'].includes(a)) answers[String(q.id)] = a;
  }
  const score = questions.reduce((s, q) => s + (answers[String(q.id)] === q.answer ? q.marks : 0), 0);
  const total = questions.reduce((s, q) => s + q.marks, 0);
  const late = Date.now() > parseDt(attempt.started_at).getTime() + t.duration_min * 60000 + GRACE_SEC * 1000;
  req.db.run('UPDATE attempts SET submitted_at=?, score=?, total=?, answers=? WHERE id=?', now(), score, total, JSON.stringify(answers), attempt.id);
  res.json({
    attempt_id: attempt.id, score, total, late,
    message: late ? 'Time was over, so the test was closed automatically.' : null,
  });
});

// result with solutions: the student, the parent of that student, or a teacher
r.get('/results/:aid', login('student', 'parent', 'teacher'), (req, res) => {
  const a = req.db.get('SELECT a.*, t.title, t.course_id FROM attempts a JOIN tests t ON t.id=a.test_id WHERE a.id=?', toInt(req.params.aid));
  const me = req.me;
  if (!a || !a.submitted_at || (me.role === 'student' && a.student_id !== me.id) || (me.role === 'parent' && a.student_id !== me.child_id)) {
    throw fail(404, 'That page or record does not exist.');
  }
  const questions = req.db.all('SELECT * FROM questions WHERE test_id=? ORDER BY id', a.test_id);
  res.json({ attempt: a, questions, answers: JSON.parse(a.answers || '{}') });
});

export default r;
