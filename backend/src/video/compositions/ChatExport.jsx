import React, { useMemo } from 'react';
import { AbsoluteFill, Sequence, useVideoConfig, interpolate, useCurrentFrame } from 'remotion';

const COLORS = {
  bg: '#0f172a',
  surface: 'rgba(30, 41, 59, 0.8)',
  border: 'rgba(51, 65, 85, 0.5)',
  user: { from: '#3b82f6', to: '#6366f1' },
  assistant: { from: '#1e293b', to: '#1e293b' },
  text: '#f1f5f9',
  muted: '#94a3b8',
  accent: '#60a5fa',
};

const boxStyle = {
  padding: '20px 28px',
  borderRadius: 12,
  maxWidth: '80%',
  fontSize: 20,
  lineHeight: 1.6,
  fontFamily: 'system-ui, -apple-system, sans-serif',
  wordBreak: 'break-word',
};

function MessageBubble({ message, index }) {
  const frame = useCurrentFrame();
  const startFrame = index * 90;
  const localFrame = Math.max(0, frame - startFrame);
  const opacity = interpolate(localFrame, [0, 15], [0, 1]);
  const y = interpolate(localFrame, [0, 15], [40, 0]);

  const isUser = message.role === 'user';
  const bubbleStyle = isUser
    ? { ...boxStyle, background: `linear-gradient(135deg, ${COLORS.user.from}, ${COLORS.user.to})`, color: '#fff', border: 'none' }
    : { ...boxStyle, background: COLORS.surface, color: COLORS.text, border: `1px solid ${COLORS.border}` };

  return (
    <AbsoluteFill style={{
      justifyContent: 'flex-start',
      alignItems: isUser ? 'flex-end' : 'flex-start',
      padding: '60px 80px',
      opacity,
      transform: `translateY(${y}px)`,
    }}>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        alignItems: isUser ? 'flex-end' : 'flex-start',
      }}>
        <div style={{
          fontSize: 14,
          color: COLORS.muted,
          fontWeight: 500,
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
        }}>
          {isUser ? 'Tú' : 'OpenCode'}
        </div>
        <div style={bubbleStyle}>
          {message.text}
        </div>
      </div>
    </AbsoluteFill>
  );
}

function TitleSlide({ title }) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 20, 40, 60], [0, 1, 1, 0]);
  const scale = interpolate(frame, [0, 20], [0.8, 1]);

  return (
    <AbsoluteFill style={{
      justifyContent: 'center',
      alignItems: 'center',
      background: COLORS.bg,
      opacity,
      transform: `scale(${scale})`,
    }}>
      <div style={{ textAlign: 'center', padding: 40 }}>
        <div style={{
          fontSize: 18,
          color: COLORS.muted,
          marginBottom: 16,
          textTransform: 'uppercase',
          letterSpacing: '0.15em',
        }}>
          OpenCode Omni · Video Resume
        </div>
        <div style={{
          fontSize: 42,
          color: COLORS.text,
          fontWeight: 700,
          lineHeight: 1.3,
          maxWidth: 700,
        }}>
          {title}
        </div>
      </div>
    </AbsoluteFill>
  );
}

function EndSlide() {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 20], [0, 1]);

  return (
    <AbsoluteFill style={{
      justifyContent: 'center',
      alignItems: 'center',
      background: COLORS.bg,
      opacity,
    }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 64, marginBottom: 20 }}>✨</div>
        <div style={{ fontSize: 32, color: COLORS.text, fontWeight: 600 }}>
          Fin del resumen
        </div>
        <div style={{ fontSize: 18, color: COLORS.muted, marginTop: 12 }}>
          Generado con OpenCode Omni + Remotion
        </div>
      </div>
    </AbsoluteFill>
  );
}

export function ChatExport({ title, messages, durationInFrames }) {
  if (!messages || messages.length === 0) {
    return (
      <AbsoluteFill style={{
        justifyContent: 'center',
        alignItems: 'center',
        background: COLORS.bg,
      }}>
        <div style={{ color: COLORS.muted, fontSize: 24 }}>Sin mensajes para mostrar</div>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ background: COLORS.bg }}>
      <Sequence from={0} durationInFrames={60}>
        <TitleSlide title={title} />
      </Sequence>
      {messages.map((msg, i) => (
        <Sequence key={i} from={60 + i * 90} durationInFrames={90}>
          <MessageBubble message={msg} index={i} />
        </Sequence>
      ))}
      <Sequence from={60 + messages.length * 90} durationInFrames={60}>
        <EndSlide />
      </Sequence>
    </AbsoluteFill>
  );
}
