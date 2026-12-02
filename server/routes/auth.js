// FR-1 Register and log in
import { Router } from 'express';
import crypto from 'node:crypto';
import { checkPassword, hashPassword, now } from '../db.js';
import { OTP_VALID_MIN, fail, login, publicUser, str } from '../lib.js';

const r = Router();

r.get('/me', (req, res) => res.json({ user: publicUser(req.me) }));

// step 1: check the details and keep them in the session with a 6 digit OTP
r.post('/register', (req, res) => {
  const f = req.body || {};
  const name = str(f.name);
  const email = str(f.email).toLowerCase();
  const mobile = str(f.mobile);
  const password = typeof f.password === 'string' ? f.password : '';
  const errors = [];
  if (!name || !email || !mobile || !password) errors.push('All fields are required.');
  if (mobile && !/^\d{10}$/.test(mobile)) errors.push('Mobile number must be 10 digits.');
  if (password && password.length < 6) errors.push('Password must be at least 6 characters.');
  if (req.db.get('SELECT 1 AS x FROM users WHERE email=? OR mobile=?', email, mobile)) errors.push('Mobile or email already registered.');
  if (errors.length) throw fail(400, errors[0], { errors });

  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  req.session.pending = {
    name, email, mobile,
    password_hash: hashPassword(password),
    class_level: str(f.class_level) || null,
    board: str(f.board) || null,
    otp,
    expires: Date.now() + OTP_VALID_MIN * 60000,
  };
  res.json({ ok: true });
});

// the prototype shows the OTP on screen ("demo SMS") instead of sending it
r.get('/register/pending', (req, res) => {
  const p = req.session.pending;
  if (!p) throw fail(404, 'No registration in progress.');
  res.json({ mobile: p.mobile, email: p.email, otp: p.otp, valid_min: OTP_VALID_MIN });
});

// step 2: check the OTP and create the account
r.post('/register/verify', (req, res) => {
  const p = req.session.pending;
  if (!p) throw fail(404, 'No registration in progress.');
  if (Date.now() > p.expires) {
    delete req.session.pending;
    throw fail(410, 'OTP expired. Please register again.');
  }
  if (str(req.body?.otp) !== p.otp) throw fail(400, 'Invalid OTP. Check the code and try again.');
  const uid = req.db.run(
    "INSERT INTO users (name,email,mobile,password_hash,role,class_level,board,created_at) VALUES (?,?,?,?,'student',?,?,?)",
    p.name, p.email, p.mobile, p.password_hash, p.class_level, p.board, now());
  delete req.session.pending;
  req.session.uid = uid;
  const user = req.db.get('SELECT * FROM users WHERE id=?', uid);
  res.status(201).json({ user: publicUser(user), message: 'Registration successful. Welcome to the portal.' });
});

r.post('/login', (req, res, next) => {
  const ident = str(req.body?.ident).toLowerCase();
  const user = req.db.get('SELECT * FROM users WHERE email=? OR mobile=?', ident, ident);
  if (!user || !checkPassword(req.body?.password ?? '', user.password_hash)) throw fail(401, 'Wrong login credentials.');
  if (!user.active) throw fail(403, 'This account has been deactivated by the administrator.');
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.uid = user.id;
    res.json({ user: publicUser(user) });
  });
});

r.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// where each role lands after logging in
r.get('/home-route', login(), (req, res) => {
  const map = { admin: '/admin/users', teacher: '/teach', student: '/dashboard' };
  res.json({ to: map[req.me.role] });
});

export default r;
