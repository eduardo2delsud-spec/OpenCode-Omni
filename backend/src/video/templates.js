import * as chatStore from '../lib/chat-store.js';

export function chatExportFromMessages(messages, title) {
  const fps = 30;
  const msgs = (messages || []).filter(m => {
    const text = m.parts?.find(p => p.type === 'text')?.text || '';
    return text.trim().length > 0;
  }).map(m => ({
    role: m.info?.role || 'assistant',
    text: m.parts?.find(p => p.type === 'text')?.text || '',
    timestamp: m.info?.time?.created || m.info?.createdAt || Date.now(),
  }));

  return {
    title: title || 'Conversación',
    messages: msgs,
    fps,
    durationInFrames: Math.max(60, msgs.length * 90 + 60),
  };
}

export function chatExportFromSession(sessionId) {
  const session = chatStore.getLocalSession(sessionId);
  if (!session) return null;
  const messages = chatStore.getLocalMessages(sessionId, 200);
  return chatExportFromMessages(messages, session.title);
}
