// SQLite database for the Online Education Portal.
// Uses Node's built-in node:sqlite module, so there is nothing native to compile.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_DB = path.join(ROOT, 'data', 'oep.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  mobile TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student','parent','teacher','admin')),
  class_level TEXT,
  board TEXT,
  subject TEXT,
  child_id INTEGER REFERENCES users(id),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  class_level TEXT NOT NULL,
  board TEXT NOT NULL,
  description TEXT,
  fee INTEGER NOT NULL DEFAULT 0,
  teacher_id INTEGER REFERENCES users(id),
  batch TEXT,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS enrolments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES users(id),
  course_id INTEGER NOT NULL REFERENCES courses(id),
  enrolled_on TEXT NOT NULL,
  UNIQUE (student_id, course_id)
);
CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id),
  chapter TEXT NOT NULL,
  topic TEXT NOT NULL,
  video_file TEXT,
  notes_file TEXT,
  notes_text TEXT,
  position INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS lesson_progress (
  student_id INTEGER NOT NULL REFERENCES users(id),
  lesson_id INTEGER NOT NULL REFERENCES lessons(id),
  completed_on TEXT NOT NULL,
  PRIMARY KEY (student_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS live_classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id),
  topic TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 60,
  room TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attendance (
  class_id INTEGER NOT NULL REFERENCES live_classes(id),
  student_id INTEGER NOT NULL REFERENCES users(id),
  joined_at TEXT NOT NULL,
  PRIMARY KEY (class_id, student_id)
);
CREATE TABLE IF NOT EXISTS tests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id),
  title TEXT NOT NULL,
  duration_min INTEGER NOT NULL,
  is_open INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER NOT NULL REFERENCES tests(id),
  text TEXT NOT NULL,
  opt_a TEXT NOT NULL, opt_b TEXT NOT NULL, opt_c TEXT NOT NULL, opt_d TEXT NOT NULL,
  answer TEXT NOT NULL CHECK (answer IN ('a','b','c','d')),
  marks INTEGER NOT NULL DEFAULT 1,
  topic TEXT NOT NULL,
  solution TEXT
);
CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER NOT NULL REFERENCES tests(id),
  student_id INTEGER NOT NULL REFERENCES users(id),
  started_at TEXT NOT NULL,
  submitted_at TEXT,
  score INTEGER,
  total INTEGER,
  answers TEXT,
  UNIQUE (test_id, student_id)
);
CREATE TABLE IF NOT EXISTS doubts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES users(id),
  course_id INTEGER NOT NULL REFERENCES courses(id),
  topic TEXT NOT NULL,
  text TEXT NOT NULL,
  image_file TEXT,
  teacher_id INTEGER REFERENCES users(id),
  answer TEXT,
  status TEXT NOT NULL DEFAULT 'Assigned',
  asked_at TEXT NOT NULL,
  answered_at TEXT
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  student_id INTEGER NOT NULL REFERENCES users(id),
  payer_id INTEGER NOT NULL REFERENCES users(id),
  course_id INTEGER NOT NULL REFERENCES courses(id),
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  gateway_ref TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);
`;

// ---------------------------------------------------------------- dates (local time, as text)
const pad = (n) => String(n).padStart(2, '0');
export function fmt(d, withSeconds = true) {
  const s = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return withSeconds ? `${s}:${pad(d.getSeconds())}` : s;
}
export const now = () => fmt(new Date());

// "2026-12-04 17:00", "2026-12-04T17:00" or with seconds -> Date (local)
export function parseDt(s) {
  if (!s || typeof s !== 'string') return null;
  const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  return Number.isNaN(d.getTime()) ? null : d;
}

// ---------------------------------------------------------------- passwords (scrypt from node:crypto)
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(pw, salt, 32).toString('hex');
  return `scrypt$${salt}$${key}`;
}
export function checkPassword(pw, stored) {
  const [kind, salt, key] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !salt || !key) return false;
  const got = crypto.scryptSync(String(pw), salt, 32);
  const want = Buffer.from(key, 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// ---------------------------------------------------------------- open + small query helpers
export function openDb(file = process.env.OEP_DB || DEFAULT_DB, { reset = false } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (reset && fs.existsSync(file)) fs.rmSync(file);
  const fresh = !fs.existsSync(file);
  const con = new DatabaseSync(file);
  con.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  con.exec(SCHEMA);
  if (fresh) seed(con);
  return wrap(con, file);
}

function wrap(con, file) {
  return {
    con,
    file,
    all: (sql, ...args) => con.prepare(sql).all(...args),
    get: (sql, ...args) => con.prepare(sql).get(...args),
    run: (sql, ...args) => {
      const r = con.prepare(sql).run(...args);
      return Number(r.lastInsertRowid);
    },
    tx(fn) {
      con.exec('BEGIN');
      try {
        const out = fn();
        con.exec('COMMIT');
        return out;
      } catch (e) {
        con.exec('ROLLBACK');
        throw e;
      }
    },
    close: () => con.close(),
  };
}

// ---------------------------------------------------------------- sample data
export function seed(con) {
  const t = now();
  const ins = (sql, ...rows) => {
    const st = con.prepare(sql);
    for (const r of rows) st.run(...r);
  };
  con.exec('BEGIN');
  ins('INSERT INTO users (name,email,mobile,password_hash,role,class_level,board,subject,child_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    ['Portal Admin', 'admin@oep.test', '9000000001', hashPassword('admin123'), 'admin', null, null, null, null, t],
    ['Ananya Sen', 'ananya@oep.test', '9000000002', hashPassword('teach123'), 'teacher', null, null, 'Physics', null, t],
    ['Rahul Mitra', 'rahul@oep.test', '9000000003', hashPassword('teach123'), 'teacher', null, null, 'Mathematics', null, t],
    ['Riya Das', 'riya@oep.test', '9000000004', hashPassword('riya123'), 'student', '10', 'CBSE', null, null, t],
    ['Arjun Paul', 'arjun@oep.test', '9000000005', hashPassword('arjun123'), 'student', '10', 'CBSE', null, null, t],
    ['Sudipta Das', 'sudipta@oep.test', '9000000006', hashPassword('parent123'), 'parent', null, null, null, 4, t]);

  ins('INSERT INTO courses (title,subject,class_level,board,description,fee,teacher_id,batch) VALUES (?,?,?,?,?,?,?,?)',
    ['Class 10 Mathematics', 'Mathematics', '10', 'CBSE',
      'Full CBSE Class 10 maths: real numbers, polynomials, quadratic equations and trigonometry.', 0, 3, 'M10-A'],
    ['Class 10 Physics', 'Physics', '10', 'CBSE',
      'Light, electricity and magnetic effects of current with solved board questions.', 1499, 2, 'P10-A'],
    ['Class 12 Physics', 'Physics', '12', 'WBCHSE',
      'Electrostatics, current electricity and optics for the WBCHSE board exam.', 1999, 2, 'P12-A'],
    ['Class 9 Mathematics', 'Mathematics', '9', 'ICSE',
      'Number systems, algebraic identities and coordinate geometry for ICSE Class 9.', 999, 3, 'M9-A']);

  ins('INSERT INTO lessons (course_id,chapter,topic,notes_text,position) VALUES (?,?,?,?,?)',
    [1, 'Real Numbers', "Euclid's division lemma",
      "Euclid's division lemma: for positive integers a and b there exist unique q and r with a = bq + r, 0 <= r < b.\n" +
      'Use it repeatedly to find the HCF: divide the larger number by the smaller, then the divisor by the remainder, until the remainder is 0.', 1],
    [1, 'Polynomials', 'Zeroes of a quadratic polynomial',
      'For ax^2 + bx + c, sum of zeroes = -b/a and product of zeroes = c/a.\nA quadratic has at most two zeroes; the graph is a parabola.', 2],
    [1, 'Quadratic Equations', 'Solving by the quadratic formula',
      'x = (-b +/- sqrt(b^2 - 4ac)) / 2a.\nThe discriminant D = b^2 - 4ac decides the nature of roots: D > 0 two real roots, D = 0 equal roots, D < 0 no real roots.', 3],
    [1, 'Trigonometry', 'Trigonometric ratios',
      'sin A = opposite/hypotenuse, cos A = adjacent/hypotenuse, tan A = sin A / cos A.\nsin^2 A + cos^2 A = 1.', 4],
    [2, 'Light', 'Reflection by spherical mirrors',
      'Mirror formula: 1/v + 1/u = 1/f. Magnification m = -v/u.\nFocal length f = R/2.', 1],
    [2, 'Electricity', "Ohm's law",
      'V = IR. Resistance in series adds: R = R1 + R2. In parallel: 1/R = 1/R1 + 1/R2.', 2],
    [2, 'Magnetic Effects', 'Field around a current-carrying wire',
      'Right-hand thumb rule gives the direction of the magnetic field around a straight conductor.', 3],
    [3, 'Electrostatics', "Coulomb's law",
      'F = k q1 q2 / r^2 with k = 9 x 10^9 N m^2 C^-2.', 1]);

  ins('INSERT INTO enrolments (student_id,course_id,enrolled_on) VALUES (?,?,?)', [4, 1, t], [4, 2, t], [5, 1, t]);
  con.prepare("INSERT INTO payments (order_no,student_id,payer_id,course_id,amount,status,gateway_ref,created_at,paid_at) VALUES ('OEP-SEED-0001',4,6,2,1769,'Success','PG-778812',?,?)").run(t, t);
  ins('INSERT INTO lesson_progress VALUES (?,?,?)', [4, 1, t], [4, 2, t], [4, 5, t], [5, 1, t]);

  // class times are set around "now" so that one class is always live when the demo starts
  const base = new Date();
  base.setSeconds(0, 0);
  const at = (mins) => fmt(new Date(base.getTime() + mins * 60000), false);
  const classes = [
    [1, 'Quadratic equations: doubt clearing', at(-5), 60],
    [1, 'Trigonometry: heights and distances', at(26 * 60), 60],
    [2, "Ohm's law numericals", at(48 * 60), 45],
    [1, 'Polynomials revision', at(-48 * 60), 60],
  ];
  classes.forEach((c, i) => {
    con.prepare('INSERT INTO live_classes (course_id,topic,starts_at,duration_min,room) VALUES (?,?,?,?,?)')
      .run(...c, `https://meet.jit.si/OEP-class-${1001 + i}`);
  });
  ins('INSERT INTO attendance VALUES (?,?,?)', [4, 4, t], [4, 5, t]);

  ins('INSERT INTO tests (course_id,title,duration_min,created_at) VALUES (?,?,?,?)',
    [1, 'Unit Test 1: Algebra', 10, t], [1, 'Unit Test 2: Trigonometry', 5, t], [2, 'Light and Electricity Quiz', 10, t]);
  ins('INSERT INTO questions (test_id,text,opt_a,opt_b,opt_c,opt_d,answer,marks,topic,solution) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [1, 'HCF of 96 and 404 is', '4', '8', '12', '16', 'a', 2, 'Real Numbers', '404 = 96 x 4 + 20, 96 = 20 x 4 + 16, 20 = 16 x 1 + 4, 16 = 4 x 4. HCF = 4.'],
    [1, 'Sum of zeroes of x^2 - 5x + 6 is', '-5', '5', '6', '-6', 'b', 2, 'Polynomials', 'Sum = -b/a = 5.'],
    [1, 'Discriminant of 2x^2 - 4x + 3 is', '-8', '8', '16', '-16', 'a', 2, 'Quadratic Equations', 'D = 16 - 24 = -8, so no real roots.'],
    [1, 'Roots of x^2 - 9 = 0 are', '3, 3', '-3, -3', '3, -3', '9, -9', 'c', 2, 'Quadratic Equations', 'x^2 = 9 so x = 3 or -3.'],
    [2, 'sin^2 A + cos^2 A equals', '0', '1', '2', 'tan A', 'b', 2, 'Trigonometry', 'Basic identity.'],
    [2, 'tan 45 degrees is', '0', '1/2', '1', 'not defined', 'c', 2, 'Trigonometry', 'sin 45 = cos 45, so tan 45 = 1.'],
    [3, 'A concave mirror has R = 20 cm. Its focal length is', '10 cm', '20 cm', '40 cm', '5 cm', 'a', 2, 'Light', 'f = R/2 = 10 cm.'],
    [3, 'Two 6 ohm resistors in parallel give', '12 ohm', '6 ohm', '3 ohm', '2 ohm', 'c', 2, 'Electricity', '1/R = 1/6 + 1/6, R = 3 ohm.'],
    [3, 'V = 12 V, R = 4 ohm. Current is', '3 A', '48 A', '0.33 A', '8 A', 'a', 2, 'Electricity', 'I = V/R = 3 A.']);
  // Riya wrote test 1: right on Q1 and Q2, wrong on both quadratic questions
  ins('INSERT INTO attempts (test_id,student_id,started_at,submitted_at,score,total,answers) VALUES (?,?,?,?,?,?,?)',
    [1, 4, t, t, 4, 8, JSON.stringify({ 1: 'a', 2: 'b', 3: 'b', 4: 'a' })],
    [1, 5, t, t, 8, 8, JSON.stringify({ 1: 'a', 2: 'b', 3: 'a', 4: 'c' })]);

  con.prepare("INSERT INTO doubts (student_id,course_id,topic,text,teacher_id,answer,status,asked_at,answered_at) VALUES (4,1,'Quadratic Equations','Why do we take both + and - in the quadratic formula?',3,'A square root has two values. sqrt(D) and -sqrt(D) both square to D, so both give a root.','Answered',?,?)").run(t, t);
  con.prepare("INSERT INTO doubts (student_id,course_id,topic,text,teacher_id,status,asked_at) VALUES (4,2,'Light','How do I decide the sign of u for a concave mirror?',2,'Assigned',?)").run(t);
  con.exec('COMMIT');
}
