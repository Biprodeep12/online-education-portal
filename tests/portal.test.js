// API test cases for the Online Education Portal. Each test is named after its ID in the test plan.
// They run in order on one fresh database (later cases rely on the sample data, not on each other,
// except where a comment says so).   npm test
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Client, localInput, startApp } from './helpers.js';
import { fmt } from '../server/db.js';

let ctx;
const results = {};
const fresh = () => new Client(ctx.base);
const as = async (email, pw) => {
  const c = fresh();
  await c.login(email, pw);
  return c;
};
const riya = () => as('riya@oep.test', 'riya123');
const arjun = () => as('arjun@oep.test', 'arjun123');
const rahul = () => as('rahul@oep.test', 'teach123');
const admin = () => as('admin@oep.test', 'admin123');

// wraps test() so the result of every case is recorded for the test plan sheet
function tc(id, name, fn) {
  test(`${id} ${name}`, async () => {
    try {
      await fn();
      results[id] = 'Pass';
    } catch (e) {
      results[id] = 'Fail';
      throw e;
    }
  });
}

before(async () => { ctx = await startApp(); });
after(async () => {
  if (process.env.OEP_RESULTS) {
    fs.writeFileSync(process.env.OEP_RESULTS, JSON.stringify({ run_at: fmt(new Date(), false), results }, null, 1));
  }
  await ctx.close();
});

// ---------------- FR-1 register and log in
tc('TC01', 'register a student with OTP', async () => {
  const c = fresh();
  let r = await c.post('/api/register', { role: 'student', name: 'Test Student', email: 'ts@oep.test', mobile: '9111111111', password: 'secret1', class_level: '10', board: 'CBSE' });
  assert.equal(r.status, 200);
  const { otp } = (await c.get('/api/register/pending')).body;
  assert.match(otp, /^\d{6}$/);
  r = await c.post('/api/register/verify', { otp });
  assert.equal(r.status, 201);
  assert.match(r.body.message, /Registration successful/);
  assert.ok(ctx.db.get("SELECT id FROM users WHERE email='ts@oep.test'"));
});

tc('TC02', 'duplicate mobile is rejected', async () => {
  const r = await fresh().post('/api/register', { role: 'student', name: 'Dup', email: 'dup@oep.test', mobile: '9000000004', password: 'secret1' });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /already registered/);
});

tc('TC03', 'wrong OTP is rejected', async () => {
  const c = fresh();
  await c.post('/api/register', { role: 'student', name: 'W', email: 'w@oep.test', mobile: '9222222222', password: 'secret1' });
  const r = await c.post('/api/register/verify', { otp: '000000x' });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Invalid OTP/);
});

tc('TC04', 'expired OTP is rejected', async () => {
  const c = fresh();
  await c.post('/api/register', { role: 'student', name: 'E', email: 'e@oep.test', mobile: '9333333333', password: 'secret1' });
  const { otp } = (await c.get('/api/register/pending')).body;
  // move the expiry time of this session's OTP into the past
  const sid = Object.keys(ctx.store.sessions).find((k) => JSON.parse(ctx.store.sessions[k]).pending?.email === 'e@oep.test');
  const s = JSON.parse(ctx.store.sessions[sid]);
  s.pending.expires = Date.now() - 60000;
  ctx.store.sessions[sid] = JSON.stringify(s);
  const r = await c.post('/api/register/verify', { otp });
  assert.equal(r.status, 410);
  assert.match(r.body.error, /OTP expired/);
});

tc('TC05', 'login with valid details', async () => {
  const r = await fresh().post('/api/login', { ident: 'riya@oep.test', password: 'riya123' });
  assert.equal(r.status, 200);
  assert.equal(r.body.user.name, 'Riya Das');
});

tc('TC06', 'login with wrong password', async () => {
  const r = await fresh().post('/api/login', { ident: 'riya@oep.test', password: 'bad' });
  assert.equal(r.status, 401);
  assert.match(r.body.error, /Wrong login credentials/);
});

tc('TC07', 'student cannot open admin pages', async () => {
  const c = await riya();
  assert.equal((await c.get('/api/admin/users')).status, 403);
});

tc('TC08', 'parent registration links the child', async () => {
  const c = fresh();
  await c.post('/api/register', { role: 'parent', name: 'Parent P', email: 'pp@oep.test', mobile: '9444444444', password: 'secret1', child_email: 'arjun@oep.test' });
  const { otp } = (await c.get('/api/register/pending')).body;
  await c.post('/api/register/verify', { otp });
  assert.equal(ctx.db.get("SELECT child_id FROM users WHERE email='pp@oep.test'").child_id, 5);
});

// ---------------- FR-2 browse and enrol
tc('TC09', 'search by keyword and class', async () => {
  const titles = (await fresh().get('/api/courses?q=physics&class=10')).body.courses.map((c) => c.title);
  assert.ok(titles.includes('Class 10 Physics'));
  assert.ok(!titles.includes('Class 12 Physics'));
});

tc('TC10', 'search with no result', async () => {
  assert.equal((await fresh().get('/api/courses?q=astrology')).body.courses.length, 0);
});

tc('TC11', 'enrol in a free course', async () => {
  ctx.db.run('UPDATE courses SET fee=0 WHERE id=4');
  const c = await arjun();
  const r = await c.post('/api/courses/4/enrol');
  assert.equal(r.status, 201);
  assert.match(r.body.message, /Enrolled in Class 9 Mathematics/);
});

tc('TC12', 'enrolling twice is blocked', async () => {
  const r = await (await riya()).post('/api/courses/1/enrol');
  assert.equal(r.status, 409);
  assert.match(r.body.error, /Already enrolled/);
});

tc('TC13', 'paid course goes to checkout', async () => {
  const r = await (await riya()).post('/api/courses/3/enrol');
  assert.equal(r.body.checkout, true);
  assert.ok(!ctx.db.get('SELECT 1 AS x FROM enrolments WHERE student_id=4 AND course_id=3'));
});

// ---------------- FR-3 learning content
tc('TC14', 'view a lesson and mark it complete', async () => {
  const c = await riya();
  assert.match((await c.get('/api/lessons/3')).body.lesson.topic, /quadratic/i);
  await c.post('/api/lessons/3/complete');
  assert.ok(ctx.db.get('SELECT 1 AS x FROM lesson_progress WHERE student_id=4 AND lesson_id=3'));
});

tc('TC15', 'lesson blocked when not enrolled', async () => {
  const r = await (await arjun()).get('/api/lessons/5');
  assert.equal(r.status, 403);
  assert.match(r.body.error, /not enrolled/);
});

tc('TC16', 'teacher upload with wrong format', async () => {
  const fd = new FormData();
  fd.append('course_id', '1');
  fd.append('chapter', 'Ch');
  fd.append('topic', 'T');
  fd.append('notes', new Blob(['x']), 'notes.exe');
  const r = await (await rahul()).call('POST', '/api/teach/content', fd);
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Unsupported file format/);
});

tc('TC17', 'teacher uploads PDF notes', async () => {
  const fd = new FormData();
  fd.append('course_id', '1');
  fd.append('chapter', 'Statistics');
  fd.append('topic', 'Mean of grouped data');
  fd.append('notes', new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), 'mean.pdf');
  const r = await (await rahul()).call('POST', '/api/teach/content', fd);
  assert.equal(r.status, 201);
  assert.match(r.body.message, /Lesson published/);
});

// ---------------- FR-4 live classes
tc('TC18', 'schedule a class', async () => {
  const r = await (await rahul()).post('/api/teach/classes', { course_id: 1, topic: 'Statistics', starts_at: localInput(5 * 24 * 60), duration_min: 45 });
  assert.equal(r.status, 201);
  assert.match(r.body.message, /Class scheduled/);
});

tc('TC19', 'schedule clash is rejected', async () => {
  const when = ctx.db.get('SELECT starts_at FROM live_classes WHERE id=2').starts_at.replace(' ', 'T');
  const r = await (await rahul()).post('/api/teach/classes', { course_id: 1, topic: 'Clash', starts_at: when, duration_min: 30 });
  assert.equal(r.status, 409);
  assert.match(r.body.error, /Schedule clash/);
});

tc('TC20', 'class in the past is rejected', async () => {
  const r = await (await rahul()).post('/api/teach/classes', { course_id: 1, topic: 'Old', starts_at: localInput(-24 * 60) });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /cannot be in the past/);
});

tc('TC21', 'joining a live class marks attendance', async () => {
  const r = await (await arjun()).post('/api/classes/1/join');
  assert.equal(r.status, 200);
  assert.match(r.body.message, /attendance has been marked/);
  assert.ok(ctx.db.get('SELECT 1 AS x FROM attendance WHERE class_id=1 AND student_id=5'));
});

tc('TC22', 'class not in session cannot be joined', async () => {
  const r = await (await riya()).post('/api/classes/2/join');
  assert.equal(r.status, 409);
  assert.match(r.body.error, /not in session/);
});

// ---------------- FR-5 tests
tc('TC23', 'teacher creates a test', async () => {
  const r = await (await rahul()).post('/api/teach/tests', {
    course_id: 1, title: 'Quick Check', duration_min: 5,
    questions: [{ text: '2 + 2 =', a: '3', b: '4', c: '5', d: '6', ans: 'b', marks: 1, topic: 'Arithmetic' }],
  });
  assert.equal(r.status, 201);
  assert.match(r.body.message, /created with 1 question/);
});

tc('TC24', 'incomplete test is rejected', async () => {
  const r = await (await rahul()).post('/api/teach/tests', { course_id: 1, title: '', duration_min: 5, questions: [] });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Incomplete test details/);
});

tc('TC25', 'attempt a test and see the evaluation', async () => {
  const c = await riya();
  assert.equal((await c.post('/api/tests/2/start')).status, 200);
  const sub = await c.post('/api/tests/2/submit', { answers: { 5: 'b', 6: 'a' } });
  assert.equal(`${sub.body.score} / ${sub.body.total}`, '2 / 4');
  const res = await c.get(`/api/results/${sub.body.attempt_id}`);
  assert.ok(res.body.questions.every((q) => 'solution' in q));
});

tc('TC26', 'second attempt is blocked', async () => {
  const r = await (await arjun()).post('/api/tests/1/start');
  assert.equal(r.status, 409);
  assert.match(r.body.error, /Test already attempted/);
});

tc('TC27', 'late submission is closed automatically', async () => {
  const c = await riya();
  await c.post('/api/tests/3/start');
  ctx.db.run('UPDATE attempts SET started_at=? WHERE test_id=3 AND student_id=4', fmt(new Date(Date.now() - 20 * 60000)));
  const r = await c.post('/api/tests/3/submit', { answers: { 7: 'a' } });
  assert.equal(r.body.late, true);
  assert.match(r.body.message, /closed automatically/);
});

// ---------------- FR-6 doubts
tc('TC28', 'doubt is assigned to the subject teacher', async () => {
  const fd = new FormData();
  fd.append('course_id', '1');
  fd.append('topic', 'Trigonometry');
  fd.append('text', 'What is cosec?');
  const r = await (await riya()).call('POST', '/api/doubts', fd);
  assert.equal(r.status, 201);
  assert.match(r.body.message, /assigned to your subject teacher/);
  assert.equal(ctx.db.get("SELECT teacher_id FROM doubts WHERE text='What is cosec?'").teacher_id, 3);
});

tc('TC29', 'empty doubt is rejected', async () => {
  const fd = new FormData();
  fd.append('course_id', '1');
  fd.append('topic', '');
  fd.append('text', '');
  const r = await (await riya()).call('POST', '/api/doubts', fd);
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Please choose a course/);
});

tc('TC30', 'teacher answers a doubt', async () => {
  const c = await as('ananya@oep.test', 'teach123');
  const r = await c.post('/api/teach/doubts/2/answer', { answer: 'Take u as negative (sign convention).' });
  assert.match(r.body.message, /Answer sent/);
  assert.equal(ctx.db.get('SELECT status FROM doubts WHERE id=2').status, 'Answered');
});

// ---------------- FR-7 progress
tc('TC31', 'student report shows the weak topic', async () => {
  const { data } = (await (await riya()).get('/api/progress')).body;
  const maths = data.find((d) => d.course.id === 1);
  assert.ok(maths.weak.includes('Quadratic Equations'));
});

tc('TC32', 'parent sees only their own child', async () => {
  const c = await as('sudipta@oep.test', 'parent123');
  assert.equal((await c.get('/api/progress/4')).body.student.name, 'Riya Das');
  assert.equal((await c.get('/api/progress/5')).status, 403);
});

tc('TC33', 'teacher batch report', async () => {
  const names = (await (await rahul()).get('/api/teach/report?course_id=1')).body.rows.map((r) => r.student.name);
  assert.ok(names.includes('Riya Das'));
  assert.ok(names.includes('Arjun Paul'));
});

// ---------------- FR-8 payment
async function pay(c, cid, outcome) {
  const { order } = (await c.post(`/api/checkout/${cid}`)).body;
  const g = (await c.post(`/api/gateway/${order}`, { outcome })).body;
  return c.post('/api/payment/callback', g);
}

tc('TC34', 'successful payment enrols and gives an invoice', async () => {
  const c = await riya();
  const r = await pay(c, 3, 'success');
  assert.equal(r.body.status, 'Success');
  const inv = (await c.get(`/api/invoices/${r.body.payment_id}`)).body.invoice;
  assert.equal(inv.amount, 2359); // 1999 + 18% GST (360)
  assert.ok(ctx.db.get('SELECT 1 AS x FROM enrolments WHERE student_id=4 AND course_id=3'));
});

tc('TC35', 'failed payment does not enrol', async () => {
  const r = await pay(await arjun(), 2, 'fail');
  assert.match(r.body.message, /Payment failed/);
  assert.ok(!ctx.db.get('SELECT 1 AS x FROM enrolments WHERE student_id=5 AND course_id=2'));
});

tc('TC36', 'duplicate payment is blocked', async () => {
  const r = await (await riya()).get('/api/checkout/2');
  assert.equal(r.status, 409);
  assert.match(r.body.error, /Duplicate payment blocked/);
});

tc('TC37', 'a replayed gateway callback is ignored', async () => {
  const c = await as('sudipta@oep.test', 'parent123');
  const r = await c.post('/api/payment/callback', { order: 'OEP-SEED-0001', status: 'success', ref: 'X' });
  assert.equal(r.status, 409);
  assert.match(r.body.error, /already been processed/);
});

// ---------------- FR-9 admin
tc('TC38', 'admin adds a teacher', async () => {
  const r = await (await admin()).post('/api/admin/users', { name: 'Mou Roy', email: 'mou@oep.test', mobile: '9555555555', role: 'teacher', subject: 'Chemistry' });
  assert.equal(r.status, 201);
  assert.match(r.body.message, /User Mou Roy added/);
});

tc('TC39', 'admin cannot add a duplicate user', async () => {
  const r = await (await admin()).post('/api/admin/users', { name: 'X', email: 'riya@oep.test', mobile: '9666666666', role: 'student' });
  assert.equal(r.status, 409);
  assert.match(r.body.error, /Duplicate record/);
});

tc('TC40', 'deactivated user cannot log in', async () => {
  const a = await admin();
  const id = (await a.post('/api/admin/users', { name: 'Gone', email: 'gone@oep.test', mobile: '9777777777', role: 'student', password: 'gone123' })).body.id;
  await a.post(`/api/admin/users/${id}/status`, { active: false });
  const r = await fresh().post('/api/login', { ident: 'gone@oep.test', password: 'gone123' });
  assert.equal(r.status, 403);
});

tc('TC41', 'admin adds a course and sees it in the reports', async () => {
  const a = await admin();
  const r = await a.post('/api/admin/courses', { title: 'Class 11 Chemistry', subject: 'Chemistry', class_level: '11', board: 'CBSE', fee: '1799', batch: 'C11-A' });
  assert.match(r.body.message, /Course added/);
  const rep = (await a.get('/api/admin/reports')).body;
  assert.ok(rep.by_role.length > 0);
  assert.ok(rep.by_course.some((c) => c.title === 'Class 11 Chemistry'));
});

tc('TC42', 'course with a negative fee is rejected', async () => {
  const r = await (await admin()).post('/api/admin/courses', { title: 'Bad', subject: 'X', class_level: '9', board: 'CBSE', fee: '-5' });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Invalid record/);
});
