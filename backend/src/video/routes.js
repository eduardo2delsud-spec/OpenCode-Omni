import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { renderVideo, getOutputDir } from './renderer.js';
import * as store from './store.js';
import * as templates from './templates.js';
import logger from '../lib/logger.js';

const router = Router();

router.get('/compositions', (req, res) => {
  res.json([
    {
      id: 'ChatExport',
      name: 'Exportar sesión de chat',
      description: 'Convierte una conversación en un video animado con mensajes apareciendo cronológicamente.',
      inputSchema: {
        title: { type: 'string', description: 'Título del video' },
        messages: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              role: { type: 'string', enum: ['user', 'assistant'] },
              text: { type: 'string' },
            },
          },
        },
        fps: { type: 'number', default: 30 },
        durationInFrames: { type: 'number' },
      },
    },
  ]);
});

router.post('/render', async (req, res) => {
  try {
    const { composition, inputProps, title, sessionId } = req.body;
    if (!composition) return res.status(400).json({ error: 'composition es requerido' });

    let props = inputProps;
    if (!props && sessionId) {
      const template = templates.chatExportFromSession(sessionId);
      if (!template) return res.status(404).json({ error: 'Sesión no encontrada' });
      props = template;
    }

    if (!props) return res.status(400).json({ error: 'inputProps o sessionId es requerido' });

    const jobId = store.createJob(composition, props, title);

    store.updateJob(jobId, { status: 'rendering' });

    renderVideo(composition, props, path.join(getOutputDir(), `${jobId}.mp4`))
      .then((outputPath) => {
        store.updateJob(jobId, { status: 'completed', output_path: outputPath, completed_at: new Date().toISOString() });
        logger.info({ jobId, output: outputPath }, 'Render job completed');
      })
      .catch((err) => {
        store.updateJob(jobId, { status: 'failed', error: err.message });
        logger.error({ jobId, err: err.message }, 'Render job failed');
      });

    res.status(201).json({ jobId, status: 'pending' });
  } catch (err) {
    res.status(500).json({ error: 'Error creando job de render', detail: err.message });
  }
});

router.get('/renders', (req, res) => {
  const jobs = store.listJobs();
  res.json(jobs.map(j => ({
    ...j,
    input_props: JSON.parse(j.input_props || '{}'),
    downloadUrl: j.status === 'completed' && j.output_path
      ? `/api/video/download/${j.id}`
      : null,
  })));
});

router.get('/renders/:id', (req, res) => {
  const job = store.getJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job no encontrado' });
  res.json({
    ...job,
    input_props: JSON.parse(job.input_props || '{}'),
    downloadUrl: job.status === 'completed' && job.output_path
      ? `/api/video/download/${job.id}`
      : null,
  });
});

router.delete('/renders/:id', (req, res) => {
  const job = store.getJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job no encontrado' });

  if (job.output_path && fs.existsSync(job.output_path)) {
    fs.unlinkSync(job.output_path);
  }
  store.deleteJob(req.params.id);
  res.json({ success: true });
});

router.get('/download/:id', (req, res) => {
  const job = store.getJob(req.params.id);
  if (!job || job.status !== 'completed' || !job.output_path) {
    return res.status(404).json({ error: 'Video no encontrado' });
  }
  if (!fs.existsSync(job.output_path)) {
    return res.status(404).json({ error: 'Archivo no encontrado en disco' });
  }
  res.download(job.output_path, `${job.title || 'video'}.mp4`);
});

router.get('/preview/:id', (req, res) => {
  const job = store.getJob(req.params.id);
  if (!job || job.status !== 'completed' || !job.output_path) {
    return res.status(404).json({ error: 'Video no encontrado' });
  }
  if (!fs.existsSync(job.output_path)) {
    return res.status(404).json({ error: 'Archivo no encontrado en disco' });
  }
  res.sendFile(job.output_path);
});

export default router;
