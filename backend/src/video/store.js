import { getDb } from '../lib/database.js';
import { v4 as uuid } from 'uuid';

export function getDbVideo() {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS render_jobs (
      id TEXT PRIMARY KEY,
      title TEXT,
      composition TEXT NOT NULL,
      input_props TEXT NOT NULL DEFAULT '{}',
      status TEXT DEFAULT 'pending',
      output_path TEXT,
      error TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT
    )
  `);
  return db;
}

export function createJob(composition, inputProps, title) {
  const db = getDbVideo();
  const id = uuid();
  db.prepare(`
    INSERT INTO render_jobs (id, title, composition, input_props, status)
    VALUES (?, ?, ?, ?, 'pending')
  `).run(id, title || '', composition, JSON.stringify(inputProps));
  return id;
}

export function getJob(jobId) {
  const db = getDbVideo();
  return db.prepare(`SELECT * FROM render_jobs WHERE id = ?`).get(jobId);
}

export function listJobs(limit = 20) {
  const db = getDbVideo();
  return db.prepare(`SELECT * FROM render_jobs ORDER BY created_at DESC LIMIT ?`).all(limit);
}

export function updateJob(jobId, updates) {
  const db = getDbVideo();
  const sets = [];
  const vals = [];
  for (const [k, v] of Object.entries(updates)) {
    sets.push(`${k} = ?`);
    vals.push(v);
  }
  if (sets.length === 0) return;
  vals.push(jobId);
  db.prepare(`UPDATE render_jobs SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
}

export function deleteJob(jobId) {
  const db = getDbVideo();
  db.prepare(`DELETE FROM render_jobs WHERE id = ?`).run(jobId);
}
