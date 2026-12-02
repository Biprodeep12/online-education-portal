// File uploads (lesson videos, PDF notes, doubt photos) with multer, 50 MB limit.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';

export const VIDEO_EXT = ['mp4', 'webm'];
export const NOTES_EXT = ['pdf'];
export const IMAGE_EXT = ['png', 'jpg', 'jpeg'];

const safeName = (n) => path.basename(n).replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80);
export const extOf = (n) => (n.includes('.') ? n.split('.').pop().toLowerCase() : '');

export function makeUpload(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const storage = multer.diskStorage({
    destination: dir,
    filename: (_req, file, cb) => cb(null, `${crypto.randomBytes(6).toString('hex')}_${safeName(file.originalname)}`),
  });
  return multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });
}

// returns [storedName, error]; a file with the wrong extension is deleted again
export function checkFile(file, allowed) {
  if (!file) return [null, null];
  if (!allowed.includes(extOf(file.originalname))) {
    fs.rmSync(file.path, { force: true });
    return [null, `Unsupported file format. Allowed: ${[...allowed].sort().join(', ')}`];
  }
  return [file.filename, null];
}

export function dropFiles(files) {
  for (const list of Object.values(files || {})) for (const f of [].concat(list)) fs.rmSync(f.path, { force: true });
}
