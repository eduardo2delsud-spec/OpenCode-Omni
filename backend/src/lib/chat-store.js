import { getDb } from './database.js';
import { v4 as uuid } from 'uuid';

export function saveSession(id, title, agent, modelId, providerId) {
  const db = getDb();
  db.prepare(`
    INSERT INTO chat_sessions (id, title, agent, model_id, provider_id, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      title = COALESCE(?, title),
      agent = COALESCE(?, agent),
      model_id = COALESCE(?, model_id),
      provider_id = COALESCE(?, provider_id),
      updated_at = datetime('now')
  `).run(id, title || '', agent || 'build', modelId || '', providerId || '', title, agent, modelId, providerId);
}

export function saveMessage(sessionId, message) {
  const db = getDb();
  const partsJson = JSON.stringify(message.parts || []);
  const id = message.info?.id || uuid();
  const role = message.info?.role || 'assistant';
  const createdAt = message.info?.time?.created
    ? new Date(message.info.time.created).toISOString()
    : new Date().toISOString();

  db.prepare(`
    INSERT INTO chat_messages (id, session_id, role, parts_json, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `).run(id, sessionId, role, partsJson, createdAt);

  db.prepare(`UPDATE chat_sessions SET updated_at = datetime('now') WHERE id = ?`).run(sessionId);
}

export function getLocalSessions() {
  const db = getDb();
  return db.prepare(`
    SELECT id, title, agent, model_id, provider_id, created_at, updated_at
    FROM chat_sessions
    ORDER BY updated_at DESC
  `).all().map(r => ({
    id: r.id,
    title: r.title,
    agent: r.agent,
    model: { id: r.model_id, providerID: r.provider_id },
    time: { created: new Date(r.created_at).getTime(), updated: new Date(r.updated_at).getTime() },
  }));
}

export function getLocalMessages(sessionId, limit = 50) {
  const db = getDb();
  const rows = db.prepare(`
    SELECT id, role, parts_json, created_at
    FROM chat_messages
    WHERE session_id = ?
    ORDER BY created_at ASC
    LIMIT ?
  `).all(sessionId, limit);

  return rows.map(r => ({
    info: {
      id: r.id,
      role: r.role,
      createdAt: r.created_at,
    },
    parts: JSON.parse(r.parts_json),
  }));
}

export function deleteLocalSession(sessionId) {
  const db = getDb();
  db.prepare(`DELETE FROM chat_messages WHERE session_id = ?`).run(sessionId);
  db.prepare(`DELETE FROM chat_sessions WHERE id = ?`).run(sessionId);
}

export function getLocalSession(sessionId) {
  const db = getDb();
  const r = db.prepare(`
    SELECT id, title, agent, model_id, provider_id, created_at, updated_at
    FROM chat_sessions
    WHERE id = ?
  `).get(sessionId);
  if (!r) return null;
  return {
    id: r.id,
    title: r.title,
    agent: r.agent,
    model: { id: r.model_id, providerID: r.provider_id },
    time: { created: new Date(r.created_at).getTime(), updated: new Date(r.updated_at).getTime() },
  };
}
