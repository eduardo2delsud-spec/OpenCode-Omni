import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../api/client';
import { GlassCard, GlassButton, LoadingSpinner } from '../components/GlassComponents';
import { colors, spacing, glassmorphism } from '../styles/theme';
import VideoPreview from './VideoPreview';

export default function VideoTab() {
  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [previewProps, setPreviewProps] = useState(null);
  const [renderJobs, setRenderJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);

  const loadRenderJobs = useCallback(async () => {
    try {
      const jobs = await api.video.renders();
      setRenderJobs(Array.isArray(jobs) ? jobs : []);
    } catch {}
  }, []);

  useEffect(() => {
    api.opencode.sessions()
      .then(s => setSessions(Array.isArray(s) ? s : []))
      .catch(() => {})
      .finally(() => setLoading(false));
    loadRenderJobs();
    const iv = setInterval(loadRenderJobs, 3000);
    return () => clearInterval(iv);
  }, [loadRenderJobs]);

  async function loadSessionMessages(sessionId) {
    try {
      const msgs = await api.opencode.getMessages(sessionId, 50);
      setMessages(Array.isArray(msgs) ? msgs : []);
      const filtered = msgs.filter(m => {
        const text = m.parts?.find(p => p.type === 'text')?.text || '';
        return text.trim().length > 0;
      }).map(m => ({
        role: m.info?.role || 'assistant',
        text: m.parts?.find(p => p.type === 'text')?.text || '',
      }));
      const session = sessions.find(s => s.id === sessionId);
      setPreviewProps({
        title: session?.title || 'Conversación',
        messages: filtered,
        fps: 30,
        durationInFrames: Math.max(60, filtered.length * 90 + 60),
      });
    } catch {
      setMessages([]);
    }
  }

  async function handleRender() {
    if (!previewProps || !selectedSession) return;
    setRendering(true);
    try {
      const result = await api.video.render({
        composition: 'ChatExport',
        inputProps: previewProps,
        title: previewProps.title,
        sessionId: selectedSession,
      });
      await loadRenderJobs();
    } catch (err) {
      alert('Error al renderizar: ' + err.message);
    } finally {
      setRendering(false);
    }
  }

  const statusColor = (status) => {
    switch (status) {
      case 'completed': return '#6ee7b7';
      case 'rendering': return '#60a5fa';
      case 'failed': return '#fca5a5';
      default: return colors.text.tertiary;
    }
  };

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <LoadingSpinner size="lg" message="Cargando..." />
      </div>
    );
  }

  return (
    <div style={{
      flex: 1, padding: spacing.xl, display: 'flex', gap: spacing.xl,
      overflow: 'auto',
    }}>
      {/* Left Panel - Session Selector + Preview */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column', gap: spacing.lg, minWidth: 0,
      }}>
        <GlassCard>
          <h3 style={{ color: colors.text.primary, margin: `0 0 ${spacing.md}`, fontSize: '1rem' }}>
            🎬 Crear Video
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
            <div>
              <label style={{ color: colors.text.tertiary, fontSize: '0.8rem', display: 'block', marginBottom: spacing.sm }}>
                Seleccionar sesión
              </label>
              <select
                value={selectedSession || ''}
                onChange={e => {
                  const val = e.target.value;
                  setSelectedSession(val);
                  if (val) loadSessionMessages(val);
                }}
                style={{
                  width: '100%', padding: '0.5rem', background: colors.background.surface,
                  border: `1px solid ${colors.border.light}`, borderRadius: 8, color: colors.text.primary,
                }}
              >
                <option value="">— Seleccionar —</option>
                {sessions.map(s => (
                  <option key={s.id} value={s.id}>{s.title}</option>
                ))}
              </select>
            </div>
          </div>
        </GlassCard>

        <div style={{
          background: glassmorphism.glassElevated.background,
          border: `1px solid ${colors.border.light}`,
          borderRadius: 12,
          padding: spacing.lg,
          display: 'flex',
          justifyContent: 'center',
        }}>
          <VideoPreview
            inputProps={previewProps}
            onRender={selectedSession && previewProps ? handleRender : null}
          />
        </div>
      </div>

      {/* Right Panel - Render History */}
      <div style={{
        width: 380, display: 'flex', flexDirection: 'column', gap: spacing.md, flexShrink: 0,
      }}>
        <GlassCard>
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginBottom: spacing.md,
          }}>
            <h3 style={{ color: colors.text.primary, margin: 0, fontSize: '1rem' }}>
              📜 Historial
            </h3>
            <GlassButton variant="secondary" onClick={loadRenderJobs} style={{ fontSize: '0.75rem' }}>
              ↻
            </GlassButton>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm, maxHeight: 500, overflowY: 'auto' }}>
            {renderJobs.length === 0 && (
              <div style={{ color: colors.text.tertiary, fontSize: '0.85rem', padding: spacing.md, textAlign: 'center' }}>
                Sin renders aún
              </div>
            )}
            {renderJobs.map(job => (
              <div key={job.id} style={{
                padding: spacing.md,
                background: glassmorphism.glassSubtle.background,
                borderRadius: 8,
                border: `1px solid ${colors.border.light}`,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm }}>
                  <span style={{ color: colors.text.primary, fontSize: '0.85rem', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {job.title || job.composition}
                  </span>
                  <span style={{
                    fontSize: '0.7rem', padding: '2px 8px', borderRadius: 4,
                    background: `${statusColor(job.status)}22`,
                    color: statusColor(job.status),
                    fontWeight: 600,
                  }}>
                    {job.status}
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: colors.text.tertiary }}>
                  {job.created_at}
                </div>
                {job.status === 'completed' && job.downloadUrl && (
                  <a
                    href={job.downloadUrl}
                    style={{
                      display: 'inline-block', marginTop: spacing.sm, fontSize: '0.8rem',
                      color: colors.primary.light, textDecoration: 'none', fontWeight: 500,
                    }}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    ⬇️ Descargar MP4
                  </a>
                )}
                {job.status === 'failed' && (
                  <div style={{ color: '#fca5a5', fontSize: '0.75rem', marginTop: spacing.sm }}>
                    Error: {job.error}
                  </div>
                )}
                {job.status === 'rendering' && (
                  <div style={{ color: '#60a5fa', fontSize: '0.75rem', marginTop: spacing.sm }}>
                    Renderizando...
                  </div>
                )}
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
