import React from 'react';
import { Player } from '@remotion/player';
import { ChatExport } from './compositions/ChatExport';
import { colors, spacing } from '../styles/theme';

const PREVIEW_WIDTH = 640;
const PREVIEW_HEIGHT = 360;

export default function VideoPreview({ inputProps, onRender }) {
  if (!inputProps || !inputProps.messages || inputProps.messages.length === 0) {
    return (
      <div style={{
        width: PREVIEW_WIDTH,
        height: PREVIEW_HEIGHT,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0f172a',
        borderRadius: 12,
        color: colors.text.muted,
        fontSize: '0.9rem',
      }}>
        Sin datos para previsualizar. Seleccioná una sesión primero.
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: spacing.md,
      alignItems: 'center',
    }}>
      <div style={{
        width: PREVIEW_WIDTH,
        height: PREVIEW_HEIGHT,
        borderRadius: 12,
        overflow: 'hidden',
        border: `1px solid ${colors.border.light}`,
      }}>
        <Player
          component={ChatExport}
          inputProps={inputProps}
          durationInFrames={inputProps.durationInFrames || 150}
          fps={30}
          controls
          style={{ width: '100%', height: '100%' }}
        />
      </div>
      <div style={{
        display: 'flex',
        gap: spacing.md,
        alignItems: 'center',
      }}>
        <span style={{ color: colors.text.tertiary, fontSize: '0.8rem' }}>
          {inputProps.messages.length} mensajes · {(inputProps.durationInFrames || 150) / 30}s
        </span>
        {onRender && (
          <button
            onClick={onRender}
            style={{
              padding: `${spacing.sm} ${spacing.lg}`,
              background: `linear-gradient(135deg, ${colors.primary.from}, ${colors.primary.to})`,
              border: 'none',
              borderRadius: 8,
              color: '#fff',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: 600,
            }}
          >
            🎬 Renderizar MP4
          </button>
        )}
      </div>
    </div>
  );
}
