// Unit tests for the small helper functions (no server needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPassword, fmt, hashPassword, parseDt } from '../server/db.js';
import { classState } from '../server/lib.js';
import { extOf } from '../server/uploads.js';

test('U1 password hash checks the right password only', () => {
  const h = hashPassword('riya123');
  assert.ok(h.startsWith('scrypt$'));
  assert.equal(checkPassword('riya123', h), true);
  assert.equal(checkPassword('riya124', h), false);
  assert.equal(checkPassword('riya123', 'garbage'), false);
});

test('U2 date text is read back as the same local time', () => {
  const d = new Date(2026, 11, 4, 17, 5, 0);
  assert.equal(fmt(d), '2026-12-04 17:05:00');
  assert.equal(parseDt('2026-12-04T17:05').getTime(), d.getTime());
  assert.equal(parseDt('04/12/2026'), null);
});

test('U3 class state: upcoming, live from 10 minutes before, over after the end', () => {
  const c = { starts_at: '2026-12-04 17:00', duration_min: 60 };
  assert.equal(classState(c, new Date(2026, 11, 4, 16, 49)), 'upcoming');
  assert.equal(classState(c, new Date(2026, 11, 4, 16, 50)), 'live');
  assert.equal(classState(c, new Date(2026, 11, 4, 17, 59)), 'live');
  assert.equal(classState(c, new Date(2026, 11, 4, 18, 1)), 'over');
});

test('U4 file extension check ignores case', () => {
  assert.equal(extOf('Notes.PDF'), 'pdf');
  assert.equal(extOf('noext'), '');
});
