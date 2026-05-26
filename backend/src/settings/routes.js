import { Router } from 'express';
import { getDb } from '../lib/database.js';
import logger from '../lib/logger.js';

const router = Router();

router.get('/telegram', async (req, res) => {
  const db = getDb();
  const row = db.prepare("SELECT value FROM settings WHERE key = 'telegram_bot_token'").get();
  const hasToken = Boolean(row?.value);
  let webhookActive = false;
  if (hasToken) {
    try {
      const whRes = await fetch(`https://api.telegram.org/bot${row.value}/getWebhookInfo`);
      const whData = await whRes.json();
      webhookActive = whData.ok && Boolean(whData.result?.url);
    } catch {}
  }
  res.json({
    configured: hasToken,
    botUsername: process.env.TELEGRAM_BOT_USERNAME || null,
    webhookActive,
  });
});

router.put('/telegram', async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) return res.status(400).json({ error: 'Token requerido' });

    const testUrl = `https://api.telegram.org/bot${token}/getMe`;
    const testRes = await fetch(testUrl);
    const testData = await testRes.json();

    if (!testData.ok) {
      return res.status(400).json({ error: 'Token inválido', detail: testData.description });
    }

    const db = getDb();
    db.prepare(
      "INSERT INTO settings (key, value, updated_at) VALUES ('telegram_bot_token', ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
    ).run(token);

    process.env.TELEGRAM_BOT_TOKEN = token;
    process.env.TELEGRAM_BOT_USERNAME = testData.result?.username || '';

    // Auto-configure webhook via ngrok or PUBLIC_URL
    try {
      let publicUrl = process.env.PUBLIC_URL;
      if (!publicUrl) {
        const ngrokRes = await fetch('http://ngrok:4040/api/tunnels');
        const ngrokData = await ngrokRes.json();
        publicUrl = ngrokData.tunnels?.[0]?.public_url;
      }
      if (publicUrl) {
        const webhookUrl = `${publicUrl.replace(/\/+$/, '')}/telegram/webhook`;
        const whRes = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: webhookUrl }),
        });
        const whData = await whRes.json();
        if (whData.ok) {
          process.env.TELEGRAM_WEBHOOK_URL = webhookUrl;
          logger.info({ webhookUrl }, 'Webhook de Telegram configurado automáticamente');
        } else {
          logger.warn({ detail: whData.description }, 'Error configurando webhook');
        }
      }
    } catch (e) {
      logger.warn({ err: e.message }, 'No se pudo auto-configurar webhook (sin ngrok ni PUBLIC_URL)');
    }

    logger.info({ username: testData.result?.username }, 'Telegram bot token actualizado');

    res.json({
      ok: true,
      username: testData.result?.username,
      name: testData.result?.first_name,
    });
  } catch (err) {
    logger.error({ err }, 'Error actualizando token de Telegram');
    res.status(500).json({ error: err.message });
  }
});

router.post('/telegram/test', async (req, res) => {
  try {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) return res.status(400).json({ error: 'No hay token configurado' });

    const testRes = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const testData = await testRes.json();

    res.json({
      ok: testData.ok,
      username: testData.result?.username || null,
      name: testData.result?.first_name || null,
      detail: testData.description || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
