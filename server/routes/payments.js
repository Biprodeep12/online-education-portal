// FR-8 Process payment. "PayDemo" stands in for the real gateway: no money moves.
import { Router } from 'express';
import crypto from 'node:crypto';
import { now } from '../db.js';
import { fail, isEnrolled, login, str, toInt } from '../lib.js';

const r = Router();
const gstOf = (fee) => Math.round(fee * 0.18);

function checkoutCourse(req) {
  const studentId = req.me.role === 'parent' ? req.me.child_id : req.me.id;
  const c = req.db.get('SELECT * FROM courses WHERE id=? AND active=1', toInt(req.params.cid));
  if (!c) throw fail(404, 'That page or record does not exist.');
  if (isEnrolled(req.db, studentId, c.id)) throw fail(409, 'Duplicate payment blocked: the student is already enrolled.', { course_id: c.id });
  return { c, studentId };
}

r.get('/checkout/:cid', login('student', 'parent'), (req, res) => {
  const { c } = checkoutCourse(req);
  const gst = gstOf(c.fee);
  res.json({ course: c, gst, total: c.fee + gst });
});

r.post('/checkout/:cid', login('student', 'parent'), (req, res) => {
  const { c, studentId } = checkoutCourse(req);
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const order = `OEP-${ymd}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  req.db.run("INSERT INTO payments (order_no,student_id,payer_id,course_id,amount,status,created_at) VALUES (?,?,?,?,?,'Pending',?)",
    order, studentId, req.me.id, c.id, c.fee + gstOf(c.fee), now());
  res.status(201).json({ order });
});

function ownPayment(req, order) {
  const p = req.db.get('SELECT p.*, c.title FROM payments p JOIN courses c ON c.id=p.course_id WHERE order_no=?', order);
  if (!p || p.payer_id !== req.me.id) throw fail(404, 'That page or record does not exist.');
  return p;
}

r.get('/gateway/:order', login('student', 'parent'), (req, res) => {
  res.json({ payment: ownPayment(req, req.params.order) });
});

// the gateway page posts the outcome here and gets back what it would send to the callback URL
r.post('/gateway/:order', login('student', 'parent'), (req, res) => {
  ownPayment(req, req.params.order);
  const outcome = ['success', 'fail', 'cancel'].includes(req.body?.outcome) ? req.body.outcome : 'fail';
  const ref = outcome === 'success' ? `PG-${crypto.randomInt(100000, 1000000)}` : '';
  res.json({ order: req.params.order, status: outcome, ref });
});

// callback from the gateway; a second call for the same order changes nothing
r.post('/payment/callback', login('student', 'parent'), (req, res) => {
  const order = str(req.body?.order);
  const status = str(req.body?.status);
  const p = ownPayment(req, order);
  if (p.status !== 'Pending') {
    return res.status(409).json({ error: 'This order has already been processed.', status: p.status, payment_id: p.id, course_id: p.course_id });
  }
  if (status === 'success') {
    if (isEnrolled(req.db, p.student_id, p.course_id)) {
      req.db.run("UPDATE payments SET status='Duplicate' WHERE id=?", p.id);
      return res.status(409).json({ error: 'Duplicate payment: the student was already enrolled. The amount will be refunded.', status: 'Duplicate', course_id: p.course_id });
    }
    req.db.tx(() => {
      req.db.run("UPDATE payments SET status='Success', gateway_ref=?, paid_at=? WHERE id=?", str(req.body?.ref), now(), p.id);
      req.db.run('INSERT INTO enrolments (student_id,course_id,enrolled_on) VALUES (?,?,?)', p.student_id, p.course_id, now());
    });
    return res.json({ status: 'Success', payment_id: p.id, course_id: p.course_id, message: 'Payment successful. Enrolment confirmed.' });
  }
  const st = status === 'cancel' ? 'Cancelled' : 'Failed';
  req.db.run('UPDATE payments SET status=? WHERE id=?', st, p.id);
  res.json({ status: st, course_id: p.course_id, message: `Payment ${st.toLowerCase()}. No money was taken.` });
});

r.get('/invoices/:pid', login('student', 'parent', 'admin'), (req, res) => {
  const p = req.db.get(`SELECT p.*, c.title, c.fee, s.name AS student, s.email AS s_email, y.name AS payer FROM payments p
    JOIN courses c ON c.id=p.course_id JOIN users s ON s.id=p.student_id JOIN users y ON y.id=p.payer_id WHERE p.id=?`, toInt(req.params.pid));
  if (!p || p.status !== 'Success' || (req.me.role !== 'admin' && ![p.payer_id, p.student_id].includes(req.me.id))) {
    throw fail(404, 'That page or record does not exist.');
  }
  res.json({ invoice: p });
});

r.get('/payments', login('student', 'parent'), (req, res) => {
  const rows = req.db.all(`SELECT p.*, c.title FROM payments p JOIN courses c ON c.id=p.course_id
    WHERE p.payer_id=? OR p.student_id=? ORDER BY p.id DESC`, req.me.id, req.me.id);
  res.json({ payments: rows });
});

export default r;
