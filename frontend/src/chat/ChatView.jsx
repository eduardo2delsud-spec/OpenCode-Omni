import React, { useEffect, useState, useRef, useCallback } from 'react';
import { api } from '../api/client';
import { GlassCard, GlassButton, LoadingSpinner } from '../components/GlassComponents';
import { colors, spacing, transitions, glassmorphism } from '../styles/theme';

const BUILTIN_COMMANDS = [
  { name: 'help', description: 'Muestra esta ayuda', aliases: [] },
  { name: 'new', description: 'Inicia una nueva sesión', aliases: ['clear'] },
  { name: 'models', description: 'Lista los modelos disponibles', aliases: [] },
  { name: 'agents', description: 'Lista los agentes disponibles', aliases: [] },
  { name: 'compact', description: 'Compacta la sesión para reducir contexto', aliases: ['summarize'] },
  { name: 'sessions', description: 'Lista y cambia entre sesiones', aliases: ['resume', 'continue'] },
  { name: 'undo', description: 'Deshace el último mensaje', aliases: [] },
  { name: 'redo', description: 'Rehace un mensaje deshecho', aliases: [] },
  { name: 'init', description: 'Guía de configuración de AGENTS.md', aliases: [] },
  { name: 'connect', description: 'Añade un proveedor de IA', aliases: [] },
  { name: 'thinking', description: 'Muestra/oculta bloques de razonamiento', aliases: [] },
  { name: 'details', description: 'Muestra/oculta detalles de herramientas', aliases: [] },
  { name: 'export', description: 'Exporta la conversación a Markdown', aliases: [] },
  { name: 'editor', description: 'Abre editor externo para redactar', aliases: [] },
  { name: 'exit', description: 'Cierra la sesión actual', aliases: ['quit', 'q'] },
  { name: 'themes', description: 'Lista los temas disponibles', aliases: [] },
  { name: 'share', description: 'Comparte la sesión actual', aliases: [] },
  { name: 'unshare', description: 'Deja de compartir la sesión', aliases: [] },
];

export default function ChatView() {
  const [sessions, setSessions] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [showCommands, setShowCommands] = useState(false);
  const [filteredCommands, setFilteredCommands] = useState([]);
  const [cmdIndex, setCmdIndex] = useState(0);
  const [allCommands, setAllCommands] = useState(BUILTIN_COMMANDS);
  const [agentsList, setAgentsList] = useState([]);
  const [providers, setProviders] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState('build');
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [showNewSessionDialog, setShowNewSessionDialog] = useState(false);
  const [newDialogAgent, setNewDialogAgent] = useState('build');
  const [newDialogProvider, setNewDialogProvider] = useState('');
  const [newDialogModel, setNewDialogModel] = useState('');
  const chatEnd = useRef(null);
  const inputRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    chatEnd.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    loadSessions();
    api.opencode.agents()
      .then(list => { if (Array.isArray(list)) setAgentsList(list); })
      .catch(() => {});
    api.opencode.configProviders()
      .then(data => {
        if (data?.providers) {
          const normalized = data.providers.map(p => ({
            ...p,
            models: p.models
              ? Object.entries(p.models).map(([id, m]) => ({ id, name: m.name || id, ...m }))
              : [],
          }));
          setProviders(normalized);
        }
      })
      .catch(() => {});
  }, []);
  useEffect(() => { scrollToBottom(); }, [messages, streamingText]);
  useEffect(() => { inputRef.current?.focus(); }, [activeId]);

  useEffect(() => {
    api.opencode.listCommands()
      .then(cmds => { if (Array.isArray(cmds) && cmds.length > 0) setAllCommands(cmds); })
      .catch(() => {});
  }, []);

  function updateCommandFilter(val) {
    if (val.startsWith('/')) {
      const partial = val.slice(1).toLowerCase();
      const matches = allCommands.filter(c =>
        c.name.includes(partial) || (c.aliases || []).some(a => a.includes(partial))
      );
      setFilteredCommands(matches);
      setShowCommands(matches.length > 0);
      setCmdIndex(0);
    } else {
      setShowCommands(false);
    }
  }

  async function loadSessions() {
    try {
      const data = await api.opencode.sessions();
      setSessions(Array.isArray(data) ? data : []);
    } catch {} finally {
      setLoading(false);
    }
  }

  async function selectSession(id) {
    setActiveId(id);
    setStreamingText('');
    const session = sessions.find(s => s.id === id);
    if (session) {
      setSelectedAgent(session.agent || 'build');
      setSelectedProvider(session.model?.providerID || '');
      setSelectedModel(session.model?.id || '');
    }
    try {
      const msgs = await api.opencode.getMessages(id, 50);
      setMessages(Array.isArray(msgs) ? msgs : []);
    } catch {
      setMessages([]);
    }
  }

  function formatHelpText() {
    const list = allCommands.length > 0 ? allCommands : BUILTIN_COMMANDS;
    let text = '**Comandos disponibles**\n\nEscribe `/comando` para ejecutar.\n\n';
    for (const c of list) {
      const aliases = c.aliases?.length > 0 ? c.aliases.map(a => `/${a}`).join(', ') : '';
      text += `• **/${c.name}**`;
      if (aliases) text += ` (${aliases})`;
      text += ` — ${c.description}\n`;
    }
    text += '\n_Usa `!comando` para ejecutar comandos del sistema._';
    return text;
  }

  async function handleSlashCommand(cmdText) {
    const tokens = cmdText.split(/\s+/);
    const cmd = tokens[0].toLowerCase();
    const args = tokens.slice(1).join(' ');

    switch (cmd) {
      case 'help':
        setStreamingText('');
        setMessages(prev => [...prev, {
          info: { role: 'assistant' },
          parts: [{ type: 'text', text: formatHelpText() }],
        }]);
        return;

      case 'new':
      case 'clear':
        setStreamingText('');
        setShowNewSessionDialog(true);
        return;

      case 'models':
        setStreamingText('');
        try {
          const data = await api.opencode.configProviders();
          let text = '**Modelos disponibles**\n\n';
          if (data?.providers?.length > 0) {
            for (const p of config.providers) {
              text += `*${p.name || p.id}*\n`;
              if (p.models?.length > 0) {
                for (const m of p.models) {
                  text += `  • \`${m.id}\`${m.name ? ` (${m.name})` : ''}\n`;
                }
              } else {
                text += '  _Sin modelos_\n';
              }
              text += '\n';
            }
          } else {
            text += 'No hay proveedores configurados.\nUsa `/connect` para añadir uno.';
          }
          setMessages(prev => [...prev, {
            info: { role: 'assistant' },
            parts: [{ type: 'text', text }],
          }]);
        } catch {
          setMessages(prev => [...prev, {
            info: { role: 'assistant' },
            parts: [{ type: 'text', text: '❌ No se pudieron obtener los modelos. OpenCode no está disponible.' }],
          }]);
        }
        return;

      case 'agents':
        setStreamingText('');
        try {
          const list = await api.opencode.agents();
          let text = '**Agentes disponibles**\n\n';
          if (Array.isArray(list) && list.length > 0) {
            for (const a of list) {
              text += `• **${a.name || a.id}**`;
              if (a.description) text += ` — ${a.description}`;
              if (a.mode) text += ` (_${a.mode}_)`;
              text += '\n';
            }
          } else {
            text += 'No hay agentes configurados. Usa `opencode agent create` para crear uno.';
          }
          setMessages(prev => [...prev, {
            info: { role: 'assistant' },
            parts: [{ type: 'text', text }],
          }]);
        } catch {
          setMessages(prev => [...prev, {
            info: { role: 'assistant' },
            parts: [{ type: 'text', text: '❌ No se pudieron obtener los agentes.' }],
          }]);
        }
        return;

      case 'compact':
      case 'summarize':
        const compactResult = await api.opencode.summarizeSession(activeId);
        setStreamingText('');
        setMessages(prev => [...prev, {
          info: { role: 'assistant' },
          parts: compactResult?.parts || [{ type: 'text', text: '✅ Sesión compactada' }],
        }]);
        return;

      default:
        const fwdResult = await api.opencode.sendCommand(activeId, cmd, args);
        setStreamingText('');
        setMessages(prev => [...prev, {
          info: { role: 'assistant' },
          parts: fwdResult?.parts || [{ type: 'text', text: fwdResult?.text || `Comando /${cmd} ejecutado` }],
        }]);
    }
  }

  async function handleDeleteSession(sessionId) {
    if (!confirm('¿Eliminar esta conversación?')) return;
    try {
      await api.opencode.deleteSession(sessionId);
      setSessions(prev => prev.filter(s => s.id !== sessionId));
      if (activeId === sessionId) {
        setActiveId(null);
        setMessages([]);
        setStreamingText('');
        setSelectedAgent('build');
        setSelectedProvider('');
        setSelectedModel('');
      }
    } catch {}
  }

  async function handleSend(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || !activeId || sending) return;
    setInput('');
    setShowCommands(false);
    setSending(true);

    if (!text.startsWith('/')) {
      setMessages(prev => [...prev, {
        info: { role: 'user' },
        parts: [{ type: 'text', text }],
      }]);
    }

    setStreamingText(text.startsWith('/') ? '' : 'OpenCode está pensando...');

    try {
      if (text.startsWith('/')) {
        await handleSlashCommand(text.slice(1).trim());
      } else if (text.startsWith('!')) {
        setStreamingText('');
        const shellCmd = text.slice(1).trim();
        if (!shellCmd) throw new Error('Comando vacío');
        const result = await api.opencode.sendShell(activeId, shellCmd);
        setMessages(prev => [...prev, {
          info: { role: 'assistant' },
          parts: result?.parts || [{ type: 'text', text: result?.text || '✅ Ejecutado' }],
        }]);
      } else {
        const result = await api.opencode.sendMessage(activeId, text, selectedAgent, selectedProvider, selectedModel);
        if (result?.agent) setSelectedAgent(result.agent);
        setStreamingText('');
        setMessages(prev => [...prev, {
          info: { role: 'assistant' },
          parts: result?.parts || [{ type: 'text', text: result?.text || 'Sin respuesta' }],
        }]);
      }
    } catch (err) {
      setStreamingText('');
      setMessages(prev => [...prev, {
        info: { role: 'assistant' },
        parts: [{ type: 'text', text: `❌ Error: ${err.message}` }],
      }]);
    } finally {
      setSending(false);
    }
  }

  const selectStyle = {
    background: colors.background.surface,
    border: `1px solid ${colors.border.light}`,
    borderRadius: '6px',
    color: colors.text.primary,
    fontSize: '0.8rem',
    padding: '0.25rem 0.5rem',
    cursor: 'pointer',
    outline: 'none',
    maxWidth: '180px',
  };

  if (loading) {
    return (
      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: spacing.xxl,
      }}>
        <LoadingSpinner size="lg" message="Cargando sesiones de chat..." />
      </div>
    );
  }

  return (
    <><div style={{
      display: 'flex',
      height: '100%',
      background: colors.background.base,
      overflow: 'hidden',
    }}>
      {/* Sidebar */}
      <div style={{
        width: '280px',
        background: glassmorphism.glass.background,
        backdropFilter: glassmorphism.glass.backdropFilter,
        borderRight: `1px solid ${colors.border.light}`,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}>
        {/* New Chat Button */}
        <div style={{ padding: spacing.lg }}>
          <GlassButton
            variant="primary"
            style={{ width: '100%' }}
            onClick={() => setShowNewSessionDialog(true)}
          >
            ➕ Nueva conversación
          </GlassButton>
        </div>

        {/* Search */}
        <div style={{ padding: `0 ${spacing.lg} ${spacing.lg}` }}>
          <input
            type="text"
            placeholder="Buscar sesiones..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: `${spacing.md} ${spacing.lg}`,
              background: colors.background.surface,
              border: `1px solid ${colors.border.light}`,
              borderRadius: '8px',
              color: colors.text.primary,
              fontSize: '0.9rem',
            }}
          />
        </div>

        {/* Sessions List */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: `0 ${spacing.sm}`,
        }}>
          {sessions
            .filter(s => !search || s.title?.toLowerCase().includes(search.toLowerCase()))
            .map(session => (
              <button
                key={session.id}
                onClick={() => selectSession(session.id)}
                style={{
                  width: '100%',
                  padding: `${spacing.md} ${spacing.lg}`,
                  margin: `0 0 ${spacing.sm}`,
                  background: activeId === session.id
                    ? 'rgba(59, 130, 246, 0.2)'
                    : glassmorphism.glassSubtle.background,
                  border: activeId === session.id
                    ? `1px solid ${colors.primary.light}`
                    : `1px solid ${colors.border.light}`,
                  borderRadius: '8px',
                  color: colors.text.primary,
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontSize: '0.9rem',
                  fontWeight: activeId === session.id ? 600 : 400,
                  transition: `all ${transitions.base}`,
                  textOverflow: 'ellipsis',
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                }}
                title={session.title}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: spacing.sm, overflow: 'hidden' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>💬 {session.title}</span>
                  {session.agent && session.agent !== 'build' && (
                    <span style={{
                      fontSize: '0.65rem',
                      background: 'rgba(59, 130, 246, 0.15)',
                      color: '#93c5fd',
                      padding: '1px 5px',
                      borderRadius: '4px',
                      flexShrink: 0,
                    }}>
                      {session.agent}
                    </span>
                  )}
                </div>
              </button>
            ))}
        </div>
      </div>

      {/* Chat Area */}
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}>
        {!activeId ? (
          <div style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.xxl,
            textAlign: 'center',
          }}>
            <GlassCard>
              <div style={{ fontSize: '3rem', marginBottom: spacing.lg }}>💬</div>
              <h2 style={{ color: colors.text.primary, marginBottom: spacing.md }}>
                Selecciona una sesión
              </h2>
              <p style={{ color: colors.text.tertiary, marginBottom: spacing.lg }}>
                O crea una nueva conversación para empezar
              </p>
              <GlassButton
                variant="primary"
                onClick={() => setShowNewSessionDialog(true)}
              >
                ➕ Nueva sesión
              </GlassButton>
            </GlassCard>
          </div>
        ) : (
          <>
            {/* Session Header */}
            <div style={{
              padding: `${spacing.md} ${spacing.xl}`,
              borderBottom: `1px solid ${colors.border.light}`,
              display: 'flex',
              flexDirection: 'column',
              gap: spacing.sm,
              background: glassmorphism.glass.background,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.9rem', fontWeight: 600, color: colors.text.primary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {sessions.find(s => s.id === activeId)?.title || 'Chat'}
                </span>
                <button
                  onClick={() => handleDeleteSession(activeId)}
                  title="Eliminar conversación"
                  style={{
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.2)',
                    color: '#fca5a5',
                    cursor: 'pointer',
                    borderRadius: '6px',
                    padding: '0.35rem 0.75rem',
                    fontSize: '0.8rem',
                    fontWeight: 500,
                    flexShrink: 0,
                  }}
                >
                  🗑️ Eliminar
                </button>
              </div>
              <div style={{ display: 'flex', gap: spacing.md, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.75rem', color: colors.text.tertiary, fontWeight: 500 }}>Agente:</span>
                <select
                  value={selectedAgent}
                  onChange={async (e) => {
                    const val = e.target.value;
                    setSelectedAgent(val);
                    await api.opencode.updateSession(activeId, { agent: val }).catch(() => {});
                  }}
                  style={selectStyle}
                >
                  {agentsList.length === 0 && <option value="build">build</option>}
                  {agentsList.map(a => (
                    <option key={a.id || a.name} value={a.id || a.name}>{a.name || a.id}</option>
                  ))}
                </select>
                <span style={{ fontSize: '0.75rem', color: colors.text.tertiary, fontWeight: 500 }}>Modelo:</span>
                <select
                  value={`${selectedProvider}/${selectedModel}`}
                  onChange={async (e) => {
                    const val = e.target.value;
                    const [prov, mod] = val.split('/');
                    setSelectedProvider(prov);
                    setSelectedModel(mod);
                    await api.opencode.updateSession(activeId, { providerID: prov, modelID: mod }).catch(() => {});
                  }}
                  style={selectStyle}
                >
                  <option value="/">— Default —</option>
                  {providers.map(p => (p.models || []).map(m => (
                    <option key={`${p.id}/${m.id}`} value={`${p.id}/${m.id}`}>
                      {p.name || p.id} / {m.name || m.id}
                    </option>
                  )))}
                </select>
              </div>
            </div>
            {/* Messages */}
            <div style={{
              flex: 1,
              overflowY: 'auto',
              padding: spacing.xl,
              display: 'flex',
              flexDirection: 'column',
              gap: spacing.lg,
            }}>
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    justifyContent: msg.info?.role === 'user' ? 'flex-end' : 'flex-start',
                  }}
                >
                  <div
                    style={{
                      maxWidth: '70%',
                      padding: `${spacing.lg}`,
                      borderRadius: '12px',
                      background: msg.info?.role === 'user'
                        ? `linear-gradient(135deg, ${colors.primary.from}, ${colors.primary.to})`
                        : glassmorphism.glassElevated.background,
                      border: msg.info?.role === 'user'
                        ? 'none'
                        : `1px solid ${colors.border.light}`,
                      color: colors.text.primary,
                      fontSize: '0.95rem',
                      lineHeight: '1.6',
                    }}
                  >
                    <div className="markdown">
                      {msg.parts?.map((p, j) => {
                        if (p.type === 'text') {
                          return <span key={j} style={{ whiteSpace: 'pre-wrap' }}>{p.text}</span>;
                        }
                        if (p.type === 'reasoning') {
                          return (
                            <details key={j} style={{ marginBottom: '0.5rem' }}>
                              <summary style={{ cursor: 'pointer', color: '#94a3b8', fontSize: '0.85rem', userSelect: 'none' }}>
                                🧠 Razonamiento
                              </summary>
                              <div style={{ color: '#94a3b8', fontSize: '0.85rem', padding: '0.5rem', borderLeft: '2px solid #334155', marginTop: '0.25rem', lineHeight: '1.5', whiteSpace: 'pre-wrap' }}>
                                {p.text}
                              </div>
                            </details>
                          );
                        }
                        if (p.type === 'tool_use') {
                          return <div key={j} style={{ color: '#60a5fa', fontSize: '0.85rem', padding: '0.25rem 0' }}>🔧 Usando: {p.name}</div>;
                        }
                        return null;
                      })}
                    </div>
                  </div>
                </div>
              ))}

              {streamingText && (
                <div style={{ display: 'flex' }}>
                  <div
                    style={{
                      maxWidth: '70%',
                      padding: `${spacing.lg}`,
                      borderRadius: '12px',
                      background: glassmorphism.glassElevated.background,
                      border: `1px solid ${colors.border.light}`,
                      color: colors.text.primary,
                      fontSize: '0.95rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: spacing.md }}>
                      <div className="animate-pulse">●</div>
                      {streamingText}
                    </div>
                  </div>
                </div>
              )}

              <div ref={chatEnd} />
            </div>

            {/* Command Suggestions */}
            {showCommands && filteredCommands.length > 0 && (
              <div style={{
                padding: spacing.lg,
                background: glassmorphism.glassElevated.background,
                borderTop: `1px solid ${colors.border.light}`,
                maxHeight: '200px',
                overflowY: 'auto',
              }}>
                {filteredCommands.slice(0, 5).map((cmd, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: `${spacing.md} ${spacing.lg}`,
                      background: idx === cmdIndex ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                      borderRadius: '6px',
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                      marginBottom: spacing.sm,
                    }}
                    onClick={() => setInput(`/${cmd.name} `)}
                  >
                    <div style={{ fontWeight: 600, color: colors.primary.light }}>
                      /{cmd.name}
                    </div>
                    <div style={{ color: colors.text.tertiary, fontSize: '0.8rem' }}>
                      {cmd.description}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Input Area */}
            <div style={{
              padding: spacing.lg,
              background: glassmorphism.glass.background,
              backdropFilter: glassmorphism.glass.backdropFilter,
              borderTop: `1px solid ${colors.border.light}`,
            }}>
              <form
                onSubmit={handleSend}
                style={{
                  display: 'flex',
                  gap: spacing.lg,
                  alignItems: 'flex-end',
                }}
              >
                <input
                  ref={inputRef}
                  type="text"
                  placeholder="Escribe / para comandos, ! para sistema, o tu mensaje..."
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    updateCommandFilter(e.target.value);
                  }}
                  disabled={sending}
                  style={{
                    flex: 1,
                    padding: `${spacing.md} ${spacing.lg}`,
                    background: colors.background.surface,
                    border: `1px solid ${colors.border.light}`,
                    borderRadius: '8px',
                    color: colors.text.primary,
                    fontSize: '0.95rem',
                    fontFamily: 'inherit',
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      handleSend(e);
                    }
                  }}
                />
                <GlassButton
                  variant="primary"
                  disabled={sending || !input.trim()}
                  onClick={handleSend}
                >
                  {sending ? '📤 Enviando...' : '📤 Enviar'}
                </GlassButton>
              </form>
            </div>
          </>
        )}
      </div>
    </div>

    {/* New Session Dialog */}
      {showNewSessionDialog && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        }} onClick={() => setShowNewSessionDialog(false)}>
          <div style={{
            background: colors.background.surface,
            border: `1px solid ${colors.border.light}`,
            borderRadius: '12px',
            padding: spacing.xl,
            width: '400px',
            maxWidth: '90vw',
          }} onClick={e => e.stopPropagation()}>
            <h3 style={{ color: colors.text.primary, margin: `0 0 ${spacing.lg}`, fontSize: '1.1rem' }}>
              Nueva conversación
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md, marginBottom: spacing.lg }}>
              <div>
                <label style={{ color: colors.text.tertiary, fontSize: '0.8rem', display: 'block', marginBottom: spacing.sm }}>
                  Agente
                </label>
                <select
                  value={newDialogAgent}
                  onChange={e => setNewDialogAgent(e.target.value)}
                  style={{ ...selectStyle, width: '100%', maxWidth: '100%', padding: '0.5rem' }}
                >
                  {agentsList.length === 0 && <option value="build">build (default)</option>}
                  {agentsList.map(a => (
                    <option key={a.id || a.name} value={a.id || a.name}>{a.name || a.id}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ color: colors.text.tertiary, fontSize: '0.8rem', display: 'block', marginBottom: spacing.sm }}>
                  Modelo
                </label>
                <select
                  value={`${newDialogProvider}/${newDialogModel}`}
                  onChange={e => {
                    const [prov, mod] = e.target.value.split('/');
                    setNewDialogProvider(prov);
                    setNewDialogModel(mod);
                  }}
                  style={{ ...selectStyle, width: '100%', maxWidth: '100%', padding: '0.5rem' }}
                >
                  <option value="/">— Default —</option>
                  {providers.map(p => (p.models || []).map(m => (
                    <option key={`${p.id}/${m.id}`} value={`${p.id}/${m.id}`}>
                      {p.name || p.id} / {m.name || m.id}
                    </option>
                  )))}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: spacing.md, justifyContent: 'flex-end' }}>
              <GlassButton variant="secondary" onClick={() => setShowNewSessionDialog(false)}>
                Cancelar
              </GlassButton>
              <GlassButton variant="primary" onClick={async () => {
                try {
                  const newS = await api.opencode.createSession(
                    `Chat ${new Date().toLocaleString()}`,
                    newDialogAgent || undefined,
                    newDialogProvider || undefined,
                    newDialogModel || undefined,
                  );
                  setSessions(prev => [newS, ...prev]);
                  setActiveId(newS.id);
                  setSelectedAgent(newDialogAgent || 'build');
                  setSelectedProvider(newDialogProvider);
                  setSelectedModel(newDialogModel);
                  setMessages([{
                    info: { role: 'assistant' },
                    parts: [{ type: 'text', text: '✅ Nueva sesión creada. ¿En qué puedo ayudarte?' }],
                  }]);
                  setShowNewSessionDialog(false);
                } catch (err) {
                  setMessages(prev => [...prev, {
                    info: { role: 'assistant' },
                    parts: [{ type: 'text', text: `❌ Error: ${err.message}` }],
                  }]);
                  setShowNewSessionDialog(false);
                }
              }}>
                Crear
              </GlassButton>
            </div>
          </div>
        </div>
      )}
  </>);
}
