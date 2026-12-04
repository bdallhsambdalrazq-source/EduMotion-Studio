import crypto from 'node:crypto';
import type express from 'express';
import { fetchProvider } from './http';
import {
  PROVIDER_IDS,
  getVideoJob,
  initProviderSettings,
  isProviderId,
  listProviderModels,
  publicStatus,
  replaceRuntimeKeys,
  runImage,
  startVideoJob,
  testProvider,
  updateSettings,
} from './registry';
import { ProviderError, type ProviderCredentials, type ProviderId } from './types';

export interface ProviderRouteDeps {
  dataDir: string;
  assertId: (value: string, label: string) => string;
  saveMedia: (projectId: string, kind: 'image' | 'video', name: string, mime: string, buf: Buffer) => unknown;
}

const MAX_VIDEO_BYTES = 200 * 1024 * 1024;

function sendError(res: express.Response, err: unknown) {
  if (err instanceof ProviderError) {
    return res.status(err.status >= 400 && err.status < 600 ? err.status : 502).json({
      error: err.message,
      code: err.code,
      provider: err.provider,
    });
  }
  const msg = err instanceof Error ? err.message : 'خطأ غير متوقع';
  return res.status(500).json({ error: msg, code: 'INTERNAL' });
}

export function tokensEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function parseKeyPayload(body: any): Partial<Record<ProviderId, ProviderCredentials>> {
  const out: Partial<Record<ProviderId, ProviderCredentials>> = {};
  const keys = body?.keys;
  if (!keys || typeof keys !== 'object') return out;
  for (const id of PROVIDER_IDS) {
    const k = keys[id];
    if (k && typeof k.apiKey === 'string' && k.apiKey.length > 0 && k.apiKey.length < 600) {
      out[id] = {
        apiKey: k.apiKey,
        secretKey: typeof k.secretKey === 'string' && k.secretKey.length < 600 ? k.secretKey : undefined,
      };
    }
  }
  return out;
}

export function registerProviderRoutes(app: express.Express, deps: ProviderRouteDeps): void {
  initProviderSettings(deps.dataDir);

  // دفع المفاتيح من عملية Electron الرئيسية فقط (رمز سري لكل تشغيل).
  app.post('/internal/provider-keys', (req, res) => {
    const expected = process.env.EDUMOTION_INTERNAL_TOKEN || '';
    const given = String(req.headers['x-edumotion-internal-token'] || '');
    if (!expected || !tokensEqual(expected, given)) return res.status(403).json({ error: 'غير مصرح.' });
    replaceRuntimeKeys(parseKeyPayload(req.body));
    return res.json({ ok: true });
  });

  app.get('/api/providers', (_req, res) => res.json(publicStatus()));

  app.put('/api/providers/settings', (req, res) => {
    try {
      updateSettings(req.body);
      return res.json(publicStatus());
    } catch (e) {
      return sendError(res, e);
    }
  });

  app.post('/api/providers/:id/test', async (req, res) => {
    try {
      if (!isProviderId(req.params.id)) throw new ProviderError('BAD_REQUEST', 'مزود غير معروف.', 400);
      return res.json({ result: await testProvider(req.params.id), status: publicStatus() });
    } catch (e) {
      return sendError(res, e);
    }
  });

  app.get('/api/providers/:id/models', async (req, res) => {
    try {
      if (!isProviderId(req.params.id)) throw new ProviderError('BAD_REQUEST', 'مزود غير معروف.', 400);
      return res.json({ models: await listProviderModels(req.params.id) });
    } catch (e) {
      return sendError(res, e);
    }
  });

  app.post('/api/providers/image', async (req, res) => {
    try {
      const projectId = deps.assertId(String(req.body?.projectId ?? ''), 'projectId');
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 4000) : '';
      if (!prompt) throw new ProviderError('BAD_REQUEST', 'اكتب وصف الصورة أولًا.', 400);
      const img = await runImage({ prompt, size: typeof req.body?.size === 'string' ? req.body.size : undefined });
      const mime = /^image\/(png|jpeg|webp)$/.test(img.mimeType) ? img.mimeType : 'image/png';
      const saved = deps.saveMedia(projectId, 'image', `ai-${img.provider}.${mime === 'image/jpeg' ? 'jpg' : mime.slice(6)}`, mime, Buffer.from(img.base64, 'base64'));
      return res.json({ saved, provider: img.provider, model: img.model });
    } catch (e) {
      return sendError(res, e);
    }
  });

  app.post('/api/providers/video/start', async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 2000) : '';
      if (!prompt) throw new ProviderError('BAD_REQUEST', 'اكتب وصف الفيديو أولًا.', 400);
      const ratio = ['16:9', '9:16', '1:1'].includes(req.body?.aspectRatio) ? req.body.aspectRatio : '16:9';
      const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.replace(/^data:[^;]+;base64,/, '') : undefined;
      if (imageBase64 && imageBase64.length > 10_000_000) throw new ProviderError('BAD_REQUEST', 'الصورة كبيرة جدًا.', 400);
      const mime = /^image\/(png|jpeg|webp)$/.test(req.body?.imageMimeType) ? req.body.imageMimeType : 'image/png';
      const job = await startVideoJob({
        prompt,
        imageBase64,
        imageMimeType: mime,
        durationSec: Number(req.body?.durationSec) || 5,
        aspectRatio: ratio,
      });
      return res.json(job);
    } catch (e) {
      return sendError(res, e);
    }
  });

  app.get('/api/providers/video/:jobId', async (req, res) => {
    try {
      const s = await getVideoJob(req.params.jobId);
      return res.json({ state: s.state, progress: s.progress, error: s.error, provider: s.provider, ready: Boolean(s.videoUrl) });
    } catch (e) {
      return sendError(res, e);
    }
  });

  // الرابط يُؤخذ من استجابة المزود نفسها، لا من العميل (منع SSRF).
  app.post('/api/providers/video/:jobId/save', async (req, res) => {
    try {
      const projectId = deps.assertId(String(req.body?.projectId ?? ''), 'projectId');
      const s = await getVideoJob(req.params.jobId);
      if (s.state !== 'succeeded' || !s.videoUrl) throw new ProviderError('BAD_REQUEST', 'الفيديو لم يكتمل بعد.', 409, s.provider);
      const file = await fetchProvider(s.videoUrl, { provider: s.provider, raw: true, timeoutMs: 300_000, retries: 1 });
      if (!file.buffer || file.buffer.length === 0 || file.buffer.length > MAX_VIDEO_BYTES) {
        throw new ProviderError('UPSTREAM', 'ملف الفيديو الناتج فارغ أو كبير جدًا.', 502, s.provider);
      }
      const saved = deps.saveMedia(projectId, 'video', `ai-${s.provider}.mp4`, 'video/mp4', file.buffer);
      return res.json({ saved, provider: s.provider });
    } catch (e) {
      return sendError(res, e);
    }
  });
}
