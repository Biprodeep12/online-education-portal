// Builds the Express app: JSON API under /api, uploaded files under /files.
// The React front end is attached by index.js (Vite in dev, the built dist/ folder otherwise).
import path from 'node:path';
import express from 'express';
import session from 'express-session';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { HttpError, loadUser, login } from './lib.js';
import { makeUpload } from './uploads.js';
import auth from './routes/auth.js';
import courses from './routes/courses.js';
import learning from './routes/learning.js';
import tests from './routes/tests.js';
import doubtRoutes from './routes/doubts.js';
import payments from './routes/payments.js';
import teacherRoutes from './routes/teacher.js';
import admin from './routes/admin.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function createApp({ dbFile, uploadDir, reset = false } = {}) {
  const db = openDb(dbFile, { reset });
  const filesDir = uploadDir || process.env.OEP_UPLOADS || path.join(ROOT, 'data', 'uploads');
  const upload = makeUpload(filesDir);
  const store = new session.MemoryStore();

  const app = express();
  app.disable('x-powered-by');
  // behind Render's HTTPS proxy: trust it so secure cookies work
  const onHost = process.env.NODE_ENV === 'production';
  if (onHost) app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(session({
    name: 'oep.sid',
    secret: process.env.OEP_SECRET || 'oep-dev-secret-change-me',
    store,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: onHost },
  }));
  app.use((req, _res, next) => {
    req.db = db;
    next();
  });
  app.use(loadUser);

  const api = express.Router();
  api.use(auth, courses, learning, tests, doubtRoutes(upload), payments, teacherRoutes(upload), admin);
  api.use((_req, _res, next) => next(new HttpError(404, 'That page or record does not exist.')));
  // every API error comes back as { error: "..." } with the right status code
  api.use((err, _req, res, _next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File too large. The limit is 50 MB.' });
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Bad request.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });
  app.use('/api', api);

  // uploaded videos, PDFs and photos are only for logged-in users
  app.get('/files/:name', login(), (req, res, next) => {
    res.sendFile(path.basename(req.params.name), { root: filesDir }, (err) => err && next(new HttpError(404, 'File not found.')));
  });

  return { app, db, store, filesDir };
}
