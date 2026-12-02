// Teacher side of FR-3 (lessons), FR-4 (classes), FR-5 (tests), FR-6 (doubts) and FR-7 (batch report)
import { Router } from 'express';
import { fmt, now, parseDt } from '../db.js';
import { classState, fail, login, progressData, str, toInt } from '../lib.js';
import { NOTES_EXT, VIDEO_EXT, checkFile, dropFiles } from '../uploads.js';

const nice = (s) => {
  const d = parseDt(s);
  return d ? d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '';
};

export default function teacherRoutes(upload) {
  const r = Router();
  r.use('/teach', login('teacher'));

  const myCourses = (req) => req.db.all('SELECT * FROM courses WHERE teacher_id=? ORDER BY id', req.me.id);
  const owns = (req, cid) => myCourses(req).some((c) => c.id === cid);

  r.get('/teach/home', (req, res) => {
    const mine = req.db.all('SELECT c.*, (SELECT COUNT(*) FROM enrolments e WHERE e.course_id=c.id) AS n_students FROM courses c WHERE c.teacher_id=? ORDER BY c.id', req.me.id);
    const pending = req.db.all(`SELECT d.*, u.name AS student, c.title AS course FROM doubts d JOIN users u ON u.id=d.student_id
      JOIN courses c ON c.id=d.course_id WHERE d.teacher_id=? AND d.status='Assigned' ORDER BY d.id`, req.me.id);
    const upcoming = req.db.all('SELECT lc.*, co.title FROM live_classes lc JOIN courses co ON co.id=lc.course_id WHERE co.teacher_id=? ORDER BY lc.starts_at', req.me.id)
      .map((c) => ({ ...c, state: classState(c) })).filter((c) => c.state !== 'over');
    res.json({ mine, pending, upcoming });
  });

  // ---------------------------------------------------------------- FR-3 publish a lesson
  r.get('/teach/content', (req, res) => {
    const lessons = req.db.all(`SELECT l.*, c.title FROM lessons l JOIN courses c ON c.id=l.course_id
      WHERE c.teacher_id=? ORDER BY c.id, l.position`, req.me.id);
    res.json({ mine: myCourses(req), lessons });
  });

  r.post('/teach/content', upload.fields([{ name: 'video', maxCount: 1 }, { name: 'notes', maxCount: 1 }]), (req, res) => {
    const cid = toInt(req.body?.course_id);
    const chapter = str(req.body?.chapter);
    const topic = str(req.body?.topic);
    if (!owns(req, cid) || !chapter || !topic) {
      dropFiles(req.files);
      throw fail(400, 'Choose one of your courses and fill chapter and topic.');
    }
    const [video, e1] = checkFile(req.files?.video?.[0], VIDEO_EXT);
    const [notes, e2] = checkFile(req.files?.notes?.[0], NOTES_EXT);
    const text = str(req.body?.notes_text);
    if (e1 || e2) {
      dropFiles({ v: video ? req.files.video : [], n: notes ? req.files.notes : [] });
      throw fail(400, e1 || e2);
    }
    if (!video && !notes && !text) throw fail(400, 'Add a video, a PDF or some notes text.');
    const pos = req.db.get('SELECT COALESCE(MAX(position),0)+1 AS n FROM lessons WHERE course_id=?', cid).n;
    const id = req.db.run('INSERT INTO lessons (course_id,chapter,topic,video_file,notes_file,notes_text,position) VALUES (?,?,?,?,?,?,?)',
      cid, chapter, topic, video, notes, text || null, pos);
    res.status(201).json({ id, message: 'Lesson published to enrolled students.' });
  });

  // ---------------------------------------------------------------- FR-4 schedule a class
  r.get('/teach/classes', (req, res) => {
    const rows = req.db.all(`SELECT lc.*, co.title, (SELECT COUNT(*) FROM attendance a WHERE a.class_id=lc.id) AS present,
        (SELECT COUNT(*) FROM enrolments e WHERE e.course_id=lc.course_id) AS strength
      FROM live_classes lc JOIN courses co ON co.id=lc.course_id WHERE co.teacher_id=? ORDER BY lc.starts_at DESC`, req.me.id);
    res.json({ mine: myCourses(req), classes: rows });
  });

  r.post('/teach/classes', (req, res) => {
    const cid = toInt(req.body?.course_id);
    const topic = str(req.body?.topic);
    const start = parseDt(str(req.body?.starts_at));
    const dur = toInt(req.body?.duration_min) || 60;
    if (!owns(req, cid) || !topic || !start) throw fail(400, 'Fill course, topic, date and time.');
    if (start < new Date()) throw fail(400, 'Class time cannot be in the past.');
    const end = new Date(start.getTime() + dur * 60000);
    // a teacher cannot be in two classes at once
    const clash = req.db.all('SELECT lc.* FROM live_classes lc JOIN courses co ON co.id=lc.course_id WHERE co.teacher_id=?', req.me.id)
      .find((c) => {
        const s2 = parseDt(c.starts_at);
        return start < new Date(s2.getTime() + c.duration_min * 60000) && s2 < end;
      });
    if (clash) throw fail(409, `Schedule clash with '${clash.topic}' at ${nice(clash.starts_at)}.`);
    const id = req.db.run('INSERT INTO live_classes (course_id,topic,starts_at,duration_min,room) VALUES (?,?,?,?,?)',
      cid, topic, fmt(start, false), dur, 'pending');
    req.db.run('UPDATE live_classes SET room=? WHERE id=?', `https://meet.jit.si/OEP-class-${1000 + id}`, id);
    res.status(201).json({ id, message: "Class scheduled. It now shows in the students' timetable." });
  });

  r.get('/teach/classes/:id/attendance', (req, res) => {
    const c = req.db.get('SELECT lc.*, co.title, co.teacher_id FROM live_classes lc JOIN courses co ON co.id=lc.course_id WHERE lc.id=?', toInt(req.params.id));
    if (!c || c.teacher_id !== req.me.id) throw fail(404, 'That page or record does not exist.');
    const rows = req.db.all(`SELECT u.name, u.email, a.joined_at FROM enrolments e JOIN users u ON u.id=e.student_id
      LEFT JOIN attendance a ON a.student_id=u.id AND a.class_id=? WHERE e.course_id=? ORDER BY u.name`, c.id, c.course_id);
    res.json({ class: c, rows });
  });

  // ---------------------------------------------------------------- FR-5 create and open/close tests
  r.get('/teach/tests', (req, res) => {
    const rows = req.db.all(`SELECT t.*, c.title AS course, (SELECT COUNT(*) FROM questions x WHERE x.test_id=t.id) AS n_q,
        (SELECT COUNT(*) FROM attempts a WHERE a.test_id=t.id AND a.submitted_at IS NOT NULL) AS n_att,
        (SELECT ROUND(AVG(100.0*score/total)) FROM attempts a WHERE a.test_id=t.id AND a.submitted_at IS NOT NULL) AS avg_pct
      FROM tests t JOIN courses c ON c.id=t.course_id WHERE c.teacher_id=? ORDER BY t.id DESC`, req.me.id);
    res.json({ mine: myCourses(req), tests: rows });
  });

  r.post('/teach/tests', (req, res) => {
    const cid = toInt(req.body?.course_id);
    const title = str(req.body?.title);
    const dur = toInt(req.body?.duration_min);
    let qs = [];
    for (const q of Array.isArray(req.body?.questions) ? req.body.questions : []) {
      const text = str(q?.text);
      if (!text) continue;
      const opts = ['a', 'b', 'c', 'd'].map((k) => str(q[k]));
      if (opts.some((o) => !o) || !['a', 'b', 'c', 'd'].includes(q.ans)) { qs = null; break; }
      qs.push([text, ...opts, q.ans, toInt(q.marks) || 1, str(q.topic) || 'General', str(q.sol)]);
    }
    if (!owns(req, cid) || !title || !dur || dur < 1 || !qs || !qs.length) {
      throw fail(400, 'Incomplete test details: course, title, duration and at least one full question are needed.');
    }
    const tid = req.db.tx(() => {
      const id = req.db.run('INSERT INTO tests (course_id,title,duration_min,created_at) VALUES (?,?,?,?)', cid, title, dur, now());
      for (const q of qs) {
        req.db.run('INSERT INTO questions (test_id,text,opt_a,opt_b,opt_c,opt_d,answer,marks,topic,solution) VALUES (?,?,?,?,?,?,?,?,?,?)', id, ...q);
      }
      return id;
    });
    res.status(201).json({ id: tid, message: `Test '${title}' created with ${qs.length} question(s).` });
  });

  r.post('/teach/tests/:id/toggle', (req, res) => {
    const t = req.db.get('SELECT t.*, c.teacher_id FROM tests t JOIN courses c ON c.id=t.course_id WHERE t.id=?', toInt(req.params.id));
    if (!t || t.teacher_id !== req.me.id) throw fail(404, 'That page or record does not exist.');
    req.db.run('UPDATE tests SET is_open=? WHERE id=?', t.is_open ? 0 : 1, t.id);
    res.json({ is_open: t.is_open ? 0 : 1 });
  });

  // ---------------------------------------------------------------- FR-6 answer doubts
  r.get('/teach/doubts', (req, res) => {
    const rows = req.db.all(`SELECT d.*, u.name AS student, c.title AS course FROM doubts d JOIN users u ON u.id=d.student_id
      JOIN courses c ON c.id=d.course_id WHERE d.teacher_id=? ORDER BY d.status='Answered', d.id DESC`, req.me.id);
    res.json({ doubts: rows });
  });

  r.post('/teach/doubts/:id/answer', (req, res) => {
    const ans = str(req.body?.answer);
    const d = req.db.get('SELECT * FROM doubts WHERE id=? AND teacher_id=?', toInt(req.params.id), req.me.id);
    if (!d || !ans) throw fail(400, 'Write an answer before sending.');
    req.db.run("UPDATE doubts SET answer=?, status='Answered', answered_at=? WHERE id=?", ans, now(), d.id);
    res.json({ message: 'Answer sent to the student.' });
  });

  // ---------------------------------------------------------------- FR-7 batch report
  r.get('/teach/report', (req, res) => {
    const mine = myCourses(req);
    const cid = toInt(req.query.course_id) || mine[0]?.id;
    const course = mine.find((c) => c.id === cid) || null;
    const rows = [];
    if (course) {
      for (const s of req.db.all('SELECT u.id, u.name FROM users u JOIN enrolments e ON e.student_id=u.id WHERE e.course_id=? ORDER BY u.name', cid)) {
        const d = progressData(req.db, s.id, new Set([cid]));
        if (d.length) rows.push({ student: s, ...d[0] });
      }
    }
    res.json({ mine, course, rows });
  });

  return r;
}
