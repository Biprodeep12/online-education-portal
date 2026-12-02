// Starts the portal on one port.
//   npm run dev  -> API + React with Vite in middleware mode (changes show up straight away)
//   npm start    -> API + the built React files from dist/ (run npm run build first)
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 5101;
const dev = process.argv.includes('--dev');

const { app, db } = createApp();

if (dev) {
  const { createServer } = await import('vite');
  const vite = await createServer({ root: ROOT, server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  const dist = path.join(ROOT, 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    console.error('dist/ not found. Run "npm run build" first, or use "npm run dev".');
    process.exit(1);
  }
  app.use(express.static(dist));
  // React Router handles the page paths, so every other GET gets index.html
  app.get(/^(?!\/api\/|\/files\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Online Education Portal running at http://127.0.0.1:${PORT}  (${dev ? 'dev' : 'production build'}, database ${db.file})`);
});
