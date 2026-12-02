// Shared helpers used by the route files.
import { parseDt } from './db.js';

export const OTP_VALID_MIN = 5;
export const JOIN_EARLY_MIN = 10;
export const GRACE_SEC = 30;

// throw fail(400, 'message') inside a route; the error handler turns it into JSON
export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
export const fail = (status, message, extra) => new HttpError(status, message, extra);

export const toInt = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isNaN(n) ? null : n;
};
export const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

// req.db is set by app.js; req.me is the logged-in user row (or null)
export function loadUser(req, _res, next) {
  const uid = req.session?.uid;
  req.me = uid ? req.db.get('SELECT * FROM users WHERE id=? AND active=1', uid) || null : null;
  next();
}

export function login(...roles) {
  return (req, _res, next) => {
    if (!req.me) return next(fail(401, 'Please log in first.'));
    if (roles.length && !roles.includes(req.me.role)) return next(fail(403, 'You are not authorised to view this page.'));
    next();
  };
}

export const publicUser = (u) => u && {
  id: u.id, name: u.name, email: u.email, mobile: u.mobile, role: u.role,
  class_level: u.class_level, board: u.board, subject: u.subject, child_id: u.child_id,
};

export const isEnrolled = (db, studentId, courseId) =>
  !!db.get('SELECT 1 AS x FROM enrolments WHERE student_id=? AND course_id=?', studentId, courseId);

// a class can be joined from 10 minutes before the start until it ends
export function classState(c, at = new Date()) {
  const start = parseDt(c.starts_at);
  const end = new Date(start.getTime() + c.duration_min * 60000);
  if (at < new Date(start.getTime() - JOIN_EARLY_MIN * 60000)) return 'upcoming';
  if (at > end) return 'over';
  return 'live';
}

// lessons done, attendance, test average and topic-wise marks for one student
export function progressData(db, studentId, onlyCourseIds = null) {
  let courses = db.all('SELECT c.* FROM courses c JOIN enrolments e ON e.course_id=c.id WHERE e.student_id=? ORDER BY c.id', studentId);
  if (onlyCourseIds) courses = courses.filter((c) => onlyCourseIds.has(c.id));
  const nowText = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const cutoff = `${nowText.getFullYear()}-${pad(nowText.getMonth() + 1)}-${pad(nowText.getDate())} ${pad(nowText.getHours())}:${pad(nowText.getMinutes())}`;
  return courses.map((c) => {
    const nL = db.get('SELECT COUNT(*) AS n FROM lessons WHERE course_id=?', c.id).n;
    const dL = db.get('SELECT COUNT(*) AS n FROM lesson_progress p JOIN lessons l ON l.id=p.lesson_id WHERE l.course_id=? AND p.student_id=?', c.id, studentId).n;
    const held = db.get('SELECT COUNT(*) AS n FROM live_classes WHERE course_id=? AND starts_at<=?', c.id, cutoff).n;
    const att = db.get('SELECT COUNT(*) AS n FROM attendance a JOIN live_classes lc ON lc.id=a.class_id WHERE lc.course_id=? AND a.student_id=?', c.id, studentId).n;
    const attempts = db.all('SELECT a.*, t.title FROM attempts a JOIN tests t ON t.id=a.test_id WHERE t.course_id=? AND a.student_id=? AND a.submitted_at IS NOT NULL', c.id, studentId);
    const topics = {};
    for (const a of attempts) {
      const ans = JSON.parse(a.answers || '{}');
      for (const q of db.all('SELECT * FROM questions WHERE test_id=? ORDER BY id', a.test_id)) {
        const [got, tot] = topics[q.topic] || [0, 0];
        topics[q.topic] = [got + (ans[String(q.id)] === q.answer ? q.marks : 0), tot + q.marks];
      }
    }
    const weak = Object.entries(topics).filter(([, [g, t]]) => t && g / t < 0.5).map(([k]) => k).sort();
    const sc = attempts.reduce((s, a) => s + a.score, 0);
    const tt = attempts.reduce((s, a) => s + a.total, 0);
    return {
      course: c,
      lessons: [dL, nL],
      lesson_pct: nL ? Math.round((100 * dL) / nL) : 0,
      attendance: [att, held],
      att_pct: held ? Math.round((100 * att) / held) : null,
      tests: attempts.map((a) => ({ id: a.id, title: a.title, score: a.score, total: a.total })),
      test_pct: tt ? Math.round((100 * sc) / tt) : null,
      topics,
      weak,
    };
  });
}
