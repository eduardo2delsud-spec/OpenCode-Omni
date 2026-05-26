import { Router } from 'express';
import * as opencode from '../lib/opencode-client.js';
import * as chatStore from '../lib/chat-store.js';

const router = Router();

router.get('/health', async (req, res) => {
  try {
    const data = await opencode.health();
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: 'OpenCode no disponible', detail: err.message });
  }
});

router.post('/session', async (req, res) => {
  try {
    const { title, agent, providerID, modelID } = req.body;
    const session = await opencode.createSession(title, agent, providerID, modelID);
    chatStore.saveSession(session.id, session.title || title, agent || session.agent, modelID || session.model?.id, providerID || session.model?.providerID);
    res.status(201).json(session);
  } catch (err) {
    res.status(502).json({ error: 'Error creando sesión', detail: err.message });
  }
});

router.get('/sessions', async (req, res) => {
  try {
    const sessions = await opencode.listSessions();
    for (const s of sessions) {
      chatStore.saveSession(s.id, s.title, s.agent, s.model?.id, s.model?.providerID);
    }
    res.json(sessions);
  } catch {
    const local = chatStore.getLocalSessions();
    res.json(local);
  }
});

router.get('/session/:id', async (req, res) => {
  try {
    const session = await opencode.getSession(req.params.id);
    res.json(session);
  } catch {
    const local = chatStore.getLocalSession(req.params.id);
    if (local) return res.json(local);
    res.status(502).json({ error: 'Error obteniendo sesión' });
  }
});

router.delete('/session/:id', async (req, res) => {
  try {
    await opencode.deleteSession(req.params.id).catch(() => {});
  } catch {
    console.log('Session not found in opencode-core, deleting locally');
  }
  chatStore.deleteLocalSession(req.params.id);
  res.json({ success: true });
});

router.post('/session/:id/message', async (req, res) => {
  const { text, agent: reqAgent, providerID, modelID } = req.body;
  if (!text) return res.status(400).json({ error: 'text es requerido' });
  const sessionId = req.params.id;

  const localSession = chatStore.getLocalSession(sessionId);
  const agent = reqAgent || localSession?.agent || 'build';

  if (providerID || modelID) {
    chatStore.saveSession(sessionId, undefined, undefined, modelID, providerID);
  }

  chatStore.saveMessage(sessionId, {
    info: { role: 'user', id: `${Date.now()}-user`, time: { created: Date.now() } },
    parts: [{ type: 'text', text }],
  });

  try {
    const result = await opencode.sendMessage(sessionId, text, agent, providerID, modelID);
    if (result?.agent) {
      chatStore.saveSession(sessionId, undefined, result.agent);
    }
    chatStore.saveMessage(sessionId, result);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: 'Error enviando mensaje', detail: err.message });
  }
});

router.get('/session/:id/messages', async (req, res) => {
  const limit = parseInt(req.query.limit) || 10;
  try {
    const messages = await opencode.getSessionMessages(req.params.id, limit);
    res.json(messages);
  } catch {
    const local = chatStore.getLocalMessages(req.params.id, limit);
    res.json(local);
  }
});

router.post('/session/:id/shell', async (req, res) => {
  try {
    const { command } = req.body;
    if (!command) return res.status(400).json({ error: 'command es requerido' });
    const result = await opencode.executeShell(req.params.id, command);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: 'Error ejecutando comando', detail: err.message });
  }
});

router.post('/session/:id/command', async (req, res) => {
  try {
    const { command, arguments: args, agent } = req.body;
    if (!command) return res.status(400).json({ error: 'command es requerido' });
    const result = await opencode.executeCommand(req.params.id, command, args, agent);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: 'Error ejecutando comando', detail: err.message });
  }
});

router.post('/session/:id/summarize', async (req, res) => {
  try {
    const { providerID, modelID } = req.body;
    const result = await opencode.summarizeSession(req.params.id, providerID, modelID);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: 'Error compactando sesión', detail: err.message });
  }
});

router.get('/commands', async (req, res) => {
  try {
    const commands = await opencode.listCommands();
    res.json(commands);
  } catch (err) {
    res.status(502).json({ error: 'Error listando comandos', detail: err.message });
  }
});

router.get('/config', async (req, res) => {
  try {
    const config = await opencode.getConfig();
    res.json(config);
  } catch (err) {
    res.status(502).json({ error: 'Error obteniendo config', detail: err.message });
  }
});

router.get('/config/providers', async (req, res) => {
  try {
    const data = await opencode.getConfigProviders();
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: 'Error obteniendo providers', detail: err.message });
  }
});

router.get('/agents', async (req, res) => {
  try {
    const agents = await opencode.getAgents();
    res.json(agents);
  } catch (err) {
    res.status(502).json({ error: 'Error listando agentes', detail: err.message });
  }
});

router.patch('/session/:id', async (req, res) => {
  const sessionId = req.params.id;
  const { title, agent, providerID, modelID } = req.body;

  chatStore.saveSession(sessionId, title, agent, modelID, providerID);

  try {
    const updates = {};
    if (title) updates.title = title;
    if (agent) updates.agent = agent;
    if (providerID || modelID) updates.model = { id: modelID, providerID };
    const result = await opencode.updateSession(sessionId, updates);
    return res.json(result);
  } catch {
    const local = chatStore.getLocalSession(sessionId);
    if (local) return res.json(local);
    res.status(502).json({ error: 'Error actualizando sesión' });
  }
});

export default router;
