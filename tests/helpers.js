// Starts the portal on a free port with a throwaway database, and gives a tiny HTTP client with cookies.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

export async function startApp() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oep-test-'));
  const { app, db, store } = createApp({ dbFile: path.join(tmp, 'test.db'), uploadDir: path.join(tmp, 'uploads'), reset: true });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const close = () => new Promise((resolve) => {
    server.close(() => {
      db.close();
      fs.rmSync(tmp, { recursive: true, force: true });
      resolve();
    });
  });
  return { base, db, store, close };
}

export class Client {
  constructor(base) {
    this.base = base;
    this.cookie = '';
  }

  async call(method, url, body) {
    const headers = { cookie: this.cookie };
    let payload;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(this.base + url, { method, headers, body: payload, redirect: 'manual' });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body: json, text };
  }

  get(url) { return this.call('GET', url); }
  post(url, body = {}) { return this.call('POST', url, body); }
  put(url, body = {}) { return this.call('PUT', url, body); }

  async login(ident, password) {
    const r = await this.post('/api/login', { ident, password });
    if (r.status !== 200) throw new Error(`login failed for ${ident}: ${r.status}`);
    return r;
  }
}

// a local "YYYY-MM-DDTHH:MM" string, minutes away from now
export function localInput(minutesFromNow) {
  const d = new Date(Date.now() + minutesFromNow * 60000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
