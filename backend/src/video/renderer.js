import path from 'path';
import fs from 'fs';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import logger from '../lib/logger.js';

let bundledPath = null;

const COMPOSITIONS_DIR = new URL('./compositions', import.meta.url).pathname;

async function ensureBundle() {
  if (bundledPath) return bundledPath;
  logger.info('Bundling Remotion compositions...');
  bundledPath = await bundle({
    entryPoint: path.resolve(COMPOSITIONS_DIR, 'Root.jsx'),
  });
  logger.info({ path: bundledPath }, 'Remotion bundle ready');
  return bundledPath;
}

export async function renderVideo(compositionId, inputProps, outputPath) {
  const serveUrl = await ensureBundle();

  const composition = await selectComposition({
    serveUrl,
    id: compositionId,
    inputProps,
  });

  logger.info({ composition: compositionId, output: outputPath }, 'Starting video render');

  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    outputLocation: outputPath,
    inputProps,
    chromiumOptions: {
      gl: 'swangle',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    },
  });

  logger.info({ output: outputPath }, 'Video render completed');
  return outputPath;
}

export function getOutputDir() {
  const dir = path.resolve(process.cwd(), 'data', 'videos');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}
