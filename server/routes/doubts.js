// FR-6 Resolve doubts (student side) and FR-7 progress reports
import { Router } from 'express';
import { now } from '../db.js';
import { fail, isEnrolled, login, progressData, str, toInt } from '../lib.js';
import { IMAGE_EXT, checkFile, dropFiles } from '../uploads.js';

export default function doubtRoutes(upload) {
  const r = Router();

  r.get('/doubts', login('student'), (req, res) => {
    const courses = req.db.all('SELECT c.id, c.title FROM courses c JOIN enrolments e ON e.course_id=c.id WHERE e.student_id=? ORDER BY c.id', req.me.id);
    const doubts = req.db.all(`SELECT d.*, c.title AS course, u.name AS teacher FROM doubts d JOIN courses c ON c.id=d.course_id
      LEFT JOIN users u ON u.id=d.teacher_id WHERE d.student_id=? ORDER BY d.id DESC`, req.me.id);
    res.json({ doubts, courses });
  });

  // the doubt goes to the course teacher, or else to any active teacher of that subject
  r.post('/doubts', login('student'), upload.single('image'), (req, res) => {
    const text = str(req.body?.text);
    const topic = str(req.body?.topic);
    const cid = toInt(req.body?.course_id);
    const course = cid ? req.db.get('SELECT * FROM courses WHERE id=?', cid) : null;
    const bad = (status, msg) => {
      dropFiles({ image: req.file ? [req.file] : [] });
      return fail(status, msg);
    };
    if (!text || !course || !topic) throw bad(400, 'Please choose a course, write the topic and the doubt.');
    if (!isEnrolled(req.db, req.me.id, cid)) throw bad(403, 'You are not enrolled in this course.');
    const teacher = course.teacher_id
      || req.db.get("SELECT id FROM users WHERE role='teacher' AND subject=? AND active=1", course.subject)?.id;
    if (!teacher) throw bad(409, 'No teacher is available for this subject right now.');
    const [image, err] = checkFile(req.file, IMAGE_EXT);
    if (err) throw fail(400, err);
    const id = req.db.run(`INSERT INTO doubts (student_id,course_id,topic,text,image_file,teacher_id,status,asked_at)
      VALUES (?,?,?,?,?,?,'Assigned',?)`, req.me.id, cid, topic, text, image, teacher, now());
    res.status(201).json({ id, teacher_id: teacher, message: 'Doubt sent. It has been assigned to your subject teacher.' });
  });

  // ---------------------------------------------------------------- FR-7 progress reports
  // the student's own report
  r.get('/progress', login('student'), (req, res) => {
    const student = req.db.get('SELECT id, name, class_level, board FROM users WHERE id=?', req.me.id);
    res.json({ student, data: progressData(req.db, req.me.id) });
  });

  return r;
}
